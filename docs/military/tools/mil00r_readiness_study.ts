/**
 * MIL-00R revision 3: combat readiness and retreat study on the REAL strategic land resolver.
 *
 *   node --experimental-strip-types docs/military/tools/mil00r_readiness_study.ts \
 *     [--out docs/military/MIL-00R-data/readiness-combat.json] [--md docs/military/MIL-00R-data/READINESS-COMBAT.md]
 *
 * Review-only. The resolver (src/game/strategicLand.ts) is imported and called unchanged. Candidate rules are
 * emulated around it, between weekly settlements, without editing its code:
 *  - the retreat percentage and the recovery weeks are set on the exported LAND_RULES object at run time;
 *  - model A keeps every division's readiness baseline at the nominal 25,000 (the retained reference);
 *  - models B and C set the baseline of every division that is not in a front to its current strength before
 *    each settlement, so a division that joins an engagement is measured against its strength when it joined;
 *  - the minimum strength to attack is applied when orders are written;
 *  - model C's individual withdrawals (own losses or the absolute floor) and the overrun variant are issued as
 *    the engine's own `disengage` (or, for a defender not yet in a front, `move`) orders at the next settlement,
 *    and the recovery week is corrected to what a same-settlement rule would give. Such a withdrawal therefore
 *    happens one settlement later than an implemented rule would, without losses in that settlement.
 * Effectiveness penalties cannot be emulated this way; they use the mirror in mil00r_land_rules.ts, which is
 * first checked against the resolver on every case it covers. Synthetic maps; no economy is involved.
 */
import { writeFileSync } from 'node:fs';
import type { GameState } from '../../../src/game/models.ts';
import { LAND_RULES, collectiveReasons, resolveStrategicLand, startStrategicLand, type CollectiveAction, type CollectiveOrder } from '../../../src/game/strategicLand.ts';
import { NOMINAL, RULE_SETS, mayAttack, openFront, ruleSet, settleFront, type RuleSet } from './mil00r_land_rules.ts';

const knobs = LAND_RULES as unknown as { retreat: number; recoveryWeeks: number };
const ORIGINAL = { retreat: LAND_RULES.retreat, recoveryWeeks: LAND_RULES.recoveryWeeks };

// ---------------------------------------------------------------------------------------------------------
// Synthetic map: two red origins next to one blue province with a blue exit behind it.
// ---------------------------------------------------------------------------------------------------------
interface Region { id: string; owner: string; adj: string[] }
const MAP: Region[] = [
  { id: 'r-rear', owner: 'red', adj: ['r-a', 'r-b'] },
  { id: 'r-a', owner: 'red', adj: ['r-rear', 'r-b', 'b-x'] },
  { id: 'r-b', owner: 'red', adj: ['r-rear', 'r-a', 'b-x'] },
  { id: 'b-x', owner: 'blue', adj: ['r-a', 'r-b', 'b-rear'] },
  { id: 'b-rear', owner: 'blue', adj: ['b-x', 'b-depth'] },
  { id: 'b-depth', owner: 'blue', adj: ['b-rear'] },
];
const TARGET = 'b-x';
interface Unit { id: string; owner: 'red' | 'blue'; region: string; m: number }
const pct = (p: number) => Math.round(NOMINAL * p / 100);
const red = (id: string, p: number, region = 'r-a'): Unit => ({ id, owner: 'red', region, m: pct(p) });
const blue = (id: string, p: number, region = TARGET): Unit => ({ id, owner: 'blue', region, m: pct(p) });

function makeGame(units: Unit[], encircle = false): GameState {
  const game: GameState = {
    week: 1, seed: 1, playerCountryId: 'red',
    countries: [{ id: 'red', name: 'Red', controller: 'player' }, { id: 'blue', name: 'Blue', controller: 'ai' }],
    regions: MAP.map(r => ({ id: r.id, name: r.id, ownerId: encircle && r.id === 'b-rear' ? 'red' : r.owner, adjacentRegionIds: [...r.adj] })),
    relations: [], standingOrders: [], militaryResults: [], diplomaticMessages: [],
    divisions: units.map(u => ({ id: u.id, name: u.id, ownerId: u.owner, regionId: u.region, manpower: u.m, order: { kind: 'defend' as const } })),
  };
  const started = startStrategicLand(game);
  // Every division's retained reference is the nominal full strength, whatever it has now.
  for (const d of started.divisions) started.strategicLand!.readiness[d.id].baseline = NOMINAL;
  return started;
}

// ---------------------------------------------------------------------------------------------------------
// Simulation state and the rule emulation around one settlement.
// ---------------------------------------------------------------------------------------------------------
interface Stats {
  redLoss: number; blueLoss: number; redPrisoners: number; bluePrisoners: number; assaults: number; captureWeek: number | null;
  retreats: number; withdrawals: number; ineligible: number; lowestCommitted: number | null; combatWeeks: Record<string, number>;
  longestStint: number; lastFrontWeek: number;
}
interface Sim { game: GameState; rules: RuleSet; stats: Stats; stint: Record<string, number>; fix: Map<string, number>; serial: number }

const unitOf = (sim: Sim, id: string) => sim.game.divisions.find(d => d.id === id)!;
const frontOf = (sim: Sim, id: string) => sim.game.strategicLand!.fronts.find(f => f.sides.some(s => s.includes(id)));
const ref = (sim: Sim, id: string) => sim.game.strategicLand!.readiness[id].baseline;
const alive = (sim: Sim, id: string) => unitOf(sim, id).manpower > 0;

function order(sim: Sim, ids: string[], action: CollectiveAction): CollectiveOrder {
  const owner = unitOf(sim, ids[0]).ownerId;
  return { id: `${owner}-${sim.game.week}-${sim.serial++}`, countryId: owner, divisionIds: ids, week: sim.game.week, action };
}

/** Divisions that may start an attack this week: the engine's own checks plus the rule set's minimum strength. */
function eligible(sim: Sim, ids: string[], target = TARGET) {
  return ids.filter(id => {
    const u = unitOf(sim, id);
    if (!alive(sim, id) || frontOf(sim, id)) return false;
    if (collectiveReasons(sim.game, order(sim, [id], { kind: 'attack', targetRegionId: target })).length) return false;
    if (!mayAttack(sim.rules, u.manpower)) { sim.stats.ineligible++; return false; }
    return true;
  });
}

function start(units: Unit[], rules: RuleSet, encircle = false): Sim {
  return {
    game: makeGame(units, encircle), rules, serial: 0, fix: new Map(), stint: {},
    stats: { redLoss: 0, blueLoss: 0, redPrisoners: 0, bluePrisoners: 0, assaults: 0, captureWeek: null, retreats: 0, withdrawals: 0, ineligible: 0, lowestCommitted: null, combatWeeks: {}, longestStint: 0, lastFrontWeek: 0 },
  };
}

/** Before orders are written: rule parameters, and (B, C) the reference of every division not in a front. */
function prepare(sim: Sim) {
  knobs.retreat = sim.rules.retreatPct;
  knobs.recoveryWeeks = sim.rules.recoveryWeeks;
  const land = sim.game.strategicLand!;
  if (sim.rules.model !== 'A') for (const d of sim.game.divisions) if (d.manpower > 0 && !frontOf(sim, d.id)) land.readiness[d.id].baseline = d.manpower;
}

function settle(sim: Sim, planned: CollectiveOrder[]) {
  const { rules } = sim;
  const g = sim.game;
  const land = g.strategicLand!;
  const orders = [...planned];
  const leaving = new Set<string>();
  // Model C: divisions worn below their own limit or the absolute floor leave on their own.
  if (rules.model === 'C') {
    for (const f of land.fronts) {
      if (f.suspended !== undefined) continue;
      for (const id of [...f.sides[0], ...f.sides[1]]) {
        const m = unitOf(sim, id).manpower;
        if ((rules.individualPct > 0 && m * 100 <= ref(sim, id) * rules.individualPct) || m * 100 < NOMINAL * rules.floorPct) leaving.add(id);
      }
    }
  }
  // Prospective defenders below the floor, or overrun, step back before the first round of a new attack.
  const attackers = planned.filter(o => o.action.kind === 'attack').flatMap(o => o.divisionIds);
  const existing = land.fronts.find(f => f.target === TARGET && f.kind === 'assault');
  if (attackers.length || existing) {
    const a = [...attackers, ...(existing?.sides[0] ?? [])].reduce((n, id) => n + unitOf(sim, id).manpower, 0);
    const defenders = g.divisions.filter(d => d.regionId === TARGET && d.ownerId === 'blue' && d.manpower > 0);
    const dsum = defenders.reduce((n, d) => n + d.manpower, 0);
    for (const d of defenders) {
      const overrun = rules.overrunPct > 0 && dsum * 100 < a * rules.overrunPct;
      const broken = rules.model === 'C' && d.manpower * 100 < NOMINAL * rules.floorPct;
      if (overrun || broken) leaving.add(d.id);
    }
  }
  const lag = new Set<string>();
  for (const id of leaving) {
    const u = unitOf(sim, id);
    const inFront = frontOf(sim, id);
    const exit = g.regions.find(r => u.regionId !== r.id && r.ownerId === u.ownerId && g.regions.find(x => x.id === u.regionId)!.adjacentRegionIds.includes(r.id));
    if (inFront) { orders.push(order(sim, [id], { kind: 'disengage' })); lag.add(id); }
    else if (exit) orders.push(order(sim, [id], { kind: 'move', targetRegionId: exit.id }));
    else continue;
    sim.fix.set(id, g.week);
    sim.stats.withdrawals++;
  }
  // A division cannot carry two orders: individual withdrawals replace any planned order for it.
  const final = orders.map(o => leaving.has(o.divisionIds[0]) && o.divisionIds.length === 1 ? o : { ...o, divisionIds: o.divisionIds.filter(id => !leaving.has(id)) })
    .filter(o => o.divisionIds.length);
  const attacking = !redFront(sim) && final.some(o => o.action.kind === 'attack');
  for (const o of final) if (o.action.kind === 'attack') for (const id of o.divisionIds) {
    const m = unitOf(sim, id).manpower;
    sim.stats.lowestCommitted = sim.stats.lowestCommitted === null ? m : Math.min(sim.stats.lowestCommitted, m);
  }
  const next = { ...g, ...resolveStrategicLand(g, final), week: g.week + 1 };
  // Recovery for rule-driven withdrawals as a same-settlement rule would set it: a division that qualified at the
  // end of the previous settlement (emulated one settlement late) recovers one week earlier than the engine's
  // disengagement gives; a defender stepping back before a new attack recovers like any withdrawal.
  for (const [id, week] of sim.fix) {
    if (week !== g.week) continue;
    next.strategicLand!.readiness[id].eligibleWeek = week + rules.recoveryWeeks + (lag.has(id) ? 0 : 1);
  }
  if (attacking) sim.stats.assaults++;
  let fought = false;
  for (const e of next.strategicLand!.events) {
    if (e.kind === 'loss') { fought = true; e.countryId === 'red' ? sim.stats.redLoss += e.amount! : sim.stats.blueLoss += e.amount!; }
    if (e.kind === 'prisoners') e.countryId === 'red' ? sim.stats.redPrisoners += e.amount! : sim.stats.bluePrisoners += e.amount!;
    if (e.kind === 'retreat') sim.stats.retreats++;
    if (e.kind === 'capture' && e.countryId === 'red' && sim.stats.captureWeek === null) sim.stats.captureWeek = g.week;
  }
  if (fought) sim.stats.lastFrontWeek = g.week;
  // A division-week in combat is one with a loss round for that division.
  const hit = new Set(next.strategicLand!.events.filter(e => e.kind === 'loss' && e.countryId === 'red').map(e => e.divisionId!));
  for (const d of g.divisions) {
    if (d.ownerId !== 'red') continue;
    if (hit.has(d.id)) {
      sim.stats.combatWeeks[d.id] = (sim.stats.combatWeeks[d.id] ?? 0) + 1;
      sim.stint[d.id] = (sim.stint[d.id] ?? 0) + 1;
      sim.stats.longestStint = Math.max(sim.stats.longestStint, sim.stint[d.id]);
    } else sim.stint[d.id] = 0;
  }
  sim.game = next;
}

// ---------------------------------------------------------------------------------------------------------
// Order policies.
// ---------------------------------------------------------------------------------------------------------
type Policy = (sim: Sim) => CollectiveOrder[];
const captured = (sim: Sim) => sim.game.regions.find(r => r.id === TARGET)!.ownerId === 'red';
const attack = (sim: Sim, ids: string[]) => ids.length ? [order(sim, ids, { kind: 'attack', targetRegionId: TARGET })] : [];
const redFront = (sim: Sim) => sim.game.strategicLand!.fronts.find(f => f.target === TARGET && f.countries[0] === 'red');

const once = (ids: string[]): Policy => sim => sim.game.week === 1 ? attack(sim, eligible(sim, ids)) : [];
const whenever = (ids: string[]): Policy => sim => captured(sim) || redFront(sim) ? [] : attack(sim, eligible(sim, ids));
/** Commit the strongest eligible division whenever nothing is attacking. */
const rotate = (ids: string[]): Policy => sim => {
  if (captured(sim) || redFront(sim)) return [];
  const ready = eligible(sim, ids).sort((x, y) => unitOf(sim, y).manpower - unitOf(sim, x).manpower || (x < y ? -1 : 1));
  return attack(sim, ready.slice(0, 1));
};
/** Attack, then step out voluntarily just before the automatic limit, recover, and attack again. */
const restart = (id: string, stopPct: number): Policy => sim => {
  if (captured(sim)) return [];
  if (frontOf(sim, id)) return unitOf(sim, id).manpower * 100 <= ref(sim, id) * stopPct ? [order(sim, [id], { kind: 'disengage' })] : [];
  return attack(sim, eligible(sim, [id]));
};
/** Lead divisions attack in week 1; others reinforce the engagement at the given weeks. */
const reinforce = (lead: string[], later: [number, string][]): Policy => sim => {
  if (sim.game.week === 1) return attack(sim, eligible(sim, lead));
  const front = redFront(sim);
  if (!front) return [];
  const ids = later.filter(([w, id]) => w === sim.game.week && !frontOf(sim, id) && alive(sim, id)).map(([, id]) => id)
    .filter(id => mayAttack(sim.rules, unitOf(sim, id).manpower) && collectiveReasons(sim.game, order(sim, [id], { kind: 'reinforce', engagementId: front.id })).length === 0);
  return ids.length ? [order(sim, ids, { kind: 'reinforce', engagementId: front.id })] : [];
};
/** Lead attacks; a fresh division reinforces and is withdrawn again as often as the rules allow. */
const churn = (lead: string, extra: string): Policy => sim => {
  if (sim.game.week === 1) return attack(sim, eligible(sim, [lead]));
  const front = redFront(sim);
  if (!front) return [];
  if (frontOf(sim, extra)) return [order(sim, [extra], { kind: 'disengage' })];
  const ok = mayAttack(sim.rules, unitOf(sim, extra).manpower) && collectiveReasons(sim.game, order(sim, [extra], { kind: 'reinforce', engagementId: front.id })).length === 0;
  return ok ? [order(sim, [extra], { kind: 'reinforce', engagementId: front.id })] : [];
};

// ---------------------------------------------------------------------------------------------------------
// Scenarios (owner brief sections 5, 6 and 8).
// ---------------------------------------------------------------------------------------------------------
interface Scenario { id: string; group: string; title: string; units: Unit[]; policy: Policy; weeks: number; encircle?: boolean; untilCapture?: boolean; mirror?: boolean }
const s = (x: Scenario) => x;
const SCENARIOS: Scenario[] = [
  s({ id: 'full-1v1', group: 'Basic', title: 'Full against full (1 v 1)', units: [red('a1', 100), blue('d1', 100)], policy: once(['a1']), weeks: 16, mirror: true }),
  ...[90, 70, 50, 30, 15].map(p => s({ id: `depleted-${p}`, group: 'Depleted against full', title: `Division at ${p}% against a full division`, units: [red('a1', p), blue('d1', 100)], policy: once(['a1']), weeks: 16, mirror: true })),
  s({ id: 'three-60-vs-1', group: 'Weakened coalition', title: 'Three divisions at 60% against one full', units: [red('a1', 60), red('a2', 60), red('a3', 60, 'r-b'), blue('d1', 100)], policy: once(['a1', 'a2', 'a3']), weeks: 16, mirror: true }),
  s({ id: 'three-40-vs-1', group: 'Weakened coalition', title: 'Three divisions at 40% against one full', units: [red('a1', 40), red('a2', 40), red('a3', 40, 'r-b'), blue('d1', 100)], policy: once(['a1', 'a2', 'a3']), weeks: 16, mirror: true }),
  s({ id: 'mixed-vs-1', group: 'Coordinated, mixed strength', title: '100% + 70% + 30% against one full', units: [red('a1', 100), red('a2', 70), red('a3', 30, 'r-b'), blue('d1', 100)], policy: once(['a1', 'a2', 'a3']), weeks: 16, mirror: true }),
  s({ id: 'mixed-vs-2', group: 'Coordinated, mixed strength', title: '100% + 70% + 30% against two full', units: [red('a1', 100), red('a2', 70), red('a3', 30, 'r-b'), blue('d1', 100), blue('d2', 100)], policy: once(['a1', 'a2', 'a3']), weeks: 16, mirror: true }),
  s({ id: 'reinforced', group: 'Reinforcement', title: 'One full division, two full divisions reinforce in week 3, against two full', units: [red('a1', 100), red('a2', 100, 'r-b'), red('a3', 100, 'r-b'), blue('d1', 100), blue('d2', 100)], policy: reinforce(['a1'], [[3, 'a2'], [3, 'a3']]), weeks: 20 }),
  s({ id: 'weak-lead-reinforced', group: 'Reinforcement', title: 'A 60% division attacks two full; two full divisions reinforce in week 2', units: [red('a1', 60), red('a2', 100, 'r-b'), red('a3', 100, 'r-b'), blue('d1', 100), blue('d2', 100)], policy: reinforce(['a1'], [[2, 'a2'], [2, 'a3']]), weeks: 20 }),
  s({ id: 'propped-up', group: 'Reinforcement', title: 'A 40% division attacks with two full against four full; a fresh division reinforces every 2 weeks from week 3', units: [red('a1', 40), red('a2', 100), red('a3', 100), ...[4, 5, 6, 7, 8, 9].map(i => red(`a${i}`, 100, 'r-b')), blue('d1', 100), blue('d2', 100), blue('d3', 100), blue('d4', 100)], policy: reinforce(['a1', 'a2', 'a3'], [[3, 'a4'], [5, 'a5'], [7, 'a6'], [9, 'a7'], [11, 'a8'], [13, 'a9']]), weeks: 26 }),
  s({ id: 'repeated-52', group: 'Repeated offensives', title: 'One division attacks a full division whenever allowed, 52 weeks, no replacements', units: [red('a1', 100), blue('d1', 100)], policy: whenever(['a1']), weeks: 52 }),
  s({ id: 'repeated-two-52', group: 'Repeated offensives', title: 'Two divisions attack together whenever allowed against two full, 52 weeks', units: [red('a1', 100), red('a2', 100, 'r-b'), blue('d1', 100), blue('d2', 100)], policy: whenever(['a1', 'a2']), weeks: 52 }),
  s({ id: 'encircled-defender', group: 'Encirclement', title: 'Three full against one full defender with no friendly exit', units: [red('a1', 100), red('a2', 100), red('a3', 100, 'r-b'), blue('d1', 100)], policy: once(['a1', 'a2', 'a3']), weeks: 16, encircle: true }),
  s({ id: 'encircled-weak-defender', group: 'Encirclement', title: 'Three full against one 50% defender with no friendly exit', units: [red('a1', 100), red('a2', 100), red('a3', 100, 'r-b'), blue('d1', 50)], policy: once(['a1', 'a2', 'a3']), weeks: 16, encircle: true }),
  s({ id: 'voluntary-recommit', group: 'Voluntary retreat', title: 'One full division steps out after losing 15% of its committed strength, recovers and recommits, 52 weeks', units: [red('a1', 100), blue('d1', 100)], policy: restart('a1', 85), weeks: 52 }),
  s({ id: 'rotation-4x60', group: 'Exploits', title: 'Four 60% divisions take turns against one full, 52 weeks', units: [red('a1', 60), red('a2', 60), red('a3', 60, 'r-b'), red('a4', 60, 'r-b'), blue('d1', 100)], policy: rotate(['a1', 'a2', 'a3', 'a4']), weeks: 52 }),
  s({ id: 'restart-vs-2', group: 'Exploits', title: 'Two full divisions step out at 81% of committed and restart, against two full, 52 weeks', units: [red('a1', 100), red('a2', 100), blue('d1', 100), blue('d2', 100)], policy: sim => [...restart('a1', 81)(sim), ...restart('a2', 81)(sim)].filter((o, i, all) => all.findIndex(x => x.divisionIds[0] === o.divisionIds[0]) === i), weeks: 52 }),
  s({ id: 'continuous-vs-2', group: 'Exploits', title: 'Same force attacking until the automatic retreat, against two full, 52 weeks', units: [red('a1', 100), red('a2', 100), blue('d1', 100), blue('d2', 100)], policy: whenever(['a1', 'a2']), weeks: 52 }),
  ...[5, 12, 30].map(p => s({ id: `small-delay-${p}`, group: 'Exploits', title: `Three full against a ${p}% defender`, units: [red('a1', 100), red('a2', 100), red('a3', 100, 'r-b'), blue('d1', p)], policy: once(['a1', 'a2', 'a3']), weeks: 16, mirror: p >= 25 })),
  s({ id: 'near-zero', group: 'Exploits', title: 'A 12% division attacks a full division whenever allowed, 26 weeks', units: [red('a1', 12), blue('d1', 100)], policy: whenever(['a1']), weeks: 26 }),
  s({ id: 'reinforce-churn', group: 'Exploits', title: 'A fresh division repeatedly joins and leaves a full division\'s attack on two full, 26 weeks', units: [red('a1', 100), red('a2', 100, 'r-b'), blue('d1', 100), blue('d2', 100)], policy: churn('a1', 'a2'), weeks: 26 }),
];

function run(sc: Scenario, rules: RuleSet) {
  const sim = start(sc.units, rules, sc.encircle);
  for (let i = 0; i < sc.weeks; i++) {
    prepare(sim);
    settle(sim, sc.policy(sim));
    if (captured(sim) && !sim.game.strategicLand!.fronts.length && (sc.untilCapture ?? true)) break;
  }
  const strength = Object.fromEntries(sim.game.divisions.map(d => [d.id, d.manpower]));
  const captureWeek = sim.stats.captureWeek;
  const lastWeek = captureWeek ?? sim.stats.lastFrontWeek;
  return {
    scenario: sc.id, rules: rules.id, captured: captureWeek !== null, captureWeek, lastWeek, assaults: sim.stats.assaults,
    redLoss: sim.stats.redLoss, blueLoss: sim.stats.blueLoss, redPrisoners: sim.stats.redPrisoners, bluePrisoners: sim.stats.bluePrisoners,
    retreats: sim.stats.retreats, withdrawals: sim.stats.withdrawals, lowestCommitted: sim.stats.lowestCommitted,
    redCombatWeeks: Object.values(sim.stats.combatWeeks).reduce((n, x) => n + x, 0), longestStint: sim.stats.longestStint, strength,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Mirror check and effectiveness penalties.
// ---------------------------------------------------------------------------------------------------------
function mirror(sc: Scenario, rules: RuleSet) {
  // Only the divisions the rule set lets attack take part (the engine refuses the others).
  const att = sc.units.filter(u => u.owner === 'red' && mayAttack(rules, u.m)).map(u => u.m);
  const def = sc.units.filter(u => u.owner === 'blue').map(u => u.m);
  const front = openFront(rules, att, def);
  let redLoss = 0, blueLoss = 0, weeks = 0, outcome = 'continue';
  // Defenders below the floor (C) step back before the first round.
  if (rules.model === 'C' && def.every(m => m * 100 < NOMINAL * rules.floorPct)) return { weeks: 1, redLoss, blueLoss, captured: true };
  while (outcome === 'continue' && weeks < sc.weeks) {
    const r = settleFront(rules, front);
    redLoss += r.attackerLoss; blueLoss += r.defenderLoss; weeks++; outcome = r.outcome;
  }
  return { weeks, redLoss, blueLoss, captured: outcome === 'defender-retreats' };
}

const PENALTY: [number, number][] = [[70, 900], [50, 750]];
function penaltyStudy() {
  const rows = [];
  for (const [label, att] of [['one at 60%', [60]], ['one at 40%', [40]], ['three at 60%', [60, 60, 60]], ['three at 40%', [40, 40, 40]], ['100% + 70% + 30%', [100, 70, 30]]] as [string, number[]][]) {
    for (const withPenalty of [false, true]) {
      const rules: RuleSet = { ...ruleSet('C'), penalty: withPenalty ? PENALTY : undefined };
      const front = openFront(rules, att.map(pct), [pct(100)]);
      let red = 0, blueL = 0, weeks = 0, outcome = 'continue';
      while (outcome === 'continue' && weeks < 30) { const r = settleFront(rules, front); red += r.attackerLoss; blueL += r.defenderLoss; weeks++; outcome = r.outcome; }
      rows.push({ attackers: label, penalty: withPenalty, weeks, outcome, redLoss: red, blueLoss: blueL, exchange: blueL ? Number((red / blueL).toFixed(2)) : null });
    }
  }
  // Exchange ratio of a lone attacker by strength in its first week against a full defender (no penalty).
  const curve = [100, 90, 70, 50, 40, 25, 10].map(p => {
    const front = openFront(ruleSet('C'), [pct(p)], [pct(100)]);
    const r = settleFront(ruleSet('C'), front);
    return { strengthPct: p, ownLoss: r.attackerLoss, ownLossPct: Number((100 * r.attackerLoss / pct(p)).toFixed(2)), inflicted: r.defenderLoss, exchange: Number((r.attackerLoss / Math.max(1, r.defenderLoss)).toFixed(2)), progress: front.progress };
  });
  return { penalty: PENALTY, rows, curve };
}

/**
 * Mirror search with staggered reinforcements: a 40% division attacks with full partners; fresh full divisions
 * join every `every` weeks. Reports how much of its committed strength the weak division has lost when the
 * engagement ends. (Staggered joins are outside the resolver cross-check, which covers simultaneous joins.)
 */
function staggeredSearch() {
  const rows: Record<string, unknown>[] = [];
  for (const defenders of [3, 4, 5]) for (const partners of [1, 2, 3]) for (const every of [1, 2]) for (const count of [6, 10]) {
    const out: Record<string, unknown> = { defenders, partners, every, count };
    for (const id of ['B20', 'C']) {
      const rules = ruleSet(id);
      const f = openFront(rules, [pct(40), ...Array(partners).fill(NOMINAL)], Array(defenders).fill(NOMINAL));
      let week = 0, outcome = 'continue';
      while (outcome === 'continue' && week < 40) {
        week++;
        if (week > 1 && (week - 1) % every === 0 && (week - 1) / every <= count) { f.att.push({ m: NOMINAL, ref: NOMINAL, out: false }); f.pendingAtt.push(false); }
        outcome = settleFront(rules, f).outcome;
      }
      out[id] = { weeks: week, outcome, weakLossPct: Number((100 * (1 - f.att[0].m / pct(40))).toFixed(1)), weakWithdrew: f.att[0].out || f.pendingAtt[0] };
    }
    rows.push(out);
  }
  const max = (id: string) => Math.max(...rows.map(r => (r[id] as { weakLossPct: number }).weakLossPct));
  return { configurations: rows.length, maxWeakLossPctB20: max('B20'), maxWeakLossPctC: max('C'), longestWeeks: Math.max(...rows.map(r => (r.B20 as { weeks: number }).weeks)), rows };
}

// ---------------------------------------------------------------------------------------------------------
// Driver.
// ---------------------------------------------------------------------------------------------------------
function main() {
  const args = process.argv.slice(2);
  const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };
  const results = [];
  for (const sc of SCENARIOS) for (const rules of RULE_SETS) results.push(run(sc, rules));
  knobs.retreat = ORIGINAL.retreat;
  knobs.recoveryWeeks = ORIGINAL.recoveryWeeks;
  // Baseline sanity: with A80 the resolver must reproduce the approved 1 v 1 result.
  const base = results.find(r => r.scenario === 'full-1v1' && r.rules === 'A80')!;
  if (base.redLoss !== 5583 || base.blueLoss !== 4102 || base.lastWeek !== 7) throw new Error('A80 does not reproduce the approved 1 v 1 case.');
  // Mirror check on every single-front case it covers.
  const checks = [];
  for (const sc of SCENARIOS.filter(x => x.mirror)) for (const id of ['A80', 'A60', 'B10', 'B20', 'B30', 'B40', 'C', 'C-noind', 'C-E10']) {
    const rules = ruleSet(id);
    const e = results.find(r => r.scenario === sc.id && r.rules === id)!;
    if (!e.assaults && !e.captured) continue;
    const m = mirror(sc, rules);
    const same = m.redLoss === e.redLoss && m.blueLoss === e.blueLoss && m.captured === e.captured;
    checks.push({ scenario: sc.id, rules: id, same, engine: { redLoss: e.redLoss, blueLoss: e.blueLoss, captured: e.captured }, mirror: m });
  }
  // The six approved MIL-00 cases (full-strength divisions) must give the same result under every B and C rule set
  // with a 20% side threshold as under the current engine rule.
  const approved = [[1, 1, 7, 5583, 4102], [1, 2, 4, 5480, 2372], [1, 3, 4, 5480, 2367], [2, 2, 7, 11166, 8204], [3, 1, 4, 3132, 5480], [3, 2, 6, 9351, 11078]];
  const approvedChecks = [];
  for (const [a, d, weeks, lossA, lossD] of approved) for (const id of ['A80', 'B20', 'C', 'C-noind', 'C-E10', 'C-E40', 'C-F15', 'C-R2', 'C-R4', 'C-O25']) {
    const m = mirror({ id: 'approved', group: '', title: '', units: [...Array.from({ length: a }, (_, i) => red(`a${i}`, 100)), ...Array.from({ length: d }, (_, i) => blue(`d${i}`, 100))], policy: () => [], weeks: 16 }, ruleSet(id));
    const same = m.weeks === weeks && m.redLoss === lossA && m.blueLoss === lossD;
    if (!same) throw new Error(`Approved case ${a} v ${d} changes under ${id}: ${JSON.stringify(m)}`);
    approvedChecks.push({ case: `${a} v ${d}`, rules: id, weeks, lossA, lossD });
  }
  const mismatches = checks.filter(c => !c.same);
  if (mismatches.length) throw new Error(`Mirror differs from the resolver: ${JSON.stringify(mismatches.slice(0, 3))}`);
  // Determinism: a repeat of the whole study gives the same results.
  const again = SCENARIOS.flatMap(sc => RULE_SETS.map(rules => run(sc, rules)));
  knobs.retreat = ORIGINAL.retreat;
  knobs.recoveryWeeks = ORIGINAL.recoveryWeeks;
  const deterministic = JSON.stringify(again) === JSON.stringify(results);
  if (!deterministic) throw new Error('Non-deterministic study.');
  const output = { resolver: 'src/game/strategicLand.ts (unchanged)', ruleSets: RULE_SETS, scenarios: SCENARIOS.map(({ id, group, title, weeks, encircle, units }) => ({ id, group, title, weeks, encircle: Boolean(encircle), units })),
    results, mirrorChecks: { cases: checks.length, mismatches: 0 }, approvedCases: { checks: approvedChecks.length, rules: [...new Set(approvedChecks.map(c => c.rules))], unchanged: true },
    penalties: penaltyStudy(), staggered: staggeredSearch(), deterministic };
  const out = opt('--out');
  const md = opt('--md');
  if (out) writeFileSync(out, JSON.stringify(output, null, 1) + '\n');
  if (md) writeFileSync(md, markdown(output));
  if (!out && !md) console.log(markdown(output));
  process.stderr.write(`Combat study passed: ${results.length} engine runs, ${checks.length} mirror checks identical, deterministic.\n`);
}

function markdown(o: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  L.push('# MIL-00R readiness and retreat: combat results (generated)', '');
  L.push('Generated by `docs/military/tools/mil00r_readiness_study.ts` with the unchanged resolver `src/game/strategicLand.ts`. Do not edit by hand. Rule sets and scenarios are review candidates, not approved rules.', '');
  L.push(`Engine runs: ${o.results.length}. Mirror checks: ${o.mirrorChecks.cases}, all identical to the resolver. The six approved MIL-00 cases (1 v 1 to 3 v 2, full strength) are unchanged under ${o.approvedCases.rules.join(', ')} (${o.approvedCases.checks} checks). Repeat run identical: ${o.deterministic}.`, '');
  L.push('**Columns.** *End* is the week the target was captured (✔) or the last week with an active front. *Assaults* counts attacks opened. Losses are personnel equivalents (PE). *Lowest* is the weakest strength at which a red division started an attack. *Combat wk* sums red division-weeks in combat; *stint* is the longest unbroken run in combat of one division. Final strengths are listed red first.', '');
  L.push('## Rule sets', '');
  L.push(t(['Id', 'Rule set', 'Model', 'Side retreat at', 'Attack from', 'Division limit', 'Floor', 'Recovery weeks', 'Overrun']));
  L.push(t(Array(9).fill('---')));
  for (const r of o.ruleSets) L.push(t([r.id, r.label, r.model, `${r.retreatPct}% of ${r.model === 'A' ? 'nominal' : 'committed'}`, r.model === 'A' ? `> ${r.retreatPct}%${r.minOffensivePct > r.retreatPct ? `, ≥ ${r.minOffensivePct}%` : ''}` : `≥ ${r.minOffensivePct}%`, r.individualPct ? `${r.individualPct}% of committed` : '–', r.floorPct ? `${r.floorPct}%` : '–', r.recoveryWeeks, r.overrunPct ? `${r.overrunPct}%` : '–']));
  L.push('');
  let group = '';
  for (const sc of o.scenarios) {
    if (sc.group !== group) { group = sc.group; L.push(`## ${group}`, ''); }
    L.push(`### ${sc.title} (\`${sc.id}\`)`, '');
    L.push(t(['Rules', 'End', 'Assaults', 'Red loss', 'Blue loss', 'Prisoners red / blue', 'Withdrawals', 'Lowest', 'Combat wk / stint', 'Final strengths']));
    L.push(t(Array(10).fill('---')));
    for (const r of o.results.filter((x: any) => x.scenario === sc.id)) {
      L.push(t([r.rules, `${r.lastWeek}${r.captured ? ' ✔' : ''}`, r.assaults, r.redLoss, r.blueLoss, `${r.redPrisoners} / ${r.bluePrisoners}`, r.withdrawals, r.lowestCommitted, `${r.redCombatWeeks} / ${r.longestStint}`, Object.values(r.strength).join(' · ')]));
    }
    L.push('');
  }
  L.push('## Effectiveness penalties (mirror)', '');
  L.push(`Candidate penalty: strength below 70% counts at ${o.penalties.penalty[0][1] / 10}% and below 50% at ${o.penalties.penalty[1][1] / 10}% in the side's strength. Rule set C, against one full defender.`, '');
  L.push(t(['Attackers', 'Penalty', 'Weeks', 'Outcome', 'Red loss', 'Blue loss', 'Red loss per blue loss']));
  L.push(t(Array(7).fill('---')));
  for (const r of o.penalties.rows) L.push(t([r.attackers, r.penalty ? 'yes' : 'no', r.weeks, r.outcome, r.redLoss, r.blueLoss, r.exchange]));
  const st = o.staggered;
  L.push('', `## Staggered reinforcements (mirror search)`, '', `A 40% division attacks with 1–3 full partners against 3–5 full defenders; fresh full divisions join every 1 or 2 weeks (6 or 10 of them). Over ${st.configurations} configurations the weak division lost at most ${st.maxWeakLossPctB20}% of its committed strength under B 20% and ${st.maxWeakLossPctC}% under C before the engagement ended; the longest engagement lasted ${st.longestWeeks} weeks. Staggered joins are outside the resolver cross-check.`, '');
  L.push('', 'First week of a lone attacker against a full defender (no penalty): the engine already makes weak attackers lose a larger share and inflict less.', '');
  L.push(t(['Strength', 'Own loss (PE)', 'Own loss %', 'Inflicted (PE)', 'Own per inflicted', 'Progress']));
  L.push(t(Array(6).fill('---')));
  for (const c of o.penalties.curve) L.push(t([`${c.strengthPct}%`, c.ownLoss, c.ownLossPct, c.inflicted, c.exchange, c.progress]));
  L.push('');
  return L.join('\n');
}

main();
