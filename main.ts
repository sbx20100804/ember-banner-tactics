// Ember Banner — entry packager.
//
// Copies the playable game (game/) and its screenshots (screenshots/) into
// the output directory named by MAKEFUN_OUTPUT_DIR (falling back to
// /output), then writes dossier.json describing exactly what was copied,
// using the vendored make.fun dossier builder. The copy is byte-for-byte
// and order-stable, so running this twice produces identical output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (const part of ['game', 'screenshots']) {
  const from = join(here, part);
  if (!existsSync(from)) {
    throw new Error(`missing ${part}/ next to main.ts — cannot package the entry`);
  }
  mkdirSync(join(outDir, part), { recursive: true });
  cpSync(from, join(outDir, part), { recursive: true, dereference: false });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Ember Banner packaged into ${outDir} (dossier.json ${dossier.length} bytes)`);
