import type { GameState } from '../models.ts';
import { isSaveObject, validateSavedGame } from '../saveValidation.ts';
import { recoveryState } from './adapter.ts';
import { bp, check, LAND_GOODS, natural, RECOVERY_RULES as R, sameKeys, sum } from './rules.ts';

/** Match-start basis is trusted fixture input, never a reference supplied by the saved checkpoint. */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(b)) return Array.isArray(a) && b.length === a.length && b.every((v, i) => sameData(a[i], v));
  if (!isSaveObject(a) || !isSaveObject(b)) return false;
  return Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => Object.hasOwn(a, k) && sameData(a[k], b[k]));
}

export function validateFixture(game: GameState, opening: GameState, playable?: readonly string[]) {
  check(opening.week === 1 && opening.playerCountryId === game.playerCountryId, 'unexpected opening fixture');
  const initial = recoveryState(opening), saved = recoveryState(game);
  const { recovery: _, ...land } = game.strategicLand!;
  validateSavedGame({ ...game, strategicLand: land }, opening, playable);
  sameKeys(saved, Object.keys(initial));
  if (initial.economyFingerprint) check(typeof saved.economyFingerprint === 'string' && /^[a-f0-9]{16}$/.test(saved.economyFingerprint), 'invalid paired fingerprint');
  sameKeys(saved.countries, Object.keys(initial.countries));
  for (const [id, c] of Object.entries(saved.countries)) {
    const first = initial.countries[id], b = first.basis;
    sameKeys(c, Object.keys(first));
    check(sameData(c.basis, b) && Object.hasOwn(R.intakeBp, c.policy), 'invalid basis or policy');
    sameKeys(c.priorities, Object.keys(first.priorities));
    check(Object.values(c.priorities).every(v => ['First', 'Normal', 'Hold'].includes(v)), 'invalid refit priority');
    const week = natural(c.lastReceiptWeek);
    check(c.lastRequestId === null || (week > 0 && c.lastRequestId === id + ':' + week), 'invalid settled request identity');
    check(week === game.week - 1 && natural(c.heldWeeks) <= week && natural(c.fundedWeeks) <= Math.min(R.ai.minimumWeeks, week)
      && ((c.policy === 'Hold') === (c.heldWeeks > 0)) && Number.isFinite(c.lastFundedShare)
      && c.lastFundedShare >= 0 && c.lastFundedShare <= 1
      && (week === 0 || (c.lastFundedShare === 1) === (c.fundedWeeks > 0)), 'inconsistent settlement clock');
    check(Array.isArray(c.pipeline) && c.pipeline.length === R.trainingWeeks
      && c.pipeline.every(n => natural(n) <= bp(b.establishment, R.intakeBp.Increased)), 'invalid training pipeline');
    check(natural(c.recruited) <= bp(sum(b.provinces.map(p => p.populationPE)), R.poolBp.Increased), 'pool exhausted');
    check(sum([first.depot, c.recruited]) === sum([c.depot, c.issued, ...c.pipeline]), 'personnel do not balance');
    natural(c.supportBacklog);
    const units = game.divisions.filter(d => d.ownerId === id);
    const openingStrength = sum(opening.divisions.filter(d => d.ownerId === id).map(d => d.manpower));
    const retained = sum(units.map(d => d.manpower + game.strategicLand!.readiness[d.id].prisoners));
    check(retained <= sum([openingStrength, c.issued]), 'unaccounted division personnel');
    for (const column of [c.stock, c.owed, c.roundingSurplus, c.lastDelivered]) sameKeys(column, LAND_GOODS);
    for (const g of LAND_GOODS) {
      const set = BigInt(b.setQty[g]);
      const supplied = BigInt(first.depot + c.recruited) * set + BigInt(natural(c.roundingSurplus[g]));
      const inventory = BigInt(natural(c.stock[g])) + BigInt(natural(c.owed[g])) + BigInt(c.issued) * set;
      check(supplied === inventory && BigInt(c.roundingSurplus[g]) <= BigInt(week) * set
        && BigInt(natural(c.lastDelivered[g])) <= BigInt(c.stock[g]) + BigInt(c.issued) * set - BigInt(first.stock[g]),
      'equipment does not balance for ' + g);
    }
    if (week === 0) check(sameData(c, first), 'invalid opening ledger');
  }
}

/** Standalone game-side fixture checkpoint. Integrated matches use the paired save envelope. */
export function saveRecoveryFixture(game: GameState, opening: GameState): string {
  validateFixture(game, opening);
  return JSON.stringify(game);
}

export function restoreRecoveryFixture(json: string, opening: GameState): GameState {
  const game: GameState = JSON.parse(json);
  validateFixture(game, opening);
  return game;
}
