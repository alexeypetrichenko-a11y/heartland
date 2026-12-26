import { identifier, validRequest } from '../../src/game/orderSchedule.ts';
import type { Schedule, Target } from '../../src/game/orderSchedule.ts';
import { ministries, taxes } from './ledger.ts';
import type { Allocation, Commitment, Transfer } from './ledger.ts';
import type { Instruction, Rate, Result } from './fiscal.ts';

export type Action =
  | Omit<Rate, 'id' | 'party'>
  | Omit<Allocation, 'id' | 'party'>
  | Omit<Commitment, 'id' | 'party'>
  | { kind: 'pay'; commitment: string }
  | Omit<Transfer, 'id' | 'from' | 'to'>;

interface Plan {
  action: Action;
  targets: Target[]; // for a transfer, ordered [sender, recipient]
  schedule: Schedule;
  grouping: 'together' | 'independent';
}

export type Command =
  | ({ kind: 'create' } & Plan)
  | { kind: 'edit'; id: string; revision: number; action?: Action; schedule?: Schedule }
  | { kind: 'cancel'; id: string; revision: number }
  | { kind: 'mandate'; target: Target; seat: string };

export interface Request { requestId: string; after: number; command: Command }

export type Denial = 'invalid-request' | 'request-reused' | 'closed' | 'frozen' | 'indicator-unavailable' |
  'date-closed' | 'stale-session' | 'unavailable' | 'conflict' | 'terminal';

export type Reply =
  | { ok: false; reason: Denial; denied?: string[] }
  | { ok: true; id: string; revision: number; due: number | null; cancelled: boolean; pending?: true; denied?: string[] };

export interface Outcome {
  key: string;
  targets: string[];
  revision: number;
  day: number;
  due: number;
  result: Result | 'mandate-lost';
}

export interface Order extends Plan {
  denied?: string[]; // inadmissible at the logical boundary, even if a future version later matches
  id: string;
  author: string;
  after: number;
  revision: number;
  due: number | null;
  state: 'open' | 'cancelled' | 'complete';
  outcomes: Outcome[];
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

function only(row: Record<string, unknown>, ...keys: string[]) {
  return Object.keys(row).every(key => keys.includes(key));
}

function integer(value: unknown, min = 1): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
}

function target(value: unknown): value is Target {
  return record(value) && only(value, 'id', 'version') && identifier(value.id) && integer(value.version);
}

function action(row: unknown): row is Action {
  if (!record(row)) return false;
  if (row.kind === 'rate') return only(row, 'kind', 'tax', 'basisPoints') &&
    taxes.some(t => t === row.tax) && integer(row.basisPoints, 0) && row.basisPoints <= 10000;
  if (row.kind === 'pay') return only(row, 'kind', 'commitment') && identifier(row.commitment);
  if (!identifier(row.currency) || !integer(row.amount)) return false;
  const keys = ['kind', 'amount', 'currency'];
  if (row.kind === 'transfer') return only(row, ...keys);
  if (!ministries.some(m => m === row.ministry)) return false;
  if (row.kind === 'authorize') return only(row, ...keys, 'ministry');
  return row.kind === 'commit' && only(row, ...keys, 'ministry', 'payee', 'due') &&
    identifier(row.payee) && integer(row.due);
}

// A dated or conditional schedule is allowed for rates only. Ask J1-B to
// validate that part of the command using its own fiscal edit envelope.
function fiscalSchedule(schedule: unknown): schedule is Schedule {
  return validRequest({
    requestId: 'schedule', after: 0, command: { kind: 'edit', id: 'rate', revision: 1, schedule },
  });
}

export function valid(input: unknown): input is Request {
  if (!record(input) || !only(input, 'requestId', 'after', 'command') ||
      !identifier(input.requestId) || !integer(input.after, 0)) return false;
  const cmd = input.command;
  if (!record(cmd)) return false;
  if (cmd.kind === 'mandate') {
    return only(cmd, 'kind', 'target', 'seat') && target(cmd.target) && identifier(cmd.seat);
  }
  if (cmd.kind === 'create') {
    const { targets, grouping, schedule } = cmd;
    if (!only(cmd, 'kind', 'action', 'targets', 'grouping', 'schedule') || !action(cmd.action) ||
        !Array.isArray(targets) || !targets.length || Object.keys(targets).length !== targets.length ||
        !Array.from(targets).every(target) || new Set(targets.map(t => t.id)).size !== targets.length ||
        !fiscalSchedule(schedule) || (cmd.action.kind !== 'rate' && schedule.mode !== 'next')) return false;
    return cmd.action.kind === 'transfer' ? grouping === 'together' && targets.length === 2
      : grouping === 'independent' && (cmd.action.kind !== 'pay' || targets.length === 1);
  }
  if (!identifier(cmd.id) || !integer(cmd.revision)) return false;
  if (cmd.kind === 'cancel') return only(cmd, 'kind', 'id', 'revision');
  return cmd.kind === 'edit' && only(cmd, 'kind', 'id', 'revision', 'action', 'schedule') &&
    ('action' in cmd || 'schedule' in cmd) && (!('action' in cmd) || action(cmd.action)) &&
    (!('schedule' in cmd) || fiscalSchedule(cmd.schedule));
}

export function instruction(order: Order, ids: string[], id: string): Instruction {
  const action = order.action;
  return action.kind === 'transfer' ? { ...action, id, from: ids[0], to: ids[1] }
    : { ...action, id, party: ids[0] };
}

// Validated protocol records contain primitives, plain objects and ordered arrays only.
export function fingerprint(value: unknown) {
  return JSON.stringify(value, (_, v) => record(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
