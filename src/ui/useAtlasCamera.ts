import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as Pointer, type KeyboardEvent as Key } from 'react';
import type { AtlasPoint, AtlasSize } from '../geography/atlas';
import { countReviewEvent } from './ReviewDiagnostics';
import { smoothDetail } from '../geography/borderRendering';
import { resizeWorldCamera, dragWorldCamera, flatFallback, initialWorldCamera, moveWorldCamera, positionWorldCamera, worldLayout,
  wrapLongitude, type WorldCamera } from '../geography/worldCamera';

/** Atlas-only input; the fictional map and division gestures are independent. */
export function useAtlasCamera(active: boolean, onManualNavigation: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<AtlasSize>({ width: 360, height: 360 });
  const [view, setView] = useState(initialWorldCamera);
  const camera = useRef({ view, size });
  const frame = useRef(0);
  const flight = useRef(0);
  const [flying, setFlying] = useState(false);
  const contacts = useRef(new Map<number, { start: AtlasPoint; point: AtlasPoint; target: Element }>());
  const pinch = useRef<{ view: WorldCamera; middle: AtlasPoint; span: number } | null>(null);
  const finishingPinch = useRef(false);
  const moved = useRef(false);
  const commit = useCallback((next: WorldCamera) => {
    camera.current.view = next;
    if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; setView(camera.current.view); });
  }, []);
  const stopFlight = useCallback(() => {
    if (!flight.current) return;
    cancelAnimationFrame(flight.current);
    flight.current = 0;
    setFlying(false);
  }, []);
  useEffect(() => { if (!active) stopFlight(); }, [active, stopFlight]);
  const cancel = useCallback(() => {
    for (const [id, contact] of contacts.current) if (contact.target.hasPointerCapture(id)) contact.target.releasePointerCapture(id);
    contacts.current.clear(); finishingPinch.current = false; pinch.current = null; moved.current = false;
  }, []);
  function point(x: number, y: number) {
    const rect = ref.current!.getBoundingClientRect();
    return { x: x - rect.left, y: y - rect.top };
  }
  // Store contacts in client coordinates. Safari chrome can move the surface
  // while the fingers remain down; only a geographic anchor needs local coordinates.
  const readPair = useCallback(() => {
    if (contacts.current.size !== 2) return null;
    const [a, b] = [...contacts.current.values()].map(contact => contact.point);
    return { middle: point((a.x + b.x) / 2, (a.y + b.y) / 2), span: Math.hypot(a.x - b.x, a.y - b.y) };
  }, []);
  const rebasePinch = useCallback(() => {
    const pair = readPair();
    pinch.current = pair && { view: camera.current.view, ...pair };
  }, [readPair]);
  useEffect(() => {
    const element = ref.current!;
    countReviewEvent('mounts');
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height || (width === camera.current.size.width && height === camera.current.size.height)) return;
      stopFlight();
      countReviewEvent('resizes');
      const next = { width, height };
      camera.current.size = next; setSize(next);
      commit(resizeWorldCamera(camera.current.view, next));
      rebasePinch();
    });
    observer.observe(element);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (contacts.current.size) return;
      stopFlight();
      onManualNavigation();
      const { view, size } = camera.current;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1);
      const p = point(event.clientX, event.clientY);
      commit(moveWorldCamera(view, size, p, p, view.zoom * Math.exp(-Math.max(-160, Math.min(160, delta)) * .003)));
    };
    // Safari also emits native gesture events. Keep cancellation on the map surface.
    const consume = (event: Event) => { if (event.cancelable) event.preventDefault(); };
    const nativeGestures = ['gesturestart', 'gesturechange', 'gestureend', 'touchmove'];
    for (const name of nativeGestures) element.addEventListener(name, consume, { passive: false });
    element.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('blur', cancel);
    return () => {
      for (const name of nativeGestures) element.removeEventListener(name, consume);
      countReviewEvent('unmounts');
      observer.disconnect(); element.removeEventListener('wheel', wheel); window.removeEventListener('blur', cancel);
      cancel(); cancelAnimationFrame(frame.current); frame.current = 0;
      cancelAnimationFrame(flight.current); flight.current = 0;
    };
  }, [cancel, commit, stopFlight, onManualNavigation, rebasePinch]);
  function pointerDown(event: Pointer<HTMLDivElement>) {
    if (event.button !== 0 || contacts.current.size >= 2) return;
    if (flight.current) onManualNavigation();
    stopFlight();
    const p = { x: event.clientX, y: event.clientY };
    if (!contacts.current.size) { moved.current = false; finishingPinch.current = false; }
    const marker = event.target instanceof Element && event.target.closest('[data-geo-counter]');
    const target = marker || event.currentTarget;
    contacts.current.set(event.pointerId, { start: p, point: p, target });
    target.setPointerCapture(event.pointerId);
    if (contacts.current.size === 2) {
      moved.current = true;
      onManualNavigation();
      finishingPinch.current = false;
      rebasePinch();
    }
  }
  function pointerMove(event: Pointer<HTMLDivElement>) {
    const contact = contacts.current.get(event.pointerId);
    if (!contact) return;
    const previous = contact.point;
    contact.point = { x: event.clientX, y: event.clientY };
    if (finishingPinch.current && contacts.current.size === 1) return;
    if (!moved.current && Math.hypot(contact.point.x - contact.start.x, contact.point.y - contact.start.y) < 6) return;
    const from = moved.current ? previous : contact.start;
    if (!moved.current) onManualNavigation();
    moved.current = true;
    const pair = readPair();
    if (pair) {
      const start = pinch.current;
      if (start && start.span > 0) {
        const zoom = start.view.zoom * pair.span / start.span;
        commit(moveWorldCamera(start.view, camera.current.size, start.middle, pair.middle, zoom, camera.current.view));
      } else rebasePinch();
    } else commit(dragWorldCamera(camera.current.view, camera.current.size, from, contact.point));
  }
  function pointerUp(event: Pointer<HTMLDivElement>) {
    const contact = contacts.current.get(event.pointerId);
    if (!contact) return null;
    if (event.type === 'pointerup') pointerMove(event);
    const tap = event.type === 'pointerup' && !moved.current && contacts.current.size === 1 ? point(contact.point.x, contact.point.y) : null;
    if (contacts.current.size === 2) finishingPinch.current = true;
    contacts.current.delete(event.pointerId); pinch.current = null;
    for (const c of contacts.current.values()) c.start = c.point;
    return tap;
  }
  function zoomBy(factor: number) {
    cancel(); stopFlight();
    onManualNavigation();
    const { view, size } = camera.current, p = { x: size.width / 2, y: size.height / 2 };
    commit(moveWorldCamera(view, size, p, p, view.zoom * factor));
  }
  function reset() { cancel(); stopFlight(); onManualNavigation(); commit(initialWorldCamera(camera.current.view.flatOnly)); }
  const fallbackToFlat = useCallback(() => {
    cancel(); stopFlight(); commit(flatFallback(camera.current.view, camera.current.size));
  }, [cancel, commit, stopFlight]);
  const flyTo = useCallback((target: WorldCamera) => {
    cancel(); stopFlight();
    const { view: start, size } = camera.current;
    const dx = wrapLongitude(target.focus[0] - start.focus[0]), dy = target.focus[1] - start.focus[1];
    const distance = Math.hypot(dx, dy);
    const panTime = distance > .01 ? Math.min(360, 180 + distance * 2) : 0;
    const zoomTime = Math.abs(Math.log(target.zoom / start.zoom)) > .001 ? 440 : 0;
    if (panTime + zoomTime === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit(target);
      return;
    }
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setFlying(true);
    let started: number | undefined;
    let zoomStarted: number | undefined;
    function draw(now: number) {
      started ??= now;
      const elapsed = now - started;
      // Fallback at 1× cannot pan before zooming. On the globe, paint the
      // destination center before increasing scale even after a delayed frame.
      const together = start.flatOnly && start.zoom === 1;
      const pan = together ? smoothDetail(elapsed / (panTime + zoomTime)) :
        panTime ? smoothDetail(elapsed / panTime) : 1;
      if (pan === 1) zoomStarted ??= now;
      const zoom = together ? pan : !zoomTime ? 1 :
        zoomStarted === undefined ? 0 : smoothDetail((now - zoomStarted) / zoomTime);
      const settled = pan === 1 && zoom === 1;
      const next = settled ? target : positionWorldCamera(camera.current.view, size,
        [start.focus[0] + dx * pan, start.focus[1] + dy * pan], start.zoom * (target.zoom / start.zoom) ** zoom);
      camera.current.view = next;
      setView(next);
      if (!settled) flight.current = requestAnimationFrame(draw);
      else { flight.current = 0; setFlying(false); }
    }
    flight.current = requestAnimationFrame(draw);
  }, [cancel, commit, stopFlight]);
  function keyDown(event: Key<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['+', '='].includes(event.key)) zoomBy(1.5);
    else if (['-', '_'].includes(event.key)) zoomBy(1 / 1.5);
    else if (['0', 'Home'].includes(event.key)) reset();
    else {
      const step = event.shiftKey ? 120 : 40;
      const delta: Record<string, AtlasPoint> = { ArrowLeft: { x: step, y: 0 }, ArrowRight: { x: -step, y: 0 }, ArrowUp: { x: 0, y: step }, ArrowDown: { x: 0, y: -step } };
      if (!delta[event.key]) return;
      cancel(); stopFlight();
      onManualNavigation();
      const { view, size } = camera.current, center = { x: size.width / 2, y: size.height / 2 };
      commit(dragWorldCamera(view, size, center, { x: center.x + delta[event.key].x, y: center.y + delta[event.key].y }));
    }
    event.preventDefault();
  }
  const layout = useMemo(() => worldLayout(view, size), [view, size]);
  return { ref, view, size, layout, flying, flyTo, stopFlight, zoomBy, reset, fallbackToFlat,
    events: { onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
      if (moved.current && event.detail > 0) { event.preventDefault(); event.stopPropagation(); }
    }, onPointerDown: pointerDown, onPointerMove: pointerMove, onPointerUp: pointerUp,
      onPointerCancel: pointerUp, onLostPointerCapture: pointerUp, onKeyDown: keyDown } };
}
