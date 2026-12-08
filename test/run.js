/* ═════ test/run.js — the runner. ═════

   node v2/test/run.js                      every case
   node v2/test/run.js --tag smoke          only what must pass before a demo
   node v2/test/run.js --surface api        the fast lane — rules only, no browser
   node v2/test/run.js --grep exclusiv      by title or id
   node v2/test/run.js --headed             watch it happen
   node v2/test/run.js --json out.json      machine-readable results for CI

   Exits non-zero on the first failing suite, so it can gate anything.                              */

import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { cases, expect, httpClient, wait, Failed } from './harness.js';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = argv.indexOf('--' + name);
  return i < 0 ? fallback : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true);
};

const BASE = process.env.BASE || 'http://localhost:4100';
const HEADED = !!flag('headed');
const TIMEOUT = Number(flag('timeout', 45000));
const SHOTS = join(here, 'failures');   // test/failures — ignored by git
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
].find(p => { try { return readdirSync(dirname(p)).includes(p.split('/').pop()); } catch { return false; } });

const C = { dim: s => `\x1b[2m${s}\x1b[0m`, red: s => `\x1b[31m${s}\x1b[0m`, green: s => `\x1b[32m${s}\x1b[0m`,
  yellow: s => `\x1b[33m${s}\x1b[0m`, bold: s => `\x1b[1m${s}\x1b[0m` };

/* ---------- load every spec ---------- */
for (const f of readdirSync(join(here, 'specs')).filter(f => f.endsWith('.spec.js')).sort()) {
  await import(pathToFileURL(join(here, 'specs', f)).href);
}

const wanted = cases().filter(c => {
  if (flag('surface') && c.surface !== flag('surface')) return false;
  if (flag('tag') && !c.tags.includes(flag('tag'))) return false;
  const g = flag('grep');
  if (g && !(`${c.id} ${c.title} ${c.journey}`).toLowerCase().includes(String(g).toLowerCase())) return false;
  return true;
});

if (!wanted.length) { console.log('no cases matched'); process.exit(0); }

const api = httpClient(BASE);
const up = await api.get('/v2/mock/state');
if (!up.ok) {
  console.log(C.red(`\nNothing answering at ${BASE}. Start it with:  npm run v2\n`));
  process.exit(2);
}

/* ---------- the browser, only if a ui case asked for one ---------- */
let browser = null, page = null, consoleErrors = [], nativeDialog = null, lastLeaveAsked = false;

async function browserUp() {
  if (page) return page;
  if (!CHROME) { console.log(C.red('No Chrome found. Set CHROME=/path/to/chrome')); process.exit(2); }
  const { default: puppeteer } = await import('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: HEADED ? false : 'new' });
  page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on('pageerror', e => consoleErrors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  /* The browser's own "Leave site?" (beforeunload, UAT P13) is the one native question a page may ask —
     the harness answers Leave, as a person moving on to the next case would, and does not count it as
     a native dialog. Any other native dialog is recorded and refused. */
  page.on('dialog', async d => {
    if (d.type() === 'beforeunload') { lastLeaveAsked = true; return d.accept(); }
    nativeDialog = d.message(); await d.dismiss();
  });
  return page;
}

/* ---------- run ---------- */
let loaded = null;
const results = [];
const started = Date.now();
let journey = null;

console.log(C.bold(`\nStreamAds — ${wanted.length} case${wanted.length > 1 ? 's' : ''} against ${BASE}\n`));

for (const c of wanted) {
  if (c.journey !== journey) { journey = c.journey; console.log(C.dim(`  ${journey}`)); }
  const t0 = Date.now();
  let error = null, shot = null;

  try {
    /* Every case starts from its own world. A reset costs milliseconds, so full isolation is
       cheaper than working out which case polluted which. */
    const r = await api.post('/v2/mock/reset', { scenario: c.scenario });
    if (!r.ok) throw new Failed(`could not load scenario "${c.scenario}"`);
    loaded = c.scenario;

    const ctx = { api, expect, wait, scenario: c.scenario, base: BASE };

    if (c.surface === 'ui') {
      const pg = await browserUp();
      consoleErrors = []; nativeDialog = null;
      await pg.goto(BASE + '/', { waitUntil: 'networkidle2' });
      lastLeaveAsked = false;   // the previous case's leftovers don't count
      // wait for boot() rather than a fixed sleep: S is a script-scoped const, not a window property
      await pg.waitForFunction('typeof S !== "undefined" && S.formats.length > 0 && !!document.querySelector("#main table, #main .empty")', { timeout: 8000 });
      ctx.page = pg;
      ctx.ev = (fn, ...a) => pg.evaluate(fn, ...a);
      ctx.reload = async () => { await pg.goto(BASE + '/', { waitUntil: 'networkidle2' }); await wait(900); };
      ctx.errors = () => consoleErrors;
      ctx.nativeDialog = () => nativeDialog;
      ctx.leaveAsked = () => { const was = lastLeaveAsked; lastLeaveAsked = false; return was; };
    }

    /* A case that hangs must fail, not stall the suite behind it. */
    let bell;
    await Promise.race([
      c.run(ctx),
      new Promise((_, no) => { bell = setTimeout(() => no(new Failed(`timed out after ${TIMEOUT / 1000}s`)), TIMEOUT); }),
    ]).finally(() => clearTimeout(bell));
    if (c.surface === 'ui' && consoleErrors.length) throw new Failed('console errors: ' + consoleErrors.slice(0, 3).join(' | '));
  } catch (e) {
    error = e instanceof Failed ? e.message : (e.stack || String(e)).split('\n').slice(0, 3).join('\n');
    if (c.surface === 'ui' && page) {
      try { mkdirSync(SHOTS, { recursive: true }); shot = join(SHOTS, `${c.id}.png`); await page.screenshot({ path: shot }); }
      catch { shot = null; }
    }
  }

  const ms = Date.now() - t0;
  results.push({ ...c, run: undefined, ok: !error, error, ms, shot });
  const mark = error ? C.red('✗') : C.green('✓');
  console.log(`    ${mark} ${C.dim(c.id.padEnd(7))} ${c.title} ${C.dim(ms + 'ms')}`);
  if (error) console.log(`        ${C.red(error.replace(/\n/g, '\n        '))}${shot ? C.dim('\n        shot: ' + shot) : ''}`);
}

if (browser) await browser.close();

/* leave the world as the console expects to find it */
await api.post('/v2/mock/reset', { scenario: 'demo' });

const failed = results.filter(r => !r.ok);
const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n  ${failed.length ? C.red(`${failed.length} failed`) : C.green('all passed')} · ${results.length - failed.length}/${results.length} · ${secs}s\n`);
if (failed.length) console.log('  ' + C.yellow('re-run just these:') + ` npm test -- --grep "${failed[0].id}"\n`);

if (flag('json')) writeFileSync(String(flag('json')), JSON.stringify({ base: BASE, secs: +secs, results }, null, 2));

process.exit(failed.length ? 1 : 0);
