import assert from 'node:assert/strict';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { start } from './fiscal.ts';
import { orderName, posting } from './oracle.ts';
import type { Script } from './scenarios.ts';
import { synthetic } from './territory.ts';

const nanos = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];
export const perimeter = ['P', 'A', 'B', 'Q'];

export function execute(s: Script, speed: Speed) {
  const initial = start(synthetic(), s.opening, s.policy, s.mode);
  let clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  let a = new EconomicAuthority(clock, session(initial, 'bis-' + s.seed, 'trial', ['ai']));
  let now = 0n;
  const late = speed === 2 || speed === 4 || (speed === 5 && s.seed % 2 === 0);
  let player = a.connect('player');
  const bound = (day: number) => {
    now += BigInt(day - clock.status.due) * nanos[speed];
    clock.advanceTo(now);
    assert.equal(clock.status.due, day);
  };
  function restart(copy: boolean) {
    assert.ok(clock.pause(now, 'direct'));
    assert.equal(a.step([]), false);
    const restore = clock.checkpoint();
    clock = restore(0n);
    now = 0n;
    a = copy ? new EconomicAuthority(clock, JSON.parse(JSON.stringify(a.snapshot()))) : a.checkpoint().resume(clock);
    player = a.connect('player');
    assert.ok(clock.resume(now));
  }
  function drain() {
    while (clock.status.backlog) {
      const row = s.days[clock.status.confirmed];
      assert.ok(a.step(row.production, row.changes));
      const d = clock.status.confirmed;
      // A new branch starts with a cold reader. D28 alone extends the D21 read.
      if (speed === 1 && d % 7 === 0) assert.equal(a.statement(perimeter).scanned, d === 28 ? 1 : d / 7);
      if (d === 7 || d === 14) restart(d === 7 && speed === 3);
    }
  }
  function mandate(version: number, seat: string) {
    const reply = player.submit({ requestId: 'give/' + version, after: clock.status.due,
      command: { kind: 'mandate', target: { id: 'A', version }, seat } });
    assert.ok(reply.ok && reply.revision === version + 1);
  }
  function send(day: number) {
    for (const op of s.intents.filter(o => o.after === day)) {
      if (op.author === 'ai') mandate(1, 'ai');
      const seat = op.author ? a.connect(op.author) : player;
      const targets = op.targets.map(id => ({
        id, version: id !== 'A' ? 1 : op.author ? 2 : day === 0 ? 1 : day >= 14 ? 5 : 3,
      }));
      const action = op.action.kind === 'pay'
        ? { ...op.action, commitment: posting(s.seed, op.action.commitment, ['B']) } : op.action;
      const schedule = op.dated ? { mode: 'date', day: op.dated }
        : op.when ? { mode: 'when', indicator: 'treasury', comparison: op.when,
          unit: 'M', value: op.when === '>=' ? 50 : 49 } : { mode: 'next' };
      const packet = { requestId: op.id, after: day, command: { kind: 'create', targets, action, schedule,
        grouping: action.kind === 'transfer' ? 'together' : 'independent' } };
      const reply = seat.submit(packet);
      assert.ok(reply.ok, op.id + ' acceptance: ' + JSON.stringify(reply));
      assert.equal(reply.id, orderName(s.seed, op.id, op.author));
      if (op.when || op.id === 'first') {
        assert.deepEqual(seat.submit(packet), reply);
        assert.deepEqual(seat.submit({ ...packet, after: day + 1 }), { ok: false, reason: 'request-reused' });
      }
      if (op.cancel) {
        const ack = seat.submit({ requestId: 'undo', after: day,
          command: { kind: 'cancel', revision: 1, id: reply.id } });
        assert.ok(ack.ok && ack.cancelled);
      }
    }
  }
  send(0);
  if (!s.intents.some(i => i.author)) mandate(1, 'ai');
  bound(s.takeBack); drain();
  mandate(2, 'player');
  bound(6); drain(); send(6);
  bound(s.after);
  restart(speed === 5);
  if (!late) drain();
  send(s.after);
  drain();
  bound(14); drain(); send(14);
  bound(20); drain();
  bound(21); restart(false); drain(); send(21);
  bound(28); drain();
  const statement = a.statement(perimeter);
  assert.equal(clock.status.confirmed, 28);
  assert.equal(clock.status.backlog, 0);
  return { initial, state: a.snapshot(), report: statement.report, late };
}
