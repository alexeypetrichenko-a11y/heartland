// J1-D2 S4. Only immutable strings from synthetic sessions and the checked-in
// historical fixture enter these tests. No application slot or IndexedDB access.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as api from '../../economy-engine/src/integration/index.ts';
import { digest } from './d1Storage.ts';
import { advanceGameWeek, startEconomy } from './economyBridge.ts';
import type { LoadedEconomy } from './economyBridge.ts';
import { readEuropeScenario, startEuropeGame } from './europeScenario.ts';
import { createInitialState } from './initialState.ts';
import { emptyDrafts } from './playerDrafts.ts';
import { openRecoveryReview } from './recovery/integration.ts';
import { decodeGameSave, encodeGameSave, restoreGameSave } from './saveFormat.ts';
import type { PlayableSession } from './saveFormat.ts';
import { selectCountry } from './selectCountry.ts';
import { startStrategicLand } from './strategicLand.ts';

const historical = new URL('../../economy-engine/tests/fixtures/save01-pre-econ07.json', import.meta.url);
const historyBytes = () => readFileSync(historical, 'utf8');
const archive = JSON.parse(historyBytes()) as {
  record: string;
  atSave: { week: number; treasury: number; debt: number; gameSha: string; fiscal: unknown };
};
const base = {
  api, startingSave: readFileSync(new URL('../../economy-engine/scenarios/fictional-week1.economy.json', import.meta.url), 'utf8'),
};

function initial() {
  const game = selectCountry(createInitialState(), 'alden');
  return { game, economy: startEconomy(base, game) };
}
function paired() {
  const game = selectCountry(createInitialState(), 'alden');
  for (const d of game.divisions) d.manpower = 25_000;
  return openRecoveryReview(base, { game, economy: startEconomy(base, game) });
}
type Sample = { runtime: LoadedEconomy; record: string; expected?: PlayableSession };
async function encode(runtime: LoadedEconomy, state: Omit<PlayableSession, 'drafts'>): Promise<Sample> {
  const expected = { game: state.game, economy: state.economy, drafts: emptyDrafts() };
  return { runtime, expected, record: await encodeGameSave(runtime, expected) };
}
async function fixtures() {
  const legacy = initial();
  const modern = initial();
  const p = paired();
  const turn = (rate: number) => advanceGameWeek(p.runtime, p.game, p.economy, [],
    [{ type: 'set-tax', countryId: 'alden', tax: 'income', rate }], [], { policy: 'Hold' });
  const a = turn(0.2);
  const b = turn(0.21);
  const root = new URL('../../scenarios/europe-2023/1.0.0-draft.3/', import.meta.url);
  const europe = await readEuropeScenario({ api }, async path =>
    Uint8Array.from(readFileSync(new URL(path, root))));
  const european = { api, europe };
  return {
    V1: await encode(base, advanceGameWeek(base, legacy.game, legacy.economy, [])),
    V2: await encode(base, advanceGameWeek(base, startStrategicLand(modern.game), modern.economy, [])),
    V3: await encode(paired().runtime, a),
    twin: await encode(paired().runtime, b),
    Europe: await encode(european, startEuropeGame(european, 'fra')),
    'SAVE-01': { runtime: base, record: archive.record } as Sample,
  };
}
type Key = keyof Awaited<ReturnType<typeof fixtures>>;
let samples: ReturnType<typeof fixtures> | undefined;
const originals = () => samples ??= fixtures();

async function read(runtime: LoadedEconomy, record: string) {
  const europe = runtime.europe;
  const decoded = await decodeGameSave(record, europe ? async () => europe : undefined, runtime.recovery);
  return restoreGameSave(runtime, decoded);
}

// Refresh the outer digest so failures reach the historical semantic validators.
function rewrite(source: string, change: (data: Record<string, unknown>) => void) {
  const envelope = JSON.parse(source);
  const data = JSON.parse(envelope.payload);
  change(data);
  const payload = JSON.stringify(data);
  return JSON.stringify({ ...envelope, payload, checksum: digest(payload) });
}
function checksums(all: Awaited<ReturnType<typeof fixtures>>) {
  return { fixture: digest(historyBytes()),
    ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, digest(v.record)])) };
}
type Diagnostic = { diagnostic(message: string): void };
async function series(t: Diagnostic, key: Key, scenario: string,
  check: (sample: Sample) => Promise<string>) {
  const all = await originals();
  const before = checksums(all);
  const source = all[key];
  const version = JSON.parse(source.record).version;
  const copy = JSON.parse(JSON.stringify(source.record)) as string;
  let outcome = 'incomplete';
  try {
    outcome = await check({ ...source, record: copy });
  } finally {
    const after = checksums(all);
    assert.deepEqual(after, before);
    t.diagnostic('D2 S4 ' + JSON.stringify({ key, version, scenario, outcome,
      before: digest(source.record), after: digest(all[key].record), originals: before, verified: after }));
  }
}

for (const [key, version] of [['V1', 1], ['V2', 2], ['V3', 3], ['twin', 3], ['Europe', 1], ['SAVE-01', 1]] as const) {
  test('D2 S4 | ' + key + ' original rules and identity', async t => {
    await series(t, key, 'valid', async ({ record, runtime, expected }) => {
      assert.equal(JSON.parse(record).version, version);
      const restored = await read(runtime, record);
      assert.equal(restored.game.week, restored.economy.session.week);
      if (expected) {
        assert.deepEqual(restored.game, expected.game);
        assert.deepEqual(restored.drafts, expected.drafts);
        assert.deepEqual(restored.economy.player, expected.economy.player);
        assert.equal(api.economyFingerprint(restored.economy.session), api.economyFingerprint(expected.economy.session));
        assert.equal(await encodeGameSave(runtime, restored), record);
      } else {
        const old = archive.atSave;
        assert.equal(restored.game.week, old.week);
        assert.equal(digest(JSON.stringify(restored.game)), old.gameSha);
        assert.equal(restored.economy.player.treasury, old.treasury);
        assert.equal(restored.economy.player.debt, old.debt);
        assert.deepEqual(restored.economy.player.fiscal, old.fiscal);
        assert.equal(JSON.parse(historyBytes()).record, record);
      }
      return 'accepted W' + restored.game.week;
    });
  });
}

interface BadCase {
  key: Key;
  name: string;
  reason: RegExp;
  mutate: (s: Sample) => Sample | Promise<Sample>;
}
const cases: BadCase[] = [
  { key: 'Europe', name: 'unsupported scenario', reason: /unsupported scenario/,
    mutate: s => ({ ...s, record: rewrite(s.record, d => { d.scenario = { id: 'foreign' }; }) }) },
  { key: 'Europe', name: 'package unavailable', reason: /restricted Europe 2023/,
    mutate: s => ({ ...s, runtime: { api } }) },
  { key: 'Europe', name: 'foreign package fingerprint', reason: /different Europe 2023 package/,
    mutate: s => ({ ...s, record: rewrite(s.record, d => {
      d.scenario = { ...s.runtime.europe!.identity, worldFingerprint: '0000000000000000' };
    }) }) },
  { key: 'V3', name: 'crossed same-week pair', reason: /fingerprint/,
    mutate: async s => {
      const other = (await originals()).twin;
      const twin = JSON.parse(JSON.parse(other.record).payload);
      assert.equal(twin.game.week, s.expected!.game.week);
      assert.notEqual(twin.economy, JSON.parse(JSON.parse(s.record).payload).economy);
      return { ...s, record: rewrite(s.record, d => { d.economy = twin.economy; }) };
    } },
  { key: 'V3', name: 'national report with wrong treasury', reason: /Inconsistent national report/,
    mutate: s => {
      const session = structuredClone(s.expected!.economy.session);
      session.summary.countries.find(c => c.countryId === 'alden')!.treasury += 1;
      return { ...s, record: rewrite(s.record, d => { d.economy = api.saveEconomySession(session); }) };
    } },
  { key: 'V3', name: 'missing paired runtime', reason: /paired review/,
    mutate: s => ({ ...s, runtime: base }) },
  { key: 'V1', name: 'unknown version', reason: /version is unsupported/,
    mutate: s => ({ ...s, record: JSON.stringify({ ...JSON.parse(s.record), version: 99 }) }) },
  { key: 'V2', name: 'incomplete payload', reason: /incomplete/,
    mutate: s => ({ ...s, record: rewrite(s.record, d => { delete d.economy; }) }) },
  { key: 'V2', name: 'combat rules downgrade', reason: /combat rules/,
    mutate: s => ({ ...s, record: JSON.stringify({ ...JSON.parse(s.record), version: 1 }) }) },
  { key: 'SAVE-01', name: 'invalid checksum', reason: /damaged/,
    mutate: s => ({ ...s, record: JSON.stringify({ ...JSON.parse(s.record), checksum: digest('wrong') }) }) },
  { key: 'SAVE-01', name: 'truncated record', reason: /could not be read/,
    mutate: s => ({ ...s, record: s.record.slice(0, -3) }) },
];

for (const c of cases) {
  test('D2 S4 | reject ' + c.name, async t => {
    await series(t, c.key, c.name, async clean => {
      const current = await read(clean.runtime, clean.record);
      const fingerprint = digest(JSON.stringify(current));
      const bad = await c.mutate(clean);
      let visible = current;
      let reason = '';
      try {
        visible = await read(bad.runtime, bad.record);
      } catch (error) {
        assert.ok(error instanceof Error);
        reason = error.message;
      }
      assert.match(reason, c.reason);
      assert.equal(visible, current);
      assert.equal(digest(JSON.stringify(current)), fingerprint);
      assert.equal(digest(JSON.stringify(await read(clean.runtime, clean.record))), fingerprint);
      return reason;
    });
  });
}
