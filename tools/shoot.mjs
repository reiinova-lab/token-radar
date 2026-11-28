// Offline renderer for the dashboard: the shipped page is loaded from a file URL with its data
// injected, so the screenshots are the real page and not a mock. Standard library only, run with
// Node 22 (a global WebSocket exists since 20) against a browser already listening on --cdp.
//
//   node tools/shoot.mjs --cdp 127.0.0.1:9222 --out out --data out/data.js

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && at + 1 < process.argv.length ? process.argv[at + 1] : fallback;
}

const cdp = arg('cdp', '127.0.0.1:9222');
const outDir = arg('out', 'out');
const dataFile = arg('data', join(outDir, 'data.js'));
const dashboard = arg('dashboard', 'dashboard');
const shots = JSON.parse(arg('shots', '[]'));

if (!existsSync(dataFile)) {
  process.stderr.write(`shoot: no data at ${dataFile}, run main.ts first\n`);
  process.exit(2);
}
if (shots.length === 0) {
  process.stderr.write('shoot: pass --shots \'[{"name":"board.png","query":""}]\'\n');
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });
const html = readFileSync(resolve(dashboard, 'index.html'), 'utf8');
const js = readFileSync(resolve(dashboard, 'app.js'), 'utf8');
const css = readFileSync(resolve(dashboard, 'app.css'), 'utf8');
const data = readFileSync(dataFile, 'utf8');
// Inline with a replacer function: a string replacement would read $& and $' in the sources as
// patterns and splice the page into itself.
const page = html
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replace('<script src="../data.js"></script>', () => `<script>${data}</script>`)
  .replace('<script src="app.js"></script>', () => `<script>${js}</script>`);
const pageFile = resolve('/tmp/mf/p.html');
writeFileSync(pageFile, page);

const res = await fetch(`http://${cdp}/json/version`);
const { webSocketDebuggerUrl } = await res.json();
const ws = new WebSocket(webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id !== undefined && pending.has(msg.id)) {
    const { resolve: done, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error === undefined ? done(msg.result) : reject(new Error(msg.error.message));
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((done, reject) => {
    const n = ++id;
    pending.set(n, { resolve: done, reject });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
await new Promise((done) => ws.addEventListener('open', done, { once: true }));

process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url: `file://${pageFile}` }, sessionId);
// Fonts never settle over a file URL on this profile: poll the board instead, bounded.
let pw_ready = false;
for (let i = 0; i < 40 && !pw_ready; i++) {
  await new Promise((done) => setTimeout(done, 250));
  const busy = await send('Runtime.evaluate', { expression: "document.querySelector('#board').getAttribute('aria-busy')", returnByValue: true }, sessionId);
  pw_ready = busy.result?.value === 'false';
}
if (!pw_ready) throw new Error('the dashboard did not render within 10s');

for (const shot of shots) {
  if (shot.query !== undefined) {
    // The page keeps its state in window.RADAR's render loop, so set the hash and reload, then wait
    // for the board to finish again: a bare hash change is read once at load by the page.
    await send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(shot.query)}` }, sessionId);
    await send('Page.reload', {}, sessionId);
    let ok = false;
    for (let i = 0; i < 40 && !ok; i++) {
      await new Promise((done) => setTimeout(done, 250));
      const busy = await send('Runtime.evaluate', { expression: "document.querySelector('#board').getAttribute('aria-busy')", returnByValue: true }, sessionId);
      ok = busy.result?.value === 'false';
    }
    await new Promise((done) => setTimeout(done, 400));
  }
  if (shot.scroll !== undefined) {
    await send('Runtime.evaluate', { expression: `window.scrollTo(0, ${Number(shot.scroll)})` }, sessionId);
    await new Promise((done) => setTimeout(done, 300));
  }
  const full = shot.full === true;
  let clip;
  if (full) {
    const { result } = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: Math.min(4000, Math.max(1000, result.value)), deviceScaleFactor: 1, mobile: false }, sessionId);
    await new Promise((done) => setTimeout(done, 400));
  }
  const ready = await send('Runtime.evaluate', { expression: "document.querySelector('#board').getAttribute('aria-busy')", returnByValue: true }, sessionId);
  if (ready.result.value !== 'false') process.stderr.write(`shoot: ${shot.name}: the board is still busy\n`);
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, fromSurface: true, ...(clip ? { clip } : {}) }, sessionId);
  writeFileSync(join(outDir, shot.name), Buffer.from(png.data, 'base64'));
  process.stdout.write(`shoot: ${shot.name}\n`);
}

await send('Target.closeTarget', { targetId });
ws.close();
