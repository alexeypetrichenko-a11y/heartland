// J1-B speaks only in synthetic targets, day numbers (D1, D2, ...) and integer units.
export type Action =
  | { kind: 'move'; destination: string }
  | { kind: 'tax'; basisPoints: number };

export type Schedule =
  | { mode: 'next' }
  | { mode: 'date'; day: number }
  | { mode: 'when'; indicator: 'treasury'; comparison: '>=' | '<='; value: number; unit: 'M' };

export interface Target {
  id: string;
  version: number;
}

export type Command =
  | { kind: 'create'; targets: Target[]; grouping: 'independent' | 'together';
      action: Action; schedule: Schedule }
  | { kind: 'edit'; id: string; revision: number; action?: Action; schedule?: Schedule }
  | { kind: 'cancel'; id: string; revision: number };

export interface Request {
  requestId: string;
  // Last closed input boundary seen by the sender. A late 'next' must never roll forward.
  after: number;
  command: Command;
}

export function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function only(value: Record<string, unknown>, ...keys: string[]) {
  return Object.keys(value).every(key => keys.includes(key));
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function action(value: unknown): value is Action {
  if (!record(value)) return false;
  if (value.kind === 'move') return only(value, 'kind', 'destination') && identifier(value.destination);
  return value.kind === 'tax' && only(value, 'kind', 'basisPoints') &&
    integer(value.basisPoints) && value.basisPoints >= 0 && value.basisPoints <= 10000;
}

// Validate the actual data at the seat boundary, including extra keys on a typed object.
function schedule(value: unknown): value is Schedule {
  if (!record(value)) return false;
  switch (value.mode) {
    case 'next': return only(value, 'mode');
    case 'date': return only(value, 'mode', 'day') && integer(value.day) &&
      value.day > 0 && value.day <= Number.MAX_SAFE_INTEGER - 6;
    case 'when': return only(value, 'mode', 'indicator', 'comparison', 'value', 'unit') &&
      value.indicator === 'treasury' && value.unit === 'M' && integer(value.value) &&
      (value.comparison === '>=' || value.comparison === '<=');
    default: return false;
  }
}

function targets(value: unknown): value is Target[] {
  if (!Array.isArray(value) || !value.length || Object.keys(value).length !== value.length) return false;
  const seen = new Set<string>();
  for (const item of value) {
    if (!record(item) || !only(item, 'id', 'version') || !identifier(item.id) ||
        seen.has(item.id) || !integer(item.version) || item.version < 1) return false;
    seen.add(item.id);
  }
  return true;
}

export function validRequest(input: unknown): input is Request {
  if (!record(input) || !only(input, 'requestId', 'after', 'command') ||
      !identifier(input.requestId) || !integer(input.after) || input.after < 0) return false;
  const cmd = input.command;
  if (!record(cmd)) return false;
  if (cmd.kind === 'create') {
    return only(cmd, 'kind', 'targets', 'grouping', 'action', 'schedule') &&
      targets(cmd.targets) && (cmd.grouping === 'independent' || cmd.grouping === 'together') &&
      action(cmd.action) && schedule(cmd.schedule);
  }
  if (!identifier(cmd.id) || !integer(cmd.revision) || cmd.revision < 1) return false;
  if (cmd.kind === 'cancel') return only(cmd, 'kind', 'id', 'revision');
  return cmd.kind === 'edit' && only(cmd, 'kind', 'id', 'revision', 'action', 'schedule') &&
    ('action' in cmd || 'schedule' in cmd) && (!('action' in cmd) || action(cmd.action)) &&
    (!('schedule' in cmd) || schedule(cmd.schedule));
}

// A condition is sampled only on admission or after confirmation, never during a tick.
export function deadline(kind: Action['kind'], plan: Schedule, after: number,
                         weekPhase: number, treasury: number | undefined): number | null {
  if (plan.mode === 'when') {
    if (treasury === undefined ||
        !(plan.comparison === '>=' ? treasury >= plan.value : treasury <= plan.value)) return null;
  }
  const first = plan.mode === 'date' ? plan.day : after + 1;
  if (kind === 'move') return first;
  return first + (7 - (first % 7 + weekPhase) % 7) % 7;
}
