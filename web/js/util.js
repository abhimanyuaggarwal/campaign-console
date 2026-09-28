/* ═════ util.js — Shared state (S) + tiny helpers: dom, formatting, numbers-in-words, api, toast, naming lookups. ═════ */

/* Shell, router and the two list screens. The journeys live in journeys.js. */

const S = {
  view: 'agreements', params: {},
  inv: null, formats: [], placements: [],
  agreements: [], creatives: [], advertisers: [], reports: [],
};

/* Who this console speaks for. There is no session yet: every request carries this one name, and
   the band says so — and offers nothing it could not honour (no log out, because nothing signed
   anyone in). The real identity exchange lands here, once. */
const USER = 'abhimanyu.aggarwal';
const USER_EMAIL = USER + '@timesinternet.in';

const $ = id => document.getElementById(id);

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const num = n => (Number(n) || 0).toLocaleString('en-IN');
/* BIG NUMBERS, THE WAY THEY ARE SAID.
   Nobody counts seven zeroes reliably, and every wrong-zero error is a real one. So the field takes
   what a seller would say — 50L, 1.2cr, 500k, or the digits — echoes the magnitude and the words
   while typing, and tidies to Indian grouping on blur. Reformatting is left to blur on purpose:
   rewriting the value under a moving caret is how these controls usually get ruined. */

const lk = n => {
  const v = Math.abs(Number(n) || 0);
  const s = v >= 1e7 ? (v / 1e7).toFixed(v < 1e8 ? 1 : 0).replace(/\.0$/, '') + 'Cr'
    : v >= 1e5 ? (v / 1e5).toFixed(v < 1e6 ? 1 : 0).replace(/\.0$/, '') + 'L'
    : v >= 1000 ? (Math.round(v / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'k'
    : String(Math.round(v));
  return s;
};

const money = n => '₹' + (Number(n) || 0).toLocaleString('en-IN');

/* AN AMOUNT IS A NUMBER AND A UNIT — said separately, so neither has to be decoded.
   You type 50 and choose Lakh; the exact figure is spelled out underneath. Nobody types "50L" and
   wonders whether the system read it, and nobody counts zeroes. Pasting a full number still works:
   on blur it is re-expressed in whichever unit says it most plainly. */

const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

const addDays = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);

const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';

const kb = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';

/* One counter for everything in flight. The bar shows while it is non-zero, with a short grace so a
   fast response never flashes it. */
/* api() is the transport and nothing else — it knows about headers, the load bar and how to read a
   body. WHICH requests exist is api.js's business; no screen calls this directly. */

let inflight = 0, lbTimer = null;

function loadbar(on) {
  const el = $('loadbar');
  if (!el) return;
  clearTimeout(lbTimer);
  if (on) lbTimer = setTimeout(() => el.classList.add('on'), 120);
  else el.classList.remove('on');
}

async function api(path, opts) {
  inflight++; loadbar(true);
  try {
    const r = await fetch(path, {
      ...opts,
      headers: { 'content-type': 'application/json', 'x-user': USER, ...(opts?.headers || {}) },
    });
    let body = null;
    try { body = await r.json(); } catch { /* empty body is fine */ }
    return { ok: r.ok, status: r.status, body };
  } finally {
    if (--inflight <= 0) { inflight = 0; loadbar(false); }
  }
}

/* ONE quiet pill, bottom centre — a new message replaces the old, never a stack.
   Reserved for what the screen cannot show where the user is looking: refusals and
   server writes with off-screen effects. A click whose result is visible in place
   gets NO toast — the repaint is the feedback. */
function toast(msg, bad) {
  const box = $('toasts');
  box.textContent = '';
  const t = el(`<div class="toast${bad ? ' bad' : ''}"><i class="tdot"></i>${esc(msg)}</div>`);
  box.append(t);
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.remove(), bad ? 6000 : 2200);
}

/* A gallery needs more room than a form. */

const invName = (kind, id) => (S.inv?.[kind] || []).find(x => x.id === id)?.name || id;

const formatName = id => S.formats.find(f => f.id === id)?.name || id;

const rateName = id => (S.inv?.rate_types || []).find(r => r.id === id)?.name || id;

const listNames = (kind, ids, all) => !ids?.length ? all : ids.map(i => invName(kind, i)).join(', ');

const placementsFor = fmtId => S.placements.filter(p => p.accepts.includes(fmtId));
/* The moment an ad shows, in words. Break rules are per playback type, so only the ones
   that were actually narrowed get spelled out — otherwise it is just the placement. */
/* The schedule, as a line you can read at a glance. */

const everyWords = s => s % 60 === 0
  ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;

function scheduleLine(c) {
  const e = c.exposure;
  if (!e) return '—';
  const move = e.motion ? ` · ${e.motion === 'flip' ? 'holds and flips' : 'slides across'}` : '';
  return `${e.hold_s}s on screen, every ${everyWords(e.gap_s)}${move}`;
}

/* What a campaign owns, as rows you can scan. The generated sentence is still the right form for
   a blocker message and for the review before booking — it is the wrong form for a panel. */

function termsRows(c) {
  const t = c.targeting || {};
  const all = (kind, ids, every) => ids?.length ? ids.map(i => invName(kind, i)).join(', ') : every;
  const rows = [['How often it shows', scheduleLine(c)]];
  rows.push(['What is playing', (t.streams || []).map(x => invName('streams', x)).join(', ') || '—']);
  rows.push(['Properties', all('properties', t.properties, 'All properties')]);
  if (t.special?.events?.length) rows.push(['Special Live', all('events', t.special.events)]);
  if (t.loop?.loops?.length) rows.push(['Live Streams', all('loops', t.loop.loops)]);
  rows.push(['Countries', t.countries?.length ? t.countries.join(', ') : 'Everywhere we deliver']);
  const by = Object.entries(t.daypart_by || {});
  if (by.length) {
    rows.push(['When in the day', by.map(([st, dp]) =>
      `${invName('dayparts', dp)} on ${invName('streams', st)}`).join(' · ')
      + (t.daypart !== 'all' ? ` · ${invName('dayparts', t.daypart)} elsewhere` : '')]);
  } else if (t.daypart && t.daypart !== 'all') rows.push(['When in the day', invName('dayparts', t.daypart)]);
  return rows;
}

function thumb(c, size = 44) {
  if (c.file?.text) {
    return `<span class="thumb txt" style="width:${size}px;height:${Math.round(size * 0.62)}px"
      title="${esc(c.file.text)}"><i></i><i></i></span>`;
  }
  const box = `width:${size}px;height:${Math.round(size * 0.62)}px;border-radius:4px;flex:0 0 auto;`;
  // a still thumbnail: a video shows its captured poster frame, never its raw file in an <img>
  const still = c.file?.kind === 'video' ? c.file?.poster : c.url;
  return still
    ? `<img src="${still}" alt="" style="${box}object-fit:contain;background:#F2F4F6;border:1px solid var(--line2)">`
    : `<span style="${box}background:var(--line2);display:grid;place-items:center;font-size:9px;color:var(--faint)">${esc((formatName(c.format) || '?').slice(0, 3))}</span>`;
}

function statusPill(status) {
  const map = {
    live: ['green', 'Live'], draft: ['', 'Draft'], complete: ['', 'Complete'], paused: ['amber', 'Paused'],
    'no creative': ['amber', 'No creative'],
    refused: ['red', 'Refused'], ready: ['green', 'Ready'], ended: ['', 'Ended'],
  };
  const [cls, label] = map[status] || ['', status];
  return `<span class="pill ${cls}"><i class="dot"></i>${esc(label)}</span>`;
}

function formatTiles(selected, fn, arg, only) {
  const list = S.formats.filter(f => !only || only.includes(f.id));
  return `<div class="tiles">${list.map(x => `
    <button class="tile ${selected === x.id ? 'on' : ''}" onclick="${fn}(${arg ? `'${arg}',` : ''}'${x.id}')">
      <b>${esc(x.name)}</b><span>${esc(x.what)}</span></button>`).join('')}</div>`;
}

/* One dropdown behaviour, shared by every picker: open state and search text live outside
   the DOM, so repainting the list never loses either. */

const AGO = ts => {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  return d < 8 ? `${d} day${d > 1 ? 's' : ''} ago`
    : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const initials = e => String(e).split('@')[0].split(/[._-]/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

/* The history, newest first — who did what, and when. */
