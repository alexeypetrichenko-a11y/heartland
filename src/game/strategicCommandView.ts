import type { GameState } from './models.ts';
import { militaryEvents, militarySelection, type CollectiveOrder } from './strategicLand.ts';

type Placement = Parameters<typeof militarySelection>[3];
type PublicRegion = { id: string; name: string };
export type StrategicReportRecord = { title: string; message: string; region?: PublicRegion; engagementId?: string };

function ownedUnits(game: GameState, viewer: string, present?: Placement) {
  const ids = game.divisions.filter(unit => unit.ownerId === viewer && unit.manpower > 0).map(unit => unit.id);
  return militarySelection(game, viewer, ids, present).filter(unit => unit.regionId !== null);
}

export function readStrategicEngagements(game: GameState, viewer: string, present?: Placement) {
  const units = ownedUnits(game, viewer, present);
  const events = militaryEvents(game, viewer);
  return (game.strategicLand?.fronts ?? []).flatMap(front => {
    const members = units.filter(unit => unit.engagementId === front.id);
    if (!members.length) return [];
    const divisionIds = members.map(unit => unit.id);
    const losses = events.reduce((n, e) => n + (e.kind === 'loss' && e.divisionId && divisionIds.includes(e.divisionId) ? e.amount ?? 0 : 0), 0);
    const status = members[0].status === 'suspended' ? 'suspended' as const : 'active' as const;
    const ownSide = front.countries[0] === viewer ? 0 : 1;
    const pinned = front.blocked[ownSide] > 0;
    const encircled = divisionIds.some(id => (front.enclosed[id] ?? 0) > 0);
    return [{
      id: front.id, kind: front.kind, status, targetRegionId: front.target,
      targetName: game.regions.find(region => region.id === front.target)?.name ?? front.target,
      divisionIds, strength: members.reduce((total, unit) => total + unit.strength, 0),
      origins: [...new Set(members.flatMap(unit => unit.regionId ? [unit.regionId] : []))].sort(),
      rounds: front.rounds, losses, pinned, encircled,
      durationWeeks: front.rounds + (front.suspended === undefined ? 0 : Math.max(0, game.week - 1 - front.suspended)),
      // No player observation of relative momentum or of opposing strength exists in v1.
      progressLabel: encircled ? 'Encircled · friendly withdrawal blocked' : pinned ? 'Pinned · friendly withdrawal blocked' :
        status === 'suspended' ? 'Suspended · withdrawal routes unresolved' :
        losses ? 'Fighting continues · friendly casualties reported' : 'Engaged · progress unconfirmed',
    }];
  });
}

// These observations add context to the saved latest report. They never enter a command
// or resolver. A v2 save made before these observations existed still has its land events.
export interface StrategicComparison {
  countryId: string;
  week: number;
  reinforcements: { divisionId: string; regionId: string }[];
  orderedWithdrawals: string[];
  endedTargets: string[];
  repelledTargets: string[];
  lostControl: string[];
}

export function compareStrategicWeek(before: GameState, after: GameState, orders: readonly CollectiveOrder[]): StrategicComparison | undefined {
  const viewer = after.playerCountryId;
  if (!viewer || !before.strategicLand || !after.strategicLand) return;
  const events = militaryEvents(after, viewer);
  const prior = readStrategicEngagements(before, viewer);
  const current = readStrategicEngagements(after, viewer);
  const comparison: StrategicComparison = {
    countryId: viewer, week: before.week, reinforcements: [], orderedWithdrawals: [],
    endedTargets: [...new Set(prior.filter(front => !current.some(other => other.id === front.id) &&
      !events.some(event => event.kind === 'suspension-closed' && event.engagementId === front.id)).map(front => front.targetRegionId))],
    repelledTargets: [],
    lostControl: before.regions.filter(region => region.ownerId === viewer &&
      after.regions.some(other => other.id === region.id && other.ownerId !== viewer)).map(region => region.id),
  };
  for (const order of orders) {
    if (order.countryId !== viewer || order.week !== before.week) continue;
    if (events.some(e => e.kind === 'rejected' && (!e.divisionId || order.divisionIds.includes(e.divisionId)))) continue;
    const action = order.action;
    if (action.kind === 'reinforce') {
      const front = prior.find(f => f.id === action.engagementId && f.status === 'active' && f.kind === 'assault');
      if (front) for (const divisionId of order.divisionIds) {
        comparison.reinforcements.push({ divisionId, regionId: front.targetRegionId });
      }
    }
    if (action.kind === 'disengage' || action.kind === 'defend') {
      for (const divisionId of order.divisionIds) {
        if (events.some(e => e.kind === 'blocked' && e.divisionId === divisionId)) continue;
        const leavingFront = before.strategicLand.fronts.find(f => f.sides[0].includes(divisionId) ||
          (f.kind === 'clash' && f.sides[1].includes(divisionId)));
        if ((action.kind === 'disengage' || leavingFront) &&
          events.some(e => e.kind === 'retreat' && e.divisionId === divisionId)) comparison.orderedWithdrawals.push(divisionId);
      }
    }
  }
  const previousControl = new Map(before.regions.map(region => [region.id, region.ownerId]));
  for (const front of prior) {
    if (front.kind !== 'assault' || events.some(e => e.kind === 'suspension-closed' && e.engagementId === front.id) || !comparison.endedTargets.includes(front.targetRegionId) ||
      !before.strategicLand.fronts.some(f => f.id === front.id && f.countries[0] === viewer)) continue;
    const controller = after.regions.find(region => region.id === front.targetRegionId)?.ownerId;
    // A confirmed surviving withdrawal from an unsuccessful assault. An ordered exit,
    // a third country's capture and an unexplained front ending do not establish defeat.
    if (controller !== viewer && controller === previousControl.get(front.targetRegionId) &&
      !front.divisionIds.some(id => comparison.orderedWithdrawals.includes(id)) &&
      events.some(e => e.kind === 'retreat' && e.divisionId && front.divisionIds.includes(e.divisionId))) {
      comparison.repelledTargets.push(front.targetRegionId);
    }
  }
  return comparison;
}

export function readStrategicReport(game: GameState, viewer: string, comparison?: StrategicComparison) {
  const records: StrategicReportRecord[] = [];
  let losses = 0, prisoners = 0;
  if (!game.strategicLand) return { losses, prisoners, records };
  const observations = comparison?.countryId === viewer && comparison.week === game.week - 1 ? comparison : undefined;
  const regions = new Map(game.regions.map(({ id, name }) => [id, { id, name }]));
  const units = new Map(game.divisions.filter(unit => unit.ownerId === viewer).map(unit => [unit.id, unit]));
  const fronts = readStrategicEngagements(game, viewer);
  for (const front of fronts) {
    records.push({ title: `${front.status === 'suspended' ? 'Suspended engagement' : 'Active engagement'} · ${front.targetName}`,
      message: `${front.divisionIds.length} friendly formations · ${front.strength.toLocaleString('en-US')} remaining. ${front.progressLabel}.`,
      region: regions.get(front.targetRegionId), engagementId: front.id });
  }
  for (const event of militaryEvents(game, viewer)) {
    const unit = event.divisionId && units.get(event.divisionId);
    if (event.divisionId && !unit) continue;
    const name = unit ? unit.name : 'Formation';
    const remaining = unit ? ` Remaining strength: ${unit.manpower.toLocaleString('en-US')}.` : '';
    const region = event.regionId ? regions.get(event.regionId) : undefined;
    const target = region?.name ?? 'the region';
    const front = fronts.find(f => event.divisionId ? f.divisionIds.includes(event.divisionId) : f.targetRegionId === event.regionId);
    const add = (title: string, message: string) => records.push({ title, message, region, engagementId: front?.id });
    switch (event.kind) {
      case 'loss': losses += event.amount ?? 0; add(`${name} · casualties`, `${(event.amount ?? 0).toLocaleString('en-US')} friendly personnel lost in combat.${remaining}`); break;
      case 'prisoners': prisoners += event.amount ?? 0; add(`${name} surrendered`, `${(event.amount ?? 0).toLocaleString('en-US')} friendly personnel taken prisoner.${remaining}`); break;
      case 'retreat': {
        const label = event.withdrawal === 'disorganised' ? 'withdrew disorganised' :
          event.withdrawal === 'individual-loss' ? 'withdrew after individual losses' : !observations ? 'retreated' : observations.orderedWithdrawals.includes(event.divisionId!) ? 'disengaged as ordered' : 'retreated automatically';
        add(`${name} ${label}`, `Survivors withdrew to ${target}.${remaining}`); break;
      }
      case 'capture': add(`${target} captured`, 'Your country gained control.'); break;
      case 'moved': add(`${name} moved`, `Arrived in ${target}.`); break;
      case 'suspension-closed':
        records.push({ title: `Suspended engagement ended at ${target}`, region,
          message: 'Remaining formations hold their positions. No territory changed hands in this engagement. Combat will not resume automatically. Another attack requires a new order.' });
        break;
      case 'suspended': add(`Combat suspended at ${target}`, 'The engagement is awaiting a usable withdrawal route.'); break;
      case 'blocked': add(`${name} blocked`, event.reason ?? 'Withdrawal could not be completed.'); break;
      case 'rejected': add('Order rejected', event.reason ?? 'The order could not be executed.'); break;
      case 'contested': add(`Competing claims at ${target}`, 'The attack did not proceed.'); break;
    }
  }
  for (const entry of observations?.reinforcements ?? []) {
    const unit = units.get(entry.divisionId), region = regions.get(entry.regionId);
    if (unit && region) records.push({ title: `${unit.name} reinforced ${region.name}`, message: 'Joined the engagement this week.', region,
      engagementId: fronts.find(f => f.targetRegionId === region.id && f.divisionIds.includes(unit.id))?.id });
  }
  for (const id of observations?.endedTargets ?? []) {
    const region = regions.get(id);
    if (region && observations?.repelledTargets.includes(id)) {
      records.push({ title: `Assault repelled at ${region.name}`, message: 'Surviving friendly formations withdrew. The province remained under its previous controller.', region });
    } else if (region) {
      records.push({ title: `Engagement ended at ${region.name}`, message: 'Your formations are no longer committed to this engagement.', region });
    }
  }
  for (const id of observations?.lostControl ?? []) {
    const region = regions.get(id);
    if (region) records.push({ title: `Control lost at ${region.name}`, message: 'Your country no longer controls this province.', region });
  }
  return { losses, prisoners, records };
}

export type StrategicRoute = {
  kind: 'move' | 'attack' | 'active' | 'reinforce' | 'retreat' | 'withdraw' | 'defend' | 'suspended';
  origin?: string | null;
  destination: string;
  fixture?: boolean;
};

export function strategicOrderRoutes(game: GameState, viewer: string, orders: readonly CollectiveOrder[], present?: Placement): StrategicRoute[] {
  if (!game.strategicLand) return [];
  const units = new Map(ownedUnits(game, viewer, present).map(unit => [unit.id, unit]));
  const fronts = readStrategicEngagements(game, viewer, present);
  const routes: StrategicRoute[] = [];
  for (const order of orders) {
    if (order.countryId !== viewer || order.week !== game.week) continue;
    const action = order.action;
    for (const id of order.divisionIds) {
      const origin = units.get(id)?.regionId;
      if (!origin) continue;
      if (action.kind === 'attack' || action.kind === 'move') routes.push({ kind: action.kind, origin, destination: action.targetRegionId });
      if (action.kind === 'reinforce') {
        const front = fronts.find(f => f.id === action.engagementId);
        if (front) routes.push({ kind: 'reinforce', origin, destination: front.targetRegionId });
      }
      if (action.kind === 'defend') routes.push({ kind: 'defend', destination: origin });
      if (action.kind === 'disengage') routes.push({ kind: 'withdraw', destination: origin });
    }
  }
  for (const front of fronts) for (const origin of front.origins) {
    routes.push({ kind: front.status === 'suspended' ? 'suspended' : 'active',
      ...(origin === front.targetRegionId ? {} : { origin }), destination: front.targetRegionId });
  }
  for (const event of militaryEvents(game, viewer)) {
    if (event.kind === 'retreat' && event.regionId) routes.push({ kind: 'retreat', destination: event.regionId });
  }
  return [...new Map(routes.map(route => [JSON.stringify(route), route])).values()];
}
