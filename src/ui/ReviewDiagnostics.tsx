import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { GameState } from '../game/models';

const counters = { mounts: 0, unmounts: 0, resizes: 0, viewportEvents: 0, contextLosses: 0, restores: 0 };
const errors: string[] = [];
const tracking = import.meta.env.MODE === 'geo01-local' && new URLSearchParams(location.search).has('diagnostics');
export function countReviewEvent(event: keyof typeof counters) {
  if (tracking) counters[event]++;
}
function remember(message: string) {
  if (tracking) errors.splice(0, errors.length, ...errors.slice(-4), message);
}
// Arbitrary error messages or rejected payloads can contain user data. Keep only a class and local code location.
function errorClass(value: unknown) {
  return value instanceof Error && ['TypeError','RangeError','ReferenceError','SyntaxError','Error'].includes(value.name) ? value.name : 'Error';
}
export function recordBoundaryError(error: Error) {
  remember('Screen error · ' + errorClass(error));
}

export function ReviewDiagnostics({ build, view, state, selected, busy, controls }: {
  controls: Ref<{ open(): void }>;
  build: string; view: string; state?: GameState; selected: number; busy: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [report, setReport] = useState('');
  const [copyState, setCopyState] = useState('');
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (e.target !== window) { remember('Resource load error'); return; }
      const chunk = e.filename?.match(/\/assets\/([\w.-]+\.js)(?:$|\?)/)?.[1];
      remember(errorClass(e.error) + (chunk ? ' in ' + chunk + ' line ' + e.lineno + ':' + e.colno : ' in page'));
    };
    const rejected = (e: PromiseRejectionEvent) => remember('Unhandled rejection · ' + errorClass(e.reason));
    const restored = (event: PageTransitionEvent) => { if (event.persisted) countReviewEvent('restores'); };
    window.addEventListener('pageshow', restored);
    const lost = () => countReviewEvent('contextLosses');
    const resized = () => countReviewEvent('viewportEvents');
    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', rejected);
    document.addEventListener('webglcontextlost', lost, true);
    window.visualViewport?.addEventListener('resize', resized);
    window.visualViewport?.addEventListener('scroll', resized);
    return () => {
      window.removeEventListener('pageshow', restored);
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', rejected);
      document.removeEventListener('webglcontextlost', lost, true);
      window.visualViewport?.removeEventListener('resize', resized);
      window.visualViewport?.removeEventListener('scroll', resized);
    };
  }, []);
  function open() {
    const vv = window.visualViewport;
    const bounds = { x: vv?.offsetLeft ?? 0, y: vv?.offsetTop ?? 0, width: vv?.width ?? innerWidth, height: vv?.height ?? innerHeight };
    const rect = (r?: { x: number; y: number; width: number; height: number }) =>
      r ? [r.x, r.y, r.width, r.height].map(Math.round).join(', ') : 'absent';
    const visible = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return r.width > 0 && r.height > 0 && x >= bounds.x && y >= bounds.y && x < bounds.x + bounds.width &&
        y < bounds.y + bounds.height && el.contains(document.elementFromPoint(x, y));
    };
    const nav = document.querySelector<HTMLElement>('.game-nav');
    const atlas = document.querySelector<HTMLElement>('.atlas-viewport');
    const data = atlas?.dataset;
    const buttons = Array.from(nav?.querySelectorAll('button') ?? []);
    const owned = new Set(state?.divisions.filter(d => d.ownerId === state.playerCountryId && d.manpower > 0).map(d => d.id));
    const represented = new Set<string>();
    for (const counter of document.querySelectorAll<HTMLElement>('[data-geo-counter]')) {
      if (visible(counter)) for (const id of counter.dataset.members?.split(' ') ?? []) if (owned.has(id)) represented.add(id);
    }
    setReport([
      'Build ' + build, 'App ' + view + (busy ? ' · loading' : ''),
      'Campaign ' + (state ? state.playerCountryId + ' · week ' + state.week : 'none'),
      'Section ' + (view === 'game' ? nav?.querySelector('[aria-current=page]')?.textContent : '—'),
      'Visual viewport (x,y,w,h) ' + rect(bounds) + ' · scale ' + (vv?.scale ?? 1),
      'Map (x,y,w,h) ' + rect(atlas?.getBoundingClientRect()),
      'Navigation (x,y,w,h) ' + rect(nav?.getBoundingClientRect()) + ' · hittable ' + buttons.filter(visible).length + '/5',
      'Projection ' + (data?.projection ?? 'unavailable') + ' · zoom ' + Number(data?.zoom ?? 0).toFixed(2),
      'WebGL ' + (data?.globeStatus ?? 'unavailable') + ' · context losses ' + counters.contextLosses,
      'Province shapes ' + (data?.provinceCount ?? 0) + '/46' + (data?.provinceError ? ' · ' + data.provinceError : ''),
      'Owned ' + owned.size + ' · anchored ' + (data?.ownedWithAnchors ?? 0) + ' · represented at hittable flags ' + represented.size + ' · selected ' + selected,
      'Renderer mounts ' + counters.mounts + ' · unmounts ' + counters.unmounts + ' · measured resizes ' + counters.resizes + ' · viewport events ' + counters.viewportEvents,
      'Page cache restores ' + counters.restores + ' · ' + document.visibilityState,
      'Recent runtime errors · ' + (errors.join(' / ') || 'none recorded'),
    ].join('\n'));
    setCopyState('');
    dialog.current?.showModal();
  }
  useImperativeHandle(controls, () => ({ open }));
  return <div className="geo-review-diagnostics">
    <dialog ref={dialog} aria-label="Review diagnostics"><pre>{report}</pre>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(report); setCopyState('Copied'); }
        catch { setCopyState('Press and hold the report to select and copy it.'); }
      }}>Copy diagnostics</button>
      <button type="button" onClick={() => dialog.current?.close()}>Close diagnostics</button>
      <p role="status">{copyState}</p>
    </dialog></div>;
}
