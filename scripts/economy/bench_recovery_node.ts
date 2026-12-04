import { readFile } from 'node:fs/promises';
import { benchmarkRecovery } from './bench_recovery.ts';

const ids = process.argv.slice(2);
for (const id of ids.length ? ids : ['fra', 'deu', 'gbr', 'ita', 'pol', 'tur', 'cze']) {
  for (const mode of id === 'fra' ? ['normal', 'shortage'] as const : ['shortage'] as const) {
    const read = async (file: string) => new Uint8Array(await readFile(new URL('../../scenarios/europe-2023/1.0.0-draft.3/' + file, import.meta.url)));
    console.log(JSON.stringify(await benchmarkRecovery(read, id, mode, id === 'fra' && mode === 'shortage')));
  }
}
