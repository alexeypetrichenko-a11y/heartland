import { useEffect, useMemo, useRef, useState } from 'react';
import { collectivePreview, collectiveReasons, militarySelection, stageCollective, type CollectiveAction, type CollectiveOrder } from '../game/strategicLand';
import { readStrategicEngagements } from '../game/strategicCommandView';
import type { GameState } from '../game/models';
import type { PlayerDrafts } from '../game/playerDrafts';
import { DivisionFlag } from './EuropeMap';
import { pendingFormations, updatePendingFormations } from './strategicDrafts';
import type { WeeklyReport } from './weeklyReport';
import './strategicMilitary.css';

export interface ReviewCheckpoint {
  week?: number;
  note: string;
  operate: (operation: 'save' | 'restore', history?: readonly WeeklyReport[]) => void;
}

type Kind = CollectiveAction['kind'];
const labels: Record<Kind, string> = { attack: 'Attack', move: 'Move', defend: 'Defend', reinforce: 'Reinforce', disengage: 'Disengage / retreat' };
const timing: Record<Kind, string> = {
  attack: 'An engagement continues each week until it resolves or your divisions withdraw.',
  move: 'One movement during settlement.',
  defend: 'One order. Hold position after settlement. Committed attackers attempt to withdraw.',
  reinforce: 'One deployment. The formation joins the continuing engagement at settlement and its progress carries forward.',
  disengage: 'One withdrawal attempt. Divisions remain committed until settlement confirms a route.',
};

function buildAction(kind: Kind, target: string): CollectiveAction | null {
  switch (kind) {
    case 'move':
    case 'attack': return target ? { kind, targetRegionId: target } : null;
    case 'reinforce': return target ? { kind, engagementId: target } : null;
    case 'disengage': return target ? { kind, fallbackRegionId: target } : { kind };
    case 'defend': return { kind };
  }
}

export function StrategicMilitaryPanel({ state, drafts, numbers, selected, setSelected, onDrafts, locate, checkpoint, recentReports, inspectFront, active }: {
  state: GameState; drafts: PlayerDrafts; numbers: ReadonlyMap<string, number>;
  selected: readonly string[]; setSelected: (ids: string[]) => void; onDrafts: (drafts: PlayerDrafts) => void;
  locate: (region: string, unit: string) => void; checkpoint?: ReviewCheckpoint; recentReports: readonly WeeklyReport[]; inspectFront?: string; active: boolean;
}) {
  const viewer = state.playerCountryId!;
  const [kind, setKind] = useState<Kind>('attack');
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState('');
  const [replace, setReplace] = useState<string | null>(null);
  const picker = useRef<HTMLDetailsElement>(null);
  const fronts = useMemo(() => readStrategicEngagements(state, viewer), [state, viewer]);
  const roster = useMemo(() => militarySelection(state, viewer, state.divisions.filter(d => d.ownerId === viewer).map(d => d.id)), [state, viewer]);
  const names = useMemo(() => new Map(state.regions.map(r => [r.id, r.name])), [state.regions]);
  const unitName = (id: string) => numbers.has(id) ? 'Division ' + numbers.get(id) : state.divisions.find(d => d.id === id)?.name ?? 'Unknown formation';
  const region = (id?: string | null) => id ? names.get(id) ?? 'Unknown province' : 'No land location';
  const bundle = (action: CollectiveAction, divisionIds: readonly string[], id = 'preview'): CollectiveOrder => ({
    id, action, week: state.week, countryId: viewer, divisionIds: [...divisionIds],
  });
  const targets = useMemo(() => {
    if (kind === 'defend') return [];
    if (kind === 'reinforce') return fronts.filter(front => front.kind === 'assault' && front.status !== 'suspended').map(front => ({ id: front.id, name: front.targetName }));
    // Offer the union of reachable destinations. The preview identifies every incompatible member of a mixed selection.
    return state.regions.filter(area => {
      const action = buildAction(kind, area.id)!;
      return roster.some(unit => !collectiveReasons(state, { id: 'target', countryId: viewer, week: state.week, divisionIds: [unit.id], action }).length);
    }).map(area => ({ id: area.id, name: area.name })).sort((a,b) => a.name.localeCompare(b.name));
  }, [kind, state, roster, fronts, viewer]);
  const action = buildAction(kind, target);
  const preview = action && selected.length ? collectivePreview(state, viewer, bundle(action, selected)) : null;
  const restrictions = useMemo(() => {
    const action = buildAction(kind, target);
    if (!action || !roster.length) return new Map<string,string>();
    const reasons = collectiveReasons(state, { id: 'eligibility', countryId: viewer, week: state.week, divisionIds: roster.map(d => d.id), action });
    return new Map(reasons.map(({divisionId, reason}) => [divisionId, reason]));
  }, [kind, target, state, viewer, roster]);
  const selectedRoster = roster.filter(d => selected.includes(d.id));
  const strength = selectedRoster.reduce((sum,d) => sum + d.strength, 0);
  const pending = useMemo(() => pendingFormations(drafts, state.week), [drafts, state.week]);
  const orders = pending.orders;
  const conflicts = orders.filter(order => order.countryId === viewer && order.divisionIds.some(id => selected.includes(id)));
  const signature = JSON.stringify([state.week, action, selected, conflicts]);
  const reportFronts = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!active || !inspectFront) return;
    const element = Array.from(reportFronts.current?.querySelectorAll<HTMLDetailsElement>('[data-front-id]') ?? [])
      .find(node => node.dataset.frontId === inspectFront);
    if (element) {
      element.open = true;
      element.scrollIntoView({ block: 'nearest' });
      element.querySelector('summary')?.focus({ preventScroll: true });
    }
  }, [active, inspectFront]);

  function chooseAction(next: Kind, destination = '') {
    setKind(next);
    setTarget(destination);
    setReplace(null);
    setMessage('');
  }
  function stage() {
    if (!action || !selected.length) return;
    const proposed = bundle(action, selected, crypto.randomUUID());
    const result = stageCollective(state, orders, proposed);
    if (result.reasons.length) {
      setReplace(null);
      setMessage('Order rejected. Correct the listed formations or destination. Existing orders are retained.');
      return;
    }
    if (result.replaced?.length && signature !== replace) {
      setReplace(signature);
      setMessage('Confirm replacement of the complete pending orders shown above.');
      return;
    }
    onDrafts(updatePendingFormations(drafts, pending, result.drafts));
    setReplace(null);
    const members = kind === 'disengage' ? ' · ' + proposed.divisionIds.map(unitName).join(', ') : '';
    setMessage(labels[kind] + ' staged for Week ' + state.week + members + '.');
  }
  function destination(order: CollectiveOrder) {
    const action = order.action;
    if (action.kind === 'attack' || action.kind === 'move') return region(action.targetRegionId);
    if (action.kind === 'reinforce') return fronts.find(front => front.id === action.engagementId)?.targetName ?? 'Engagement';
    if (action.kind === 'disengage') return action.fallbackRegionId ? region(action.fallbackRegionId) : 'Available friendly fallback';
    return 'Current positions';
  }
  function composeFromFront(next: 'reinforce' | 'disengage', frontId: string) {
    chooseAction(next, next === 'reinforce' ? frontId : '');
    if (picker.current) { picker.current.open = true; picker.current.scrollIntoView({ block: 'start' }); }
  }
  return <section className="command-panel" aria-label="Strategic military command">
    <section className="command-card" aria-label="Active engagements" ref={reportFronts}>
      <h2>Active engagements <small>{fronts.length}</small></h2>
      {!fronts.length && <p>No continuing engagements.</p>}
      {fronts.map(front => <details className="command-front" key={front.id} data-front-id={front.id}>
        <summary><strong>{front.targetName}</strong> · {front.progressLabel}<span>{front.divisionIds.length} friendly · {front.strength.toLocaleString()} remaining · {front.rounds} combat {front.rounds === 1 ? 'week' : 'weeks'}</span></summary>
        <p>{front.durationWeeks} {front.durationWeeks === 1 ? 'week' : 'weeks'} committed · {front.divisionIds.map(unitName).join(', ')} · {front.losses.toLocaleString()} latest losses among current members.</p>
        <p>{front.status === 'suspended' ? 'Suspended pending an eligible route.' : 'Continuing at the next settlement.'}</p>
        <div className="command-actions"><button type="button" disabled={front.kind !== 'assault' || front.status === 'suspended'} onClick={() => composeFromFront('reinforce', front.id)}>Choose reinforcements</button>
        <button type="button" onClick={() => composeFromFront('disengage', front.id)}>Prepare disengagement</button>
        <button type="button" onClick={() => { setSelected(front.divisionIds); composeFromFront('disengage', front.id); }}>Select all {front.divisionIds.length} to disengage</button></div>
      </details>)}
    </section>
    <section className="command-card" aria-label="Collective orders">
      <h2>Collective orders</h2>
      <details className="command-picker" ref={picker}><summary>Choose formations <small>{selected.length} selected</small></summary>
        <div className="command-actions">
          <button type="button" disabled={!action} onClick={() => setSelected([...new Set([...selected, ...roster.filter(unit => !restrictions.has(unit.id)).map(unit => unit.id)])])}>Select all eligible</button>
          <button type="button" disabled={!selected.length} onClick={() => setSelected([])}>Clear selection</button>
        </div>
        <ul className="command-roster" aria-label="Formation roster">{roster.map(unit => {
          const chosen = selected.includes(unit.id);
          const pending = orders.find(order => order.countryId === viewer && order.divisionIds.includes(unit.id));
          return <li key={unit.id} data-selected={chosen}><label>
            <input type="checkbox" value={unit.id} checked={chosen} aria-label={'Select ' + unitName(unit.id).toLowerCase()}
              onChange={() => setSelected(chosen ? selected.filter(id => id !== unit.id) : [...selected, unit.id])}/>
            <DivisionFlag country={viewer} number={numbers.get(unit.id)}/>
            <span><strong>{unitName(unit.id)}</strong> · {region(unit.regionId)}
            <small>{unit.strength.toLocaleString()} · {Math.round(100 * unit.strength / 25000)}% nominal · {unit.status}{unit.band && unit.band !== unit.status && ' · ' + unit.band}</small>
            {unit.engagementId && <small>Engaged at {region(unit.destination)}</small>}
            {pending && <small>Pending {labels[pending.action.kind]}</small>}
            {restrictions.has(unit.id) && <small>{restrictions.get(unit.id)}</small>}</span>
          </label>{unit.regionId && unit.strength > 0 && <button aria-label={'Locate ' + unitName(unit.id)} onClick={() => locate(unit.regionId!, unit.id)}>Locate</button>}</li>;
        })}</ul>
      </details>
      <p className="command-total" role="status">{selected.length} selected · {strength.toLocaleString()} personnel equivalents</p>
      {selected.length > 0 && <p className="command-members">{selected.map(unitName).join(', ')}<br/>From {[...new Set(selectedRoster.map(unit => region(unit.regionId)))].join(', ')}</p>}
      <div className="command-fields"><label>Action<select aria-label="Action" value={kind} onChange={event => chooseAction(event.target.value as Kind)}>
        {Object.entries(labels).map(([id,label]) => <option value={id} key={id}>{label}</option>)}</select></label>
        {kind !== 'defend' && <label>{kind === 'reinforce' ? 'Engagement' : kind === 'disengage' ? 'Preferred fallback' : 'Destination'}
          <select aria-label={kind === 'reinforce' ? 'Engagement' : kind === 'disengage' ? 'Preferred fallback' : 'Destination'} value={target} onChange={event => { setTarget(event.target.value); setMessage(''); setReplace(null); }}>
            <option value="">{kind === 'disengage' ? 'Automatic friendly fallback' : 'Choose ' + (kind === 'reinforce' ? 'engagement' : 'province')}</option>
            {targets.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
      </div>
      {!targets.length && (kind === 'attack' || kind === 'move' || kind === 'reinforce') &&
        <p>{kind === 'reinforce' ? 'No engagement is open to reinforcements.' : 'Your formations have no eligible land destination for this action.'}</p>}
      <p>{timing[kind]}</p>
      {preview && preview.reasons.length > 0 && <ul aria-label="Eligibility restrictions">{preview.reasons.map(row => <li key={row.divisionId}><strong>{unitName(row.divisionId)}</strong> · {row.reason}</li>)}</ul>}
      {conflicts.length > 0 && <div className="command-conflicts"><strong>Would replace {conflicts.length} complete pending {conflicts.length === 1 ? 'order' : 'orders'}</strong>
        <ul>{conflicts.map(order => <li key={order.id}>{labels[order.action.kind]} · {destination(order)} · {order.divisionIds.map(unitName).join(', ')}</li>)}</ul></div>}
      <div className="command-confirm"><strong>Executes during Week {state.week}<small>Results in Week {state.week} report</small>
        {kind === 'disengage' && selected.length > 0 && <small>Withdraw {selected.map(unitName).join(', ')}</small>}</strong>
        <button type="button" disabled={!action || !selected.length} onClick={stage}>{replace === signature ? 'Confirm replacement' : 'Stage collective order'}</button>
        {replace === signature && <button onClick={() => { setReplace(null); setMessage('Replacement cancelled.'); }}>Keep existing orders</button>}</div>
      {message && <p role="status">{message}</p>}
    </section>
    <section className="command-card" aria-label="Pending orders"><h2>Pending orders <small>{orders.length}</small></h2>
      {!orders.length && <p>No orders staged.</p>}
      {orders.filter(order => order.countryId === viewer).map(order => <div data-bundle-id={order.id} key={order.id} className="command-pending">
        <p><strong>{labels[order.action.kind]}</strong> · {destination(order)}<br/>{order.divisionIds.map(unitName).join(', ')} · Week {order.week}</p>
        <button onClick={() => { onDrafts(updatePendingFormations(drafts, pending, orders.filter(other => other.id !== order.id))); setReplace(null); setMessage('Pending collective order cancelled.'); }}>Cancel pending order</button>
      </div>)}
    </section>
    {checkpoint && <details className="command-card"><summary>Review checkpoint</summary>
      <p>Stored in this tab’s memory until reload. {checkpoint.week && 'Saved Week ' + checkpoint.week + '.'}</p>
      <div className="command-actions"><button onClick={() => checkpoint.operate('save', recentReports)}>Save review checkpoint</button>
      <button disabled={!checkpoint.week} onClick={() => checkpoint.operate('restore')}>Restore review checkpoint</button></div>
      {checkpoint.note && <p role="status">{checkpoint.note}</p>}
    </details>}
  </section>;
}
