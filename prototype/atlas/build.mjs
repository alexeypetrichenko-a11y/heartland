/** Build the review in its own directory. Do not copy the default public directory. */
import { build } from 'vite';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, 'dist');
const inventory = JSON.parse(await readFile(join(root, 'data/preview-inventory.json'), 'utf8'));
await build({
  root,
  publicDir: false,
  configFile: false,
  base: './',
  plugins: [react()],
  build: { outDir, emptyOutDir: false },
});
for (const { path, sha256 } of inventory.files) {
  if (!/^(atlas|geography)\/[a-zA-Z0-9._/-]+$/.test(path) || path.includes('..')) throw Error(path);
  const bytes = await readFile(join(root, '../../public', path));
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Atlas checksum ' + path);
  await mkdir(dirname(join(outDir, path)), { recursive: true });
  await writeFile(join(outDir, path), bytes);
}
for (const name of ['NATURAL-EARTH.txt', 'preview-inventory.json'])
  await writeFile(join(outDir, 'geography', name), await readFile(join(root, 'data', name)));
console.log('Verified ' + inventory.files.length + ' Natural Earth assets.');
