/* ═════ util.js — Shared state (S) + tiny helpers: dom, formatting, numbers-in-words, api, toast, naming lookups. ═════ */

/* Shell, router and the two list screens. The journeys live in journeys.js. */

const S = {
  view: 'campaigns', params: {},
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
  // one dialect (30 Nov 2026): lakh and crore, and below a lakh the exact figure — never "46.4k"
  // one decimal all the way to a crore (14,53,420 is 14.5L, never 15L), and down, never up — a delivered
  // number rounded up says more ran than did
  const one = x => (Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, '');
  const s = v >= 1e7 ? one(v / 1e7) + 'Cr'
    : v >= 1e5 ? one(v / 1e5) + 'L'
    : Math.round(v).toLocaleString('en-IN');
  return s;
};

const money = n => '₹' + (Number(n) || 0).toLocaleString('en-IN');

/* AN AMOUNT IS A NUMBER AND A UNIT — said separately, so neither has to be decoded.
   You type 50 and choose Lakh; the exact figure is spelled out underneath. Nobody types "50L" and
   wonders whether the system read it, and nobody counts zeroes. Pasting a full number still works:
   on blur it is re-expressed in whichever unit says it most plainly. */

/* ONE CLOCK (8 Dec 2026, UAT P2): the business day is the Indian day, on every screen and on the
   server alike — never whatever zone this browser happens to sit in. `dayAt` is the Indian day a
   timestamp fell on. */
const dayAt = ms => new Date(Number(ms) + 330 * 60000).toISOString().slice(0, 10);
const today = () => dayAt(Date.now());

const addDays = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);

const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';
// when Slike's counts were last read, on the business clock — "8 Dec, 14:00" (UAT S5)
const countedWords = ms => `${fmtDate(dayAt(ms))}, ${new Date(ms + 330 * 60000).toISOString().slice(11, 16)}`;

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

/* WHEN THE SERVER CAN'T BE REACHED (8 Dec 2026, UAT P14) every request used to fail silently. Now a
   request that never got an answer comes back as `{ ok: false, status: 0, body: { error: 'UNREACHABLE' } }`
   — a refusal like any other, so no screen half-happens — and one line under the band says so and
   keeps asking. When the server answers again the line goes and `console:back` tells whoever was
   waiting (the builder re-runs its check). */
async function api(path, opts) {
  inflight++; loadbar(true);
  try {
    let r;
    try {
      r = await fetch(path, {
        ...opts,
        headers: { 'content-type': 'application/json', 'x-user': USER, ...(opts?.headers || {}) },
      });
    } catch {
      unreachable(true);
      return { ok: false, status: 0, body: { error: 'UNREACHABLE', hint: 'Can’t reach the console server' } };
    }
    unreachable(false);
    let body = null;
    try { body = await r.json(); } catch { /* empty body is fine */ }
    return { ok: r.ok, status: r.status, body };
  } finally {
    if (--inflight <= 0) { inflight = 0; loadbar(false); }
  }
}

/* ONE PRESS, ONE REQUEST (8 Dec 2026, UAT P12). An act that writes is locked from the press until
   its answer comes back — greyed and marked busy — so a double-click can't make two of anything.
   (The server is the second guard: an identical request within seconds gets the first answer.) */
async function once(btn, fn) {
  if (btn?.getAttribute?.('aria-busy') === 'true') return;
  btn?.setAttribute?.('aria-busy', 'true');
  if (btn) btn.disabled = true;
  try { return await fn(); }
  finally { if (btn?.isConnected) { btn.removeAttribute('aria-busy'); btn.disabled = false; } }
}

let offline = false, offlineTimer = null;
function unreachable(down) {
  if (down === offline) return;
  offline = down;
  let bar = $('offline');
  if (!bar) {
    bar = el('<div id="offline" class="offline" role="status" hidden>Can’t reach the console server — retrying</div>');
    document.querySelector('.topbar')?.after(bar);
  }
  bar.hidden = !down;
  clearInterval(offlineTimer);
  if (down) {
    // a cheap question, every few seconds, until someone answers
    offlineTimer = setInterval(() => { fetch('/v2/inventory').then(r => { if (r.ok || r.status) unreachable(false); }).catch(() => {}); }, 3000);
  } else {
    document.dispatchEvent(new CustomEvent('console:back'));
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

/* An ad type inside a sentence (8 Dec 2026, UAT polish — "an l-band"): lower case like any common
   noun, except the L-band, whose L is its shape; anA gives it its article. The server words its
   refusals the same way (validate.js typeWord / aType).
   typeWord('Banner') → banner · typeWord('L-band') → L-band · anA('L-band') → an L-band */
const typeWord = name => String(name || '').replace(/^(?!L-)\w/, ch => ch.toLowerCase());
const anA = name => `${/^[aeiou]|^l-/i.test(name || '') ? 'an' : 'a'} ${typeWord(name)}`;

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
  // a spot has no clock of its own: the breaks it takes (9 Dec 2026), and whether it can be skipped
  if (c.format === 'spot' || c.placement === 'preroll') {
    return ['Pre-roll', e?.midroll ? 'mid-roll' : '', e?.postroll ? 'post-roll' : '',
      Number(e?.skip_after_s) > 0 ? `skippable after ${e.skip_after_s} s` : ''].filter(Boolean).join(' · ');
  }
  if (!e) return '—';
  const move = e.motion ? ` · ${e.motion === 'flip' ? 'flip' : 'crawl'}` : '';
  const first = e.first_at_s ? ` · first at ${everyWords(e.first_at_s)}` : '';
  // seconds as every control says them — "20 s", never "20s" (9 Dec 2026)
  const turns = c.rotation === 'carousel' ? ` · carousel ${everyWords(e.flip_s)} each` : '';
  return `${everyWords(e.hold_s)} every ${everyWords(e.gap_s)}${first}${move}${turns}${e.on_cue ? ' · on cue' : ''}`;
}

/* Where a campaign can actually be shown — the live players whose setup carries this console's line.
   Said per property: a property missing on every surface is named once; one missing only on its apps
   says which. */
// a screen is named as the inventory names it — the Limits sheet's chips say the same (9 Dec 2026:
// this said "web, Android" where the sheet said "Desktop, Android app")
const screenName = p => invName('platforms', p);
function surfacesWords(s) {
  if (!s) return '';
  const line = s.slot === 'preroll' ? 'pre-roll line' : 'overlay line';
  // a break the campaign took that some of its surfaces carry no line for (9 Dec 2026): named, per break
  const also = Object.entries(s.also || {}).filter(([, x]) => x.off.length).map(([slot, x]) => {
    const name = (S.breaks || []).find(b => b.id === slot)?.name || slot;
    const where = [...new Set(x.off.map(y => y.property))].map(p => esc(invName('properties', p)));
    return `<br><span class="warn">${esc(name)} ${x.on.length ? 'not on' : 'nowhere —'} ${where.join(', ')} — no ${esc(name.toLowerCase())} line</span>`;
  }).join('');
  if (!s.on.length) {
    const where = [...new Set(s.off.map(x => x.property))].map(p => esc(invName('properties', p)));
    return `<span class="warn">Nowhere — no ${line} on ${where.join(', ') || 'these properties'}</span>`;
  }
  const props = [...new Set(s.on.map(x => x.property))];
  const plats = [...new Set(s.on.map(x => x.platform))].map(screenName);
  const head = `${props.length === 1 ? esc(invName('properties', props[0])) : `${props.length} properties`} · ${plats.join(', ')}`;
  if (!s.off.length) return head + also;
  const byProp = {};
  for (const x of s.off) (byProp[x.property] ||= []).push(x.platform);
  const gaps = Object.entries(byProp).map(([p, ps]) => s.on.some(x => x.property === p)
    ? `${esc(invName('properties', p))} ${ps.map(screenName).join(', ')}`
    : esc(invName('properties', p)));
  return `${head}<br><span class="warn">Not on ${gaps.join('; ')} — no ${line}</span>${also}`;
}

/* What a campaign owns, as rows you can scan. The generated sentence is still the right form for
   a blocker message and for the review before booking — it is the wrong form for a panel. */

function termsRows(c) {
  const t = c.targeting || {};
  const all = (kind, ids, every) => ids?.length ? ids.map(i => invName(kind, i)).join(', ') : every;
  const rows = [[c.format === 'spot' ? 'Plays' : 'Frequency', scheduleLine(c)]];
  rows.push(['Streams', (t.streams || []).map(x => invName('streams', x)).join(', ') || '—']);
  rows.push(['Properties', all('properties', t.properties, 'All properties')]);
  // only the campaign record carries its surfaces; the row is marked raw because it carries a warning
  if (c.surfaces) rows.push(['Placed on', surfacesWords(c.surfaces), true]);
  // where it sits is the player's layout — a fact, never a dial (1 Nov 2026). Only a strip's edge says
  // something the ad type does not (an L-band's L is the L-band), so only a strip names it (30 Nov 2026)
  const lay = c.layout || (S.formats || []).find(f => f.id === c.format)?.layout;
  if (lay?.geometry?.edge) rows.push(['Position', lay.name]);
  rows.push(['Geo', t.countries?.length ? t.countries.join(', ') : 'All']);
  const by = Object.entries(t.daypart_by || {});
  if (by.length) {
    rows.push(['Daypart', by.map(([st, dp]) =>
      `${invName('dayparts', dp)} on ${invName('streams', st)}`).join(' · ')
      + (t.daypart !== 'all' ? ` · ${invName('dayparts', t.daypart)} elsewhere` : '')]);
  } else if (t.daypart && t.daypart !== 'all') rows.push(['Daypart', invName('dayparts', t.daypart)]);
  return rows;
}

function thumb(c, size = 44) {
  if (c.file?.text && !c.url) {
    return `<span class="thumb txt" style="width:${size}px;height:${Math.round(size * 0.62)}px"
      title="${esc(c.file.text)}"><i></i><i></i></span>`;
  }
  const box = `width:${size}px;height:${Math.round(size * 0.62)}px;border-radius:4px;flex:0 0 auto;`;
  // a still thumbnail: a video shows its captured poster frame, never its raw file in an <img>
  const still = c.file?.kind === 'video' ? c.file?.poster : c.url;
  // a ticker strip is white type on a clear ground (9 Dec 2026): shown on the band's dark backing, as the player draws it
  const ground = c.format === 'ticker' ? 'var(--ink)' : '#F2F4F6';
  return still
    ? `<img src="${still}" alt="" style="${box}object-fit:contain;background:${ground};border:1px solid var(--line2)"${c.file?.text ? ` title="${esc(c.file.text)}"` : ''}>`
    : `<span style="${box}background:var(--line2);display:grid;place-items:center;font-size:9px;color:var(--faint)">${esc((formatName(c.format) || '?').slice(0, 3))}</span>`;
}

/* A campaign's word on screen. Past its last day it has ended, whatever the record still says —
   "Live" on a campaign that stopped last week is wrong where it is read. */
/* A LIST ROW IS A LINK (8 Dec 2026, UAT P15, falls out of P3): its name is an anchor with the record's
   address, so Tab reaches it, Enter opens it, and Cmd-click opens it in a new tab. The row itself
   still opens on a click anywhere. A row that opens a side sheet rather than a page is a button. */
const rowLink = (href, html) => `<a class="rowlink" href="${href}" onclick="rowLinkClick(event)">${html}</a>`;
function rowLinkClick(e) { if (e.metaKey || e.ctrlKey || e.shiftKey) e.stopPropagation(); else e.preventDefault(); }
const rowButton = html => `<a class="rowlink" href="#" role="button" onclick="event.preventDefault()">${html}</a>`;

const campStatus = c => ['live', 'no creative', 'not placed', 'creative processing'].includes(c.status)
  && c.flight?.ends && c.flight.ends < today() ? 'ended' : c.status;

/* BOOKED, NOT STARTED (8 Dec 2026, UAT P8). A live campaign — or a live deal — whose first day is still
   to come reads "Booked · starts 10 Dec", never Live: nothing of it is on air yet. Display only; the
   record's status is still `live`, which is what the Campaigns room files under Upcoming. */
const campPill = c => statusPill(campStatus(c), c.flight?.starts);
const dealPill = a => statusPill(a.status, a.first_starts);

/* A deal's delivery, like with like (UAT P7): its impressions campaigns' delivered against their
   booked goals, and an exclusive's delivery as its own number beside it — never blended. */
function dealDeliveredHtml(a) {
  const parts = [];
  if (a.goal) parts.push(`<span title="${num(a.delivered)} of ${num(a.goal)}">${lk(a.delivered)} <span class="smallnote">of ${lk(a.goal)}</span></span>`);
  if (a.exclusives) parts.push(`<span title="${num(a.exclusive_delivered || 0)} on exclusivity">${lk(a.exclusive_delivered || 0)} <span class="smallnote">exclusive</span></span>`);
  return parts.length ? parts.join('<br>') : '<span class="smallnote">—</span>';
}

function statusPill(status, starts) {
  if (status === 'live' && starts && starts > today()) {
    return `<span class="pill booked"><i class="dot"></i>Booked · starts ${esc(fmtDate(starts))}</span>`;
  }
  const map = {
    live: ['green', 'Live'], draft: ['', 'Draft'], complete: ['', 'Complete'], paused: ['amber', 'Paused'],
    'no creative': ['amber', 'No creative'], 'not placed': ['amber', 'Not placed'],
    'creative processing': ['teal', 'Creative processing'],
    // a creative's own path (1 Dec 2026: saving is the approval): Slike for a spot, then on air
    processing: ['teal', 'Processing'], ready: ['green', 'Ready'], 'needs fix': ['red', 'Needs a fix'],
    ended: ['', 'Ended'], archived: ['', 'Archived'],
    // a campaign whose deal was cancelled, and the deal itself
    cancelled: ['', 'Cancelled'],
  };
  const [cls, label] = map[status] || ['', status];
  return `<span class="pill ${cls}"><i class="dot"></i>${esc(label)}</span>`;
}

function formatTiles(selected, fn, arg, only) {
  const list = S.formats.filter(f => !only || only.includes(f.id));
  // each tile leads with the layout the player draws the format in — the picture before the words;
  // a spot has no layout (it takes the whole picture), so it leads with that picture instead
  return `<div class="tiles">${list.map(x => `
    <button class="tile ${selected === x.id ? 'on' : ''}" onclick="${fn}(${arg ? `'${arg}',` : ''}'${x.id}')">
      ${x.layout ? layoutPreviewHtml(x.id, x.layout) : x.slot === 'preroll' ? spotPreviewHtml() : ''}
      <b>${esc(x.name)}</b></button>`).join('')}</div>`;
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
