// main.ts — Walta Street Cup (best-soccer-game-20261207-1600), Account 1.
// Node 22, standard library only. It hands the game in: copies this
// repository's game/ and screenshots/ into the output directory and writes
// /output/dossier.json with the kit's vendored buildDossier.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output; inside the
// grader it is unset and /output is used. The program runs twice and both
// runs must write the same bytes: every file below is copied byte for byte
// and buildDossier hashes content only, so the output is deterministic.
// Files are written directly (open + write + chmod 0644), never through a
// temporary file renamed into place.

import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps for this bounty (RULES.txt, "The gate"): the text
// cap shapes the dossier's bytes; the rest refuse an entry the scorer
// would refuse, so main.ts refuses it first with a readable reason.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true });
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name);
    const dst = join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dst);
    } else if (entry.isFile()) {
      writeFileSync(dst, readFileSync(src));
      chmodSync(dst, 0o644);
    } else {
      throw new Error(`main.ts: ${src} is not a plain file or directory (game/ holds plain files only)`);
    }
  }
}

function writeFileDirect(path: string, data: Uint8Array): void {
  writeFileSync(path, data);
  chmodSync(path, 0o644);
}

// Quick pre-checks with plain words, so a local run fails readably before
// buildDossier stops at its first refusal.
function precheck(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds 3 or 4 PNG or JPEG screenshots)');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.') && lstatSync(join(shotsDir, n)).isFile()).sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (needs 3 or 4)`);
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    }
  }
  return problems;
}

const problems = precheck();
if (problems.length > 0) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  copyTree(join(here, 'game'), join(out, 'game'));
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
  try {
    writeFileDirect(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
