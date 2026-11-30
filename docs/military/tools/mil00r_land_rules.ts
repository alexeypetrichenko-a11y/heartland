/**
 * MIL-00R revision 3: candidate readiness and retreat rule sets, and an exact single-front mirror of the
 * MIL-00-ENGINE arithmetic (src/game/strategicLand.ts on main 3b75461).
 *
 * Review-only study code. Nothing here is used by the game. The mirror reproduces, for one front whose
 * participants are all present from the first week: integer strength sums, the +15% defence bonus, per-unit
 * floor losses at min(600, floor(300 x opposing / own)) basis points, truncated progress at pace 45 bounded to
 * +/-100, side retreat on progress or strength, and (for the hybrid rule sets) individual withdrawal. The
 * readiness study checks it against the real resolver case by case before it is used for anything the
 * resolver cannot run (effectiveness penalties, and the per-slot fronts of the economic study).
 */

export const NOMINAL = 25000;
export const ENGINE = { baseLoss: 300, maxLoss: 600, defence: 115, pace: 45, breakthrough: 100 } as const;

export type Model = 'A' | 'B' | 'C';
export interface RuleSet {
  id: string;
  label: string;
  /** A: reference is the retained nominal strength. B: strength when the division joined the engagement. C: B plus individual limits. */
  model: Model;
  /** A side retreats when its strength is at or below this % of its summed references (A: nominal; B/C: committed). */
  retreatPct: number;
  /** Lowest strength, % of nominal, allowed to start an attack or reinforce. In A the engine requires strictly more than retreatPct. */
  minOffensivePct: number;
  /** C: a division below this % of nominal withdraws on its own, attacking or defending (0 = none). */
  floorPct: number;
  /** C: a division at or below this % of its own committed strength withdraws on its own (0 = none). */
  individualPct: number;
  /** Full weeks out of combat after a retreat or withdrawal (engine: recoveryWeeks). */
  recoveryWeeks: number;
  /** Defenders below this % of the attacking strength withdraw before losses (0 = none). */
  overrunPct: number;
  /** Mirror only: effectiveness multipliers (per 1,000) by band of nominal strength, [minimum %, factor]. */
  penalty?: [number, number][];
}

const base = { floorPct: 0, individualPct: 0, recoveryWeeks: 1, overrunPct: 0 };
const C = { model: 'C' as const, retreatPct: 80, minOffensivePct: 25, floorPct: 25, individualPct: 70, recoveryWeeks: 1, overrunPct: 0 };

/** Every rule set the study compares. The ids are stable keys in the generated data. */
export const RULE_SETS: RuleSet[] = [
  { id: 'A80', label: 'A · nominal 80% (current engine)', model: 'A', retreatPct: 80, minOffensivePct: 80, ...base },
  { id: 'A80-E90', label: 'A · nominal 80%, 90% to attack (revision 2)', model: 'A', retreatPct: 80, minOffensivePct: 90, ...base },
  { id: 'A60', label: 'A · nominal 60%', model: 'A', retreatPct: 60, minOffensivePct: 60, ...base },
  { id: 'B10', label: 'B · lose 10% of committed', model: 'B', retreatPct: 90, minOffensivePct: 25, ...base },
  { id: 'B20', label: 'B · lose 20% of committed', model: 'B', retreatPct: 80, minOffensivePct: 25, ...base },
  { id: 'B30', label: 'B · lose 30% of committed', model: 'B', retreatPct: 70, minOffensivePct: 25, ...base },
  { id: 'B40', label: 'B · lose 40% of committed', model: 'B', retreatPct: 60, minOffensivePct: 25, ...base },
  { id: 'C', label: 'C · candidate: side 20%, division 30%, floor 25%, attack from 25%', ...C },
  { id: 'C-x10', label: 'C · side 10%, division 20%', ...C, retreatPct: 90, individualPct: 80 },
  { id: 'C-x30', label: 'C · side 30%, division 40%', ...C, retreatPct: 70, individualPct: 60 },
  { id: 'C-x40', label: 'C · side 40%, division 50%', ...C, retreatPct: 60, individualPct: 50 },
  { id: 'C-ind20', label: 'C · division limit equal to side (20%)', ...C, individualPct: 80 },
  { id: 'C-noind', label: 'C · floor only, no division limit', ...C, individualPct: 0 },
  { id: 'C-E10', label: 'C · attack from 10% (floor 10%)', ...C, minOffensivePct: 10, floorPct: 10 },
  { id: 'C-E40', label: 'C · attack from 40%', ...C, minOffensivePct: 40 },
  { id: 'C-E50', label: 'C · attack from 50%', ...C, minOffensivePct: 50 },
  { id: 'C-E70', label: 'C · attack from 70%', ...C, minOffensivePct: 70 },
  { id: 'C-E90', label: 'C · attack from 90%', ...C, minOffensivePct: 90 },
  { id: 'C-F15', label: 'C · floor 15% (attack from 25%)', ...C, floorPct: 15 },
  { id: 'C-F40', label: 'C · floor 40% (attack from 40%)', ...C, minOffensivePct: 40, floorPct: 40 },
  { id: 'C-F50', label: 'C · floor 50% (attack from 50%)', ...C, minOffensivePct: 50, floorPct: 50 },
  { id: 'C-R2', label: 'C · two recovery weeks', ...C, recoveryWeeks: 2 },
  { id: 'C-R4', label: 'C · four recovery weeks', ...C, recoveryWeeks: 4 },
  { id: 'C-O25', label: 'C · overrun below 25% of attackers', ...C, overrunPct: 25 },
];
export const ruleSet = (id: string) => {
  const found = RULE_SETS.find(r => r.id === id);
  if (!found) throw new Error(`Unknown rule set ${id}`);
  return found;
};

/** True when a division of this strength may start an attack or reinforce (recovery is checked separately). */
export function mayAttack(rules: RuleSet, manpower: number): boolean {
  if (manpower <= 0) return false;
  if (rules.model === 'A') return manpower * 100 > NOMINAL * rules.retreatPct && manpower * 100 >= NOMINAL * rules.minOffensivePct;
  return manpower * 100 >= NOMINAL * rules.minOffensivePct;
}

/** Effective contribution to a side's strength (penalties are a mirror-only study option). */
export function effective(rules: RuleSet, manpower: number): number {
  if (!rules.penalty) return manpower;
  const share = manpower * 100 / NOMINAL;
  let factor = 1000;
  for (const [minimum, value] of rules.penalty) if (share < minimum) factor = value;
  return Math.floor(manpower * factor / 1000);
}

export interface MirrorUnit { m: number; ref: number; out: boolean }
export interface MirrorFront {
  att: MirrorUnit[];
  def: MirrorUnit[];
  progress: number;
  weeks: number;
  /** Division withdrawals decided at the end of a week take effect at the start of the next (as in the engine harness). */
  pendingAtt: boolean[];
  pendingDef: boolean[];
}
export type MirrorOutcome = 'continue' | 'attacker-retreats' | 'defender-retreats' | 'both-retreat';

/** Start a front: references are nominal (A) or the strength at commitment (B, C). */
export function openFront(rules: RuleSet, attackers: number[], defenders: number[]): MirrorFront {
  const unit = (m: number): MirrorUnit => ({ m, ref: rules.model === 'A' ? NOMINAL : m, out: false });
  return { att: attackers.map(unit), def: defenders.map(unit), progress: 0, weeks: 0,
    pendingAtt: attackers.map(() => false), pendingDef: defenders.map(() => false) };
}

const active = (units: MirrorUnit[]) => units.filter(u => !u.out);
const sum = (units: MirrorUnit[], f: (m: number) => number = m => m) => active(units).reduce((n, u) => n + f(u.m), 0);

/**
 * One weekly settlement of a single front. Losses use the strengths before the round; retreat checks use the
 * strengths after it; per-unit floors, no redistribution of remainders.
 */
export function settleFront(rules: RuleSet, front: MirrorFront): { outcome: MirrorOutcome; attackerLoss: number; defenderLoss: number } {
  front.att.forEach((u, i) => { if (front.pendingAtt[i]) u.out = true; });
  front.def.forEach((u, i) => { if (front.pendingDef[i]) u.out = true; });
  const a = sum(front.att, m => effective(rules, m));
  const raw = sum(front.def, m => effective(rules, m));
  if (!a || !raw) return { outcome: !a ? 'attacker-retreats' : 'defender-retreats', attackerLoss: 0, defenderLoss: 0 };
  const d = Math.floor(raw * ENGINE.defence / 100);
  const rates = [Math.min(ENGINE.maxLoss, Math.floor(ENGINE.baseLoss * d / a)), Math.min(ENGINE.maxLoss, Math.floor(ENGINE.baseLoss * a / d))];
  let attackerLoss = 0;
  let defenderLoss = 0;
  for (const u of active(front.att)) { const x = Math.floor(u.m * rates[0] / 10000); u.m -= x; attackerLoss += x; }
  for (const u of active(front.def)) { const x = Math.floor(u.m * rates[1] / 10000); u.m -= x; defenderLoss += x; }
  front.progress = Math.max(-ENGINE.breakthrough, Math.min(ENGINE.breakthrough, front.progress + Math.trunc(ENGINE.pace * (a - d) / (a + d))));
  front.weeks++;
  const sideQualifies = (units: MirrorUnit[], progress: number) => progress >= ENGINE.breakthrough ||
    sum(units) * 100 <= rules.retreatPct * active(units).reduce((n, u) => n + u.ref, 0);
  const qa = sideQualifies(front.att, -front.progress);
  const qd = sideQualifies(front.def, front.progress);
  if (rules.model === 'C') {
    const worn = (u: MirrorUnit) => !u.out && ((rules.individualPct > 0 && u.m * 100 <= u.ref * rules.individualPct) || u.m * 100 < NOMINAL * rules.floorPct);
    front.pendingAtt = front.att.map(worn);
    front.pendingDef = front.def.map(worn);
    const left = (units: MirrorUnit[], pending: boolean[]) => units.some((u, i) => !u.out && !pending[i]);
    const attLeft = !qa && left(front.att, front.pendingAtt);
    const defLeft = !qd && left(front.def, front.pendingDef);
    // A side whose every division withdraws on its own leaves the front at the start of next week.
    if (!qa && !attLeft && !qd) return { outcome: 'continue', attackerLoss, defenderLoss };
    if (!qd && !defLeft && !qa) return { outcome: 'continue', attackerLoss, defenderLoss };
  }
  const outcome: MirrorOutcome = qa && qd ? 'both-retreat' : qa ? 'attacker-retreats' : qd ? 'defender-retreats' : 'continue';
  return { outcome, attackerLoss, defenderLoss };
}
