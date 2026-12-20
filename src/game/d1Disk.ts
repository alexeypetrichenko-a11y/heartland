// J1-D1 only. A private scratch database per trial, with no production save path.
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BranchStore, StagedImage } from './d1Storage.ts';

const prefix = 'heartland-d1-';
const filename = 'trial.sqlite';
type Boundary = 'before-validation' | 'during-publication' | 'after-confirmation';

export class D1Disk implements BranchStore {
  readonly #db: DatabaseSync;
  readonly #observe?: (point: Boundary) => void;

  private constructor(dir: string, create: boolean, observe?: (point: Boundary) => void) {
    this.#observe = observe;
    const db = this.#db = new DatabaseSync(join(dir, filename));
    try {
      if (create) db.exec('PRAGMA auto_vacuum = FULL');
      // EXTRA also syncs the directory after removing the rollback journal.
      db.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = EXTRA; PRAGMA cache_size = 2');
      if (create) db.exec(`
        CREATE TABLE heads (name TEXT PRIMARY KEY, bytes TEXT NOT NULL);
        CREATE TABLE staging (token TEXT PRIMARY KEY, bytes TEXT NOT NULL);
      `);
    } catch (error) {
      db.close();
      throw error;
    }
  }

  // Only the creator owns cleanup. Workers receive a disposable name, never a path.
  static temporary() {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    const dispose = () => rmSync(dir, { recursive: true, force: true });
    try {
      new D1Disk(dir, true).close();
      return { name: basename(dir), dispose };
    } catch (error) {
      dispose();
      throw error;
    }
  }

  static open(name: string, observe?: (point: Boundary) => void) {
    if (!/^heartland-d1-[a-zA-Z0-9]{6}$/.test(name)) throw new Error('D1 invalid scratch name');
    const dir = join(tmpdir(), name);
    if (!lstatSync(dir).isDirectory() || !lstatSync(join(dir, filename)).isFile()) {
      throw new Error('D1 invalid scratch store');
    }
    return new D1Disk(dir, false, observe);
  }

  close() { this.#db.close(); }

  // Exercise an actual SQLITE_FULL without exhausting the host volume.
  limitToCurrentSize() {
    const pages = this.#db.prepare('PRAGMA page_count').get()!.page_count;
    this.#db.exec('PRAGMA max_page_count = ' + pages);
  }

  read(key: string) {
    const row = this.#db.prepare('SELECT bytes FROM heads WHERE name = ?').get(key);
    return row ? row.bytes as string : null;
  }

  stage(key: string, record: string): StagedImage {
    const db = this.#db;
    const token = randomUUID();
    // Commit the candidate separately. Readers only ever consult heads.
    db.prepare('INSERT INTO staging VALUES (?, ?)').run(token, record);
    const remove = db.prepare('DELETE FROM staging WHERE token = ?');
    const staged = () => {
      const row = db.prepare('SELECT bytes FROM staging WHERE token = ?').get(token);
      if (!row) throw new Error('D1 expired staging area');
      return row.bytes as string;
    };
    let read = false;
    let done = false;
    return {
      read: () => {
        const bytes = staged();
        this.#observe?.('before-validation');
        read = true;
        return bytes;
      },
      publish: (expected, checked) => {
        if (!read || checked !== record || done) throw new Error('D1 unverified staged bytes');
        db.exec('BEGIN IMMEDIATE');
        try {
          if (staged() !== checked) throw new Error('D1 unverified staged bytes');
          if (this.read(key) !== expected) throw new Error('D1 unexpected branch head');
          db.prepare('INSERT INTO heads VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET bytes = excluded.bytes')
            .run(key, checked);
          remove.run(token);
          this.#observe?.('during-publication');
          db.exec('COMMIT');
          done = true;
        } catch (error) {
          if (db.isTransaction) db.exec('ROLLBACK');
          throw error;
        }
        this.#observe?.('after-confirmation');
        return 'confirmed';
      },
      discard: () => {
        if (!done) remove.run(token);
        done = true;
      },
    };
  }
}
