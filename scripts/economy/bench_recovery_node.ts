import { readFile } from 'node:fs/promises';
import { benchmarkRecovery } from './bench_recovery.ts';

const ids = process.argv.slice(2);
for (const id of ids.length ? ids : ['fra', 'deu', 'gbr', 'ita', 'pol', 'tur', 'cze']) {
  for (const mode of id === 'fra' ? ['normal', 'shortage'] as const : ['shortage'] as const) {
    const read = async (file: string) => new Uint8Array(await readFile(new URL('../../scenarios/europe-2023/1.0.0-draft.3/' + file, import.meta.url)));
    const result = await benchmarkRecovery(read, id, mode, id === 'fra' && mode === 'shortage');
    console.log(JSON.stringify(result));
    if (!result.passed) {
      // Preserve every result on stdout, including cases after the first failure.
      process.exitCode = 1;
      for (const key of Object.keys(result.limits) as Array<keyof typeof result.limits>) {
        const value = result.metrics[key], limit = result.limits[key];
        if (!(value <= limit)) console.error(`${id}/${mode} ${key}: ${value} ms exceeds ${limit} ms`);
      }
    }
  }
}
