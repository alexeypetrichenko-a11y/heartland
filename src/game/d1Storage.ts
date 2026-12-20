// J1-D1 only. A record is the whole branch image, including its recovery journal.
// A future disk adapter must make the replacement durable before reporting success.
import { createHash } from 'node:crypto';

export interface StagedImage {
  read(): string;
  // Replace only the expected head with exactly the bytes that were checked.
  // A missing acknowledgement says nothing about whether the swap occurred.
  publish(expected: string | null, checked: string): 'confirmed' | 'unknown';
  discard(): void;
}

export interface BranchStore {
  read(key: string): string | null;
  stage(key: string, record: string): StagedImage;
}

export type StorageFault = 'full' | 'partial' | 'before-validation' | 'during-publication' |
  'after-confirmation' | 'lost-ack';

const format = 'heartland-j1-d1-witness';
const version = 1;
export const digest = (s: string) => createHash('sha256').update(s).digest('hex');

export function unpack(record: string, key: string): unknown {
  const envelope = JSON.parse(record);
  if (!envelope || envelope.format !== format || envelope.version !== version) {
    throw new Error('D1 unsupported format or version');
  }
  if (envelope.key !== key || typeof envelope.payload !== 'string' ||
      digest(envelope.payload) !== envelope.sha256) throw new Error('D1 identity or checksum mismatch');
  return JSON.parse(envelope.payload);
}

// Nothing under the previous head is removed or overwritten while staging.
// In particular an automatic eviction and its replacement share one commit.
export function publish(store: BranchStore, key: string, previous: string | null,
  image: unknown, validate: (readback: unknown) => void): string {
  const payload = JSON.stringify(image);
  const bytes = JSON.stringify({ format, version, key, payload, sha256: digest(payload) });
  const temp = store.stage(key, bytes);
  try {
    const written = temp.read();
    if (written !== bytes) throw new Error('D1 incomplete or altered staged write');
    validate(unpack(written, key));
    if (temp.publish(previous, written) !== 'confirmed') throw new Error('D1 acknowledgement lost');
    return written;
  } finally {
    temp.discard();
  }
}

// Simulates a store restart from committed strings alone, with no live session,
// pending transaction, closure or shared mutable object crossing the boundary.
export class MemoryBranchStore implements BranchStore {
  #heads = new Map<string, string>();
  #fault?: StorageFault;

  read(key: string) { return this.#heads.get(key) ?? null; }

  restart() {
    const copy = new MemoryBranchStore();
    copy.#heads = new Map<string, string>(JSON.parse(JSON.stringify([...this.#heads])));
    return copy;
  }

  failNext(fault: StorageFault) { this.#fault = fault; }

  stage(key: string, record: string): StagedImage {
    const fault = this.#fault;
    this.#fault = undefined;
    if (fault === 'full') throw new Error('D1 storage full');
    let staged: string | null = fault === 'partial' ? record.slice(0, Math.floor(record.length / 2)) : record;
    let read = false;
    return {
      read: () => {
        if (staged === null) throw new Error('D1 expired staging area');
        if (fault === 'before-validation') throw new Error('D1 interrupted before validation');
        read = true;
        return staged;
      },
      publish: (expected, checked) => {
        if (!read || staged === null || staged !== checked) throw new Error('D1 unverified staged bytes');
        if (this.read(key) !== expected) throw new Error('D1 unexpected branch head');
        const next = new Map(this.#heads);
        next.set(key, staged);
        if (fault === 'during-publication') throw new Error('D1 interrupted during publication');
        // The only visibility boundary. No intermediate six-slot catalogue.
        this.#heads = next;
        staged = null;
        if (fault === 'after-confirmation') throw new Error('D1 interrupted after confirmation');
        return fault === 'lost-ack' ? 'unknown' : 'confirmed';
      },
      discard: () => { staged = null; },
    };
  }
}
