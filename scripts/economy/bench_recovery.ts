import * as api from '../../economy-engine/src/integration/index.ts';
import { advanceGameWeek, type EconomySnapshot, type LoadedEconomy } from '../../src/game/economyBridge.ts';
import { readEuropeScenario, startEuropeGame } from '../../src/game/europeScenario.ts';
import { emptyDrafts } from '../../src/game/playerDrafts.ts';
import { encodeGameSave, decodeGameSave, restoreGameSave } from '../../src/game/saveFormat.ts';
import { openRecoveryReview, type RecoveryWeekInputs } from '../../src/game/recovery/integration.ts';
import { equipmentCredits } from '../../src/game/recovery/equipment.ts';
import { recoveryState } from '../../src/game/recovery/adapter.ts';
import { LAND_GOODS } from '../../src/game/recovery/rules.ts';
import { collectiveReasons, type CollectiveOrder } from '../../src/game/strategicLand.ts';
import type { GameState } from '../../src/game/models.ts';

type Match = { game: GameState; economy: EconomySnapshot };
type Run = 'normal' | 'shortage';
/** Deterministic stress driver. Rotate eligible formations; admit at most one new attack per target each week. */
function engagements(game: GameState) {
  const orders: CollectiveOrder[] = [];
  const targets = new Set(game.strategicLand!.fronts.map(f => f.target));
  const owner = game.playerCountryId!;
  const forces = game.divisions.filter(d => d.ownerId === owner).sort((a, b) => b.manpower - a.manpower);
  for (const d of forces) {
    const origin = game.regions.find(r => r.id === d.regionId)!;
    for (const dest of origin.adjacentRegionIds) {
      if (targets.has(dest) || !game.divisions.some(e => e.ownerId !== owner && e.regionId === dest && e.manpower)) continue;
      const order: CollectiveOrder = {
        id: 'review-' + d.id, countryId: owner, divisionIds: [d.id], week: game.week,
        action: { kind: 'attack', targetRegionId: dest }
      };
      if (collectiveReasons(game, order).length) continue;
      orders.push(order);
      targets.add(dest);
      break;
    }
  }
  return orders;
}

function advance(runtime: LoadedEconomy, match: Match, mode: Run, shortageCountry: string) {
  const { game, economy } = match;
  const w = game.week;
  const inputs: RecoveryWeekInputs = { policy: mode === 'shortage' && w >= 81 && w <= 88 ? 'Hold' : 'Increased' };
  if (mode === 'shortage' && ((w >= 6 && w <= 48) || (w >= 75 && w <= 125))) {
    inputs.shocks = game.regions.filter(r => r.ownerId === shortageCountry).flatMap(r => LAND_GOODS.map(goodId =>
      ({ type: 'destroy-stock' as const, zoneId: r.id, goodId, fraction: 0.95 })));
  }
  return advanceGameWeek(runtime, game, economy, [], [], mode === 'shortage' ? engagements(game) : [], inputs);
}

function snapshot(match: Match, id: string) {
  const { game, economy } = match, c = recoveryState(game).countries[id];
  const view = api.getCountryEconomy(economy.session, id);
  return {
    activePE: game.divisions.filter(d => d.ownerId === id).reduce((n, d) => n + d.manpower, 0),
    recruited: c.recruited, training: c.pipeline.reduce((a, b) => a + b, 0), depot: c.depot, issued: c.issued,
    credits: equipmentCredits(c), owed: c.owed, fundedShare: c.lastFundedShare, treasury: view.treasury,
    debt: view.debt, realGDP: view.gdpReal
  };
}

export async function benchmarkRecovery(read: (name: string) => Promise<Uint8Array<ArrayBuffer>>, id: string, mode: Run,
  verifyTail = false, onProgress?: (week: number) => Promise<void>) {
  const start = performance.now();
  const europe = await readEuropeScenario({ api }, read);
  const base = { api, europe };
  // Published small-country study assumption: two illustrative Czech formations.
  // France retains the human seat and the Czech economy remains AI-controlled.
  const source = startEuropeGame(base, id === 'cze' ? 'fra' : id);
  if (id === 'cze') {
    source.game = {
      ...source.game, divisions: [...source.game.divisions, ...[1, 2].map(n => ({
        id: 'synthetic-cze-' + n, name: 'Synthetic Czech ' + n, regionId: 'cze-all', ownerId: id,
        manpower: 12_500, order: { kind: 'defend' as const }
      }))]
    };
  }
  const { runtime, ...initial } = openRecoveryReview(base, source);
  let match: Match = initial;
  const initMs = performance.now() - start;
  const save = (m: Match) => encodeGameSave(runtime, { ...m, drafts: emptyDrafts() });
  const restore = async (data: string) => restoreGameSave(runtime, await decodeGameSave(data, async () => europe, runtime.recovery));
  let checkpoint = '', engagementWeeks = 0, concurrentFronts = 0, consecutive = 0, longestEngagementRun = 0;
  let receipts = 0, partialLines = 0, rejectedLines = 0;
  const samples: Record<number, ReturnType<typeof snapshot>> = {};
  const times: number[] = [];
  for (let week = 1; week <= 156; week++) {
    const tick = performance.now();
    match = advance(runtime, match, mode, id);
    times.push(performance.now() - tick);
    const count = match.game.strategicLand!.fronts.length;
    if (count) engagementWeeks++;
    consecutive = count ? consecutive + 1 : 0;
    longestEngagementRun = Math.max(longestEngagementRun, consecutive);
    concurrentFronts = Math.max(concurrentFronts, count);
    for (const r of match.economy.session.summary.replacementReceipts ?? []) {
      receipts++;
      for (const line of r.lines) {
        if (line.rejected > 0) rejectedLines++;
        if (line.delivered < line.funded * (1 - 1e-12)) partialLines++;
      }
    }
    if (verifyTail && week === 52) checkpoint = await save(match);
    if (week % 52 === 0) samples[week] = snapshot(match, id);
    if (onProgress && week % 4 === 0) await onProgress(week);
  }
  const clock = performance.now();
  const final = await save(match);
  const resumed = await restore(final);
  const saveRestoreMs = performance.now() - clock;
  if (await save(resumed) !== final) throw new Error('Final checkpoint failed round trip.');
  if (verifyTail) {
    let replay: Match = await restore(checkpoint);
    while (replay.game.week <= 156) replay = advance(runtime, replay, mode, id);
    if (await save(replay) !== final) throw new Error('Paired week-52 replay diverged.');
  }
  times.sort((a, b) => a - b);
  const metrics = { startMs: initMs, medianMs: (times[77] + times[78]) / 2, p95Ms: times[148], maxMs: times[155], saveRestoreMs };
  const limits = { startMs: 1000, medianMs: 250, p95Ms: 500, maxMs: 1000, saveRestoreMs: 1000 };
  return {
    id, mode, regions: match.game.regions.length, divisions: match.game.divisions.length, metrics, limits,
    passed: Object.keys(limits).every(k => metrics[k as keyof typeof limits] <= limits[k as keyof typeof limits]),
    engagementWeeks, concurrentFronts, longestEngagementRun, receipts, partialLines, rejectedLines, bytes: new TextEncoder().encode(final).length,
    replayFrom: verifyTail ? 52 : null, samples
  };
}
