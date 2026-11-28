// DealHawk — entry program for black-friday-deal-finder-01.
//
// The site itself is plain static files under app/ (index.html, styles.css,
// app.js and the deal data in data.js). Nothing is built: this program only
// gathers the entry for the grader. It copies app/ and screenshots/ next to
// this file into the output directory and writes dossier.json there, using
// the vendored make.fun library to describe the site for the judge.
//
// The output directory comes from MAKEFUN_OUTPUT_DIR when set; the grader
// uses /output. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22 (standard library only) runs this TypeScript file as written.
// vendor/makefun-frontend.ts must stay exactly as the kit shipped it: the
// scorer rebuilds the dossier with its own copy and compares the bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

// Directory holding this file, so the program works from any cwd.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// Where the finished entry goes.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Limits the scorer enforces on the entry (see the competition rules):
// at most 4 screenshots of at most 256 KiB each, app/ at most 993 files
// and directories and 16 MiB, and the dossier text at most 160 KiB.
const dossierOptions = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

function copyTreeIfPresent(sourceName, targetName) {
  const source = join(repoRoot, sourceName);
  if (!existsSync(source)) return;
  cpSync(source, join(outputDir, targetName), { recursive: true });
}

function handIn() {
  mkdirSync(outputDir, { recursive: true });
  copyTreeIfPresent('app', 'app');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  copyTreeIfPresent('screenshots', 'screenshots');
  const dossier = buildDossier(outputDir, dossierOptions);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

handIn();
