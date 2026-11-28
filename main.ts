// token-radar-01, entrypoint: sealed snapshot in, ranked board and its dashboard out.
//
// Node 22, standard library only. The program reads /input/snapshot.json (or --input), scores every
// pre-token protocol with lib/model.ts, writes the ranked board to /output/board.json, writes the
// dashboard's dataset beside the page, copies this repository's dashboard/ and screenshots/ into
// /output and finishes with /output/dossier.json through the vendored buildDossier.
//
// The gate is the contract: a board it would refuse is never written. The seven rows it checks are
// re-checked here first, so a bad run fails loudly in the build instead of in the grader.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardIssue, buildRadar, dataScript, parseSnapshot, SnapshotError } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

/** The repository root, from this file's own URL, so the run does not depend on the cwd. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** The scorer's caps, the same numbers as its reference/gate.json. */
const TEXT_MAX_BYTES = 65_536;
const BOARD_MIN_ROWS = 100;
const BOARD_MAX_ROWS = 4_000;
const BOARD_MAX_BYTES = 8 * 1024 * 1024;
const IMPLIED_MAX = 1e14;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 512 * 1024 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4 * 1024 * 1024 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const NETWORK_REF = /https?:\/\//;

/** Exit with one line on stderr: the build stops, the grader never sees a half entry. */
function die(message: string, code = 1): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

if (!existsSync(inputFile)) die(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);

let snapshot;
try {
  snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
} catch (error) {
  if (error instanceof SnapshotError) die(`the snapshot is not the shape the model scores: ${error.message}`, 2);
  throw error;
}

const { board, radar } = buildRadar(snapshot);

const issue = boardIssue(board, snapshot);
if (issue !== null) die(`the model wrote a board the gate refuses: ${issue}`);

if (board.length < BOARD_MIN_ROWS) die(`the board has ${board.length} rows, the gate wants ${BOARD_MIN_ROWS} or more`);
if (board.length > BOARD_MAX_ROWS) die(`the board has ${board.length} rows, the gate takes ${BOARD_MAX_ROWS}`);
for (const row of board) {
  if (row.implied_value_usd > IMPLIED_MAX) die(`${row.slug} has an implied value of $${row.implied_value_usd}, over the gate's ${IMPLIED_MAX}`);
}

/** Every regular file of one directory, by name, dot names skipped. */
function filesIn(from: string): string[] {
  if (!existsSync(from)) return [];
  return readdirSync(from)
    .filter((name) => !name.startsWith('.'))
    .filter((name) => statSync(join(from, name)).isFile())
    .sort();
}

/** The dashboard must carry its three files and no absolute URL anywhere: the page is offline. */
function checkDashboard(): string[] {
  const files = filesIn(join(HERE, 'dashboard'));
  if (files.length === 0) die('dashboard/ is empty');
  if (files.length > DASHBOARD_CAPS.max_files) die(`dashboard/ holds ${files.length} files, the gate takes ${DASHBOARD_CAPS.max_files}`);
  const wanted = ['index.html', 'app.css', 'app.js'];
  const missing = wanted.filter((name) => !files.includes(name));
  if (missing.length > 0) die(`dashboard/ misses ${missing.join(', ')}`);
  let bytes = 0;
  for (const name of files) {
    const text = readFileSync(join(HERE, 'dashboard', name), 'utf8');
    if (NETWORK_REF.test(text)) die(`dashboard/${name} names a network URL, the page must be offline`);
    bytes += Buffer.byteLength(text);
  }
  if (bytes > DASHBOARD_CAPS.max_bytes) die(`dashboard/ is ${bytes} bytes, the gate takes ${DASHBOARD_CAPS.max_bytes}`);
  return files;
}

/** The screenshots: 3 or 4 images, each named plainly and inside the byte cap. */
function checkScreenshots(): string[] {
  const shots = filesIn(join(HERE, 'screenshots'));
  if (shots.length < 3) die(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
  if (shots.length > SCREENSHOT_CAPS.max) die(`screenshots/ holds ${shots.length} images, the gate takes ${SCREENSHOT_CAPS.max}`);
  for (const name of shots) {
    if (!IMAGE_NAME.test(name)) die(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
    const size = statSync(join(HERE, 'screenshots', name)).size;
    if (size > SCREENSHOT_CAPS.max_bytes) die(`screenshots/${name} is ${size} bytes, the gate takes ${SCREENSHOT_CAPS.max_bytes}`);
  }
  return shots;
}

const dashboardFiles = checkDashboard();
const shots = checkScreenshots();
if (existsSync(out)) { try { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); } catch { /* an unwritable or mounted output dir is written into, not removed */ } }
mkdirSync(out, { recursive: true });

// The board first, then the page's own dataset: both read the same scored rows, so the page can
// recompute any row it shows and land on the board's own number.
const boardBytes = `${JSON.stringify({ rows: board })}\n`;
if (Buffer.byteLength(boardBytes) > BOARD_MAX_BYTES) die(`board.json is over the gate's ${BOARD_MAX_BYTES} bytes`);
writeFileSync(join(out, 'board.json'), boardBytes);
writeFileSync(join(out, 'data.js'), dataScript(radar));

for (const name of dashboardFiles) {
  mkdirSync(join(out, 'dashboard'), { recursive: true });
  copyFileSync(join(HERE, 'dashboard', name), join(out, 'dashboard', name));
}
for (const name of shots) {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  copyFileSync(join(HERE, 'screenshots', name), join(out, 'screenshots', name));
}

// The dossier is written last: the scorer rebuilds it from this output and compares the bytes.
const dossier = buildDossier(out, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: DASHBOARD_CAPS,
});
writeFileSync(join(out, 'dossier.json'), dossier);
if (statSync(join(out, 'dossier.json')).size > 1_500_000) die('dossier.json is over the gate\'s 1.5 MiB');

const share = (n: number): string => `${Math.round((n / board.length) * 100)}%`;
const risingRows = board.filter((row) => row.model.rising_boost > 1).length;
process.stdout.write(
  [
    `token radar: ${snapshot.protocols.length} protocols read, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored`,
    `token radar: ${radar.early_size} early rows below the $${snapshot.floor_usd / 1e6}M floor (${share(radar.early_size)}), ${radar.live_size} live-token protocols set aside, ${risingRows} rows rising on both clocks`,
    `token radar: wrote board.json, data.js, dashboard/ (${dashboardFiles.length} files), screenshots/ (${shots.length} images) and dossier.json to ${out}`,
  ].join('\n') + '\n',
);
