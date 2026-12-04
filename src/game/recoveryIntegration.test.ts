import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as api from '../../economy-engine/src/integration/index.ts';
import { cloneEconomy } from '../../economy-engine/src/index.ts';
import { createInitialState } from './initialState.ts';
import { selectCountry } from './selectCountry.ts';
import { advanceGameWeek, startEconomy } from './economyBridge.ts';
import { emptyDrafts } from './playerDrafts.ts';
import { decodeGameSave, encodeGameSave, restoreGameSave } from './saveFormat.ts';
import { openRecoveryReview } from './recovery/integration.ts';
import { recoveryState } from './recovery/adapter.ts';
import { LAND_GOODS, MICRO, QUANTITY, scale } from './recovery/rules.ts';

const startingSave = readFileSync(new URL('../../economy-engine/scenarios/fictional-week1.economy.json', import.meta.url), 'utf8');
function open(engine = api, extraDivisions = 0, treasuryFraction?: number) {
  const base = { api: engine, startingSave };
  const game = selectCountry(createInitialState(), 'alden');
  game.divisions.forEach(d => { d.manpower = 25_000; });
  for (let i = 0; i < extraDivisions; i++) game.divisions.push({ ...game.divisions[0], id: 'fixture-' + i, manpower: 10_000 });
  const economy = startEconomy(base, game);
  if (treasuryFraction === undefined) return openRecoveryReview(base, { game, economy });
  const state = cloneEconomy(economy.session.state);
  const i = state.countries.findIndex(c => c.id === 'alden');
  const target = treasuryFraction * state.country.spendingBase[i];
  state.country.cbIssued[i] -= state.country.treasury[i] - target;
  state.country.treasury[i] = target;
  return openRecoveryReview(base, { game, economy: { ...economy, session: { ...economy.session, state } } });
}
type Match = Pick<ReturnType<typeof open>, 'game' | 'economy'>;
type Runtime = ReturnType<typeof open>['runtime'];
const checkpoint = (rt: Runtime, m: Match) => encodeGameSave(rt, { ...m, drafts: emptyDrafts() });
const reload = async (rt: Runtime, save: string) => restoreGameSave(rt, await decodeGameSave(save, undefined, rt.recovery));

test('production bridge refuses an entire game/economy week for every invalid post-settlement receipt', async () => {
  const corruptions: ((s: api.EconomyWeekSummary) => void)[] = [
    s => { delete s.replacementReceipts; }, s => { s.replacementReceipts!.push(s.replacementReceipts![0]); },
    s => { s.replacementReceipts![0].week--; }, s => { s.replacementReceipts![0].lines.pop(); },
    s => { s.replacementReceipts![0].lines[0].delivered++; }, s => { s.replacementReceipts![0].fundedShare /= 2; },
    s => { s.replacementReceipts![0].requestId += '-wrong'; }
  ];
  for (const corrupt of corruptions) {
    const engine = {
      ...api, advanceWeekTogether: (input => {
        const next = api.advanceWeekTogether(input);
        corrupt(next.session.summary); // Corrupt an actual, newly settled engine response.
        return next;
      }) as typeof api.advanceWeekTogether
    };
    const { runtime, ...m } = open(engine);
    const saved = await checkpoint(runtime, m);
    assert.throws(() => advanceGameWeek(runtime, m.game, m.economy, [], [], [], { policy: 'Increased' }));
    assert.equal(await checkpoint(runtime, m), saved);
    assert.throws(() => advanceGameWeek({ api }, m.game, m.economy, [], []), /paired review/);
    await assert.rejects(decodeGameSave(saved), /paired review/);
  }
});

test('partial and zero funding use actual receipts, restore the funded cohort, and correct next-week labour', async () => {
  for (const fraction of [0.05, 0]) {
    const { runtime, ...opening } = open(api, 0, fraction);
    const next = advanceGameWeek(runtime, opening.game, opening.economy, [],
      [{ type: 'set-borrowing', countryId: 'alden', enabled: false }], [], { policy: 'Increased' });
    const c = recoveryState(next.game).countries.alden;
    const receipt = next.economy.session.summary.replacementReceipts!.find(r => r.countryId === 'alden')!;
    if (fraction) assert.ok(receipt.fundedShare > 0 && receipt.fundedShare < 1);
    else assert.equal(receipt.fundedShare, 0);
    assert.equal(c.pipeline.at(-1), scale(receipt.fundedShare, 125));
    assert.equal(c.recruited, c.pipeline.at(-1)!);
    const saved = await checkpoint(runtime, next);
    const round = await reload(runtime, saved);
    const after = advanceGameWeek(runtime, round.game, round.economy, [], [], [], { policy: 'Hold' });
    const mobilized = after.economy.session.state.zone.mobilized.slice(0, 2).reduce((a, b) => a + b, 0);
    assert.equal(Math.round(mobilized * MICRO), c.recruited);
    assert.equal(await checkpoint(runtime, after), await checkpoint(runtime, advanceGameWeek(runtime, next.game, next.economy, [], [], [], { policy: 'Hold' })));
  }
});

test('real shortages, rejection, AI Hold, training and combat survive paired checkpoints', async () => {
  const { runtime, ...initial } = open();
  initial.game = structuredClone(initial.game);
  initial.game.divisions.find(d => d.ownerId === 'belora')!.manpower = 18_000;
  let m: Match = initial;
  const observed = new Set<string>();
  for (let w = 1; w <= 64; w++) {
    const shocks = w <= 38 ? m.game.regions.flatMap(r => LAND_GOODS.map(goodId => ({
      type: 'destroy-stock' as const, zoneId: r.id, goodId, fraction: 0.97
    }))) : [];
    const orders = w === 1 ? [{
      id: 'attack', countryId: 'alden', week: w, divisionIds: ['alden-first'],
      action: { kind: 'attack' as const, targetRegionId: 'amber-plain' }
    }] : [];
    const before = m;
    m = advanceGameWeek(runtime, m.game, m.economy, [], [], orders, { policy: 'Increased', shocks });
    const receipts = m.economy.session.summary.replacementReceipts ?? [];
    for (const [id, c] of Object.entries(recoveryState(m.game).countries)) {
      const previous = recoveryState(before.game).countries[id];
      const receipt = receipts.find(r => r.countryId === id);
      for (const g of LAND_GOODS) {
        const got = scale(receipt?.lines.find(l => l.goodId === g)?.delivered ?? 0, QUANTITY);
        assert.equal(c.stock[g] + (c.issued - previous.issued) * c.basis.setQty[g] - previous.stock[g], got);
      }
    }
    const p = recoveryState(m.game).countries.alden;
    const cases = [
      ['combat', !!m.game.strategicLand!.fronts.length], ['training', p.pipeline.some(n => n > 0)],
      ['shortage', receipts.some(r => r.lines.some(l => l.delivered < l.funded * 0.99))],
      ['rejection', receipts.some(r => r.lines.some(l => l.rejected > 0))],
      ['AI Hold', Object.entries(recoveryState(m.game).countries).some(([id, c]) => id !== 'alden' && c.policy === 'Hold')],
      ['refit after combat', p.issued > 0 && w > 1],
    ] as const;
    for (const [label, seen] of cases) if (seen && !observed.has(label)) {
      const encoded = await checkpoint(runtime, m);
      m = await reload(runtime, encoded);
      assert.equal(await checkpoint(runtime, m), encoded);
      observed.add(label);
    }
  }
  assert.deepEqual([...observed].sort(), ['combat', 'training', 'shortage', 'rejection', 'AI Hold', 'refit after combat'].sort());
});

test('finite recruitment pool remains exhausted after a policy change in an integrated stress fixture', () => {
  const { runtime, ...start } = open(api, 799);
  let m: Match = start;
  for (let week = 1; week <= 13; week++) m = advanceGameWeek(runtime, m.game, m.economy, [], [], [], { policy: week === 12 ? 'Hold' : 'Peacetime' });
  const c = recoveryState(m.game).countries.alden;
  assert.equal(c.recruited, Math.floor(c.basis.provinces.reduce((n, p) => n + p.populationPE, 0) / 100));
  assert.equal(c.pipeline.at(-1), 0);
});

test('rejects crossed same-week economic histories, old quantity scales, and a partial game checkpoint', async () => {
  const { runtime, ...start } = open();
  const turn = (income: number) => advanceGameWeek(runtime, start.game, start.economy, [],
    [{ type: 'set-tax', countryId: 'alden', tax: 'income', rate: income }], [], { policy: 'Hold' });
  const a = turn(0.2), b = turn(0.21);
  assert.throws(() => advanceGameWeek(runtime, a.game, b.economy, []), /fingerprint/);
  await assert.rejects(checkpoint(runtime, { game: a.game, economy: b.economy }), /fingerprint/);
  const ordered = advanceGameWeek(runtime, start.game, start.economy, [], [], [], { policy: 'Increased' });
  const independent = open().runtime;
  const encoded = await checkpoint(runtime, ordered);
  assert.equal(await checkpoint(independent, await reload(independent, encoded)), encoded);
  const changedReport = structuredClone(ordered.economy);
  changedReport.session.summary.replacementReceipts![0].lines[0].paid += 1;
  await assert.rejects(checkpoint(runtime, { game: ordered.game, economy: changedReport }), /receipt report/);
  const previousBudget = recoveryState(start.game).countries.alden.basis.annualBudgetMicro;
  recoveryState(start.game).countries.alden.basis.annualBudgetMicro++;
  await assert.rejects(checkpoint(runtime, start), /invalid basis/);
  recoveryState(start.game).countries.alden.basis.annualBudgetMicro = previousBudget;
  const old = structuredClone(a.game);
  Reflect.deleteProperty(recoveryState(old), 'quantityScale');
  await assert.rejects(checkpoint(runtime, { ...a, game: old }), /unsupported experimental equipment quantity scale/);
  await assert.rejects(checkpoint(runtime, { game: a.game, economy: start.economy }));
});

test('draft.3 opening counts each national zone once, including Corsica but excluding display-only territory; Corsica receives zero refits', async () => {
  const { readEuropeScenario, startEuropeGame } = await import('./europeScenario.ts');
  const europe = await readEuropeScenario({ api }, async name =>
    readFileSync(new URL('../../scenarios/europe-2023/1.0.0-draft.3/' + name, import.meta.url)));
  const base = { api, europe };
  const source = startEuropeGame(base, 'fra');
  source.game = structuredClone(source.game);
  const french = source.game.divisions.filter(d => d.ownerId === 'fra');
  french[0].manpower = 20_000; french[0].regionId = 'fra-cor';
  french[1].manpower = 20_000; french[1].regionId = 'fra-se';
  const { runtime, ...start } = openRecoveryReview(base, source);
  const seen = new Set<string>();
  for (const [id, c] of Object.entries(recoveryState(start.game).countries)) {
    const regions = start.economy.session.summary.regions.filter(r => r.legalOwnerId === id);
    assert.deepEqual(c.basis.provinces.map(p => p.zoneId), regions.map(r => r.regionId).sort());
    for (const p of c.basis.provinces) {
      assert.ok(!seen.has(p.zoneId));
      seen.add(p.zoneId);
      assert.equal(p.populationPE, Math.round(api.getRegionEconomy(start.economy.session, p.zoneId).population * MICRO));
    }
  }
  assert.equal(seen.size, 46);
  assert.equal(recoveryState(start.game).countries.fra.basis.provinces.length, 9);
  assert.ok(seen.has('fra-cor'));
  assert.equal(seen.has('fra-om'), false);
  const next = advanceGameWeek(runtime, start.game, start.economy, [], [], [], { policy: 'Hold' });
  assert.equal(next.game.divisions.find(d => d.id === french[0].id)!.manpower, 20_000);
  assert.equal(next.game.divisions.find(d => d.id === french[1].id)!.manpower, 22_500);
});
