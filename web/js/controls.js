/* ═════ controls.js — Reusable controls: pickers, selects, number+unit fields, the ONE range calendar (RANGE_CTX contexts), listing toolbars and filters. ═════ */

/* Money is said in lakh and crore; audience counts are said in thousands and millions.
   Each field picks its dialect; the machinery is the same. */
const UNIT_SETS = {
  indian: [
    { value: '1', label: 'Actual', note: 'as typed' },
    { value: '1000', label: 'Thousand', note: '× 1,000' },
    { value: '100000', label: 'Lakh', note: '× 1,00,000' },
    { value: '10000000', label: 'Crore', note: '× 1,00,00,000' },
  ],
};
const BIGNUM_UNITS = {};   // which dialect each field speaks

const splitUnit = (total, units, dflt) => {
  const t = Number(total) || 0;
  if (!t) return { n: '', unit: dflt || units[1]?.value || '1' };
  // the largest unit that says the number exactly, in at most two decimals — an amount is never rounded
  const exact = u => t >= Number(u.value) && Math.round(t * 100) % Number(u.value) === 0;
  const best = [...units].reverse().find(exact) || units[0];
  return { n: +(t / Number(best.value)).toFixed(2), unit: best.value };
};

function bigNumHtml(id, opts = {}) {
  const units = UNIT_SETS[opts.units || 'indian'];
  BIGNUM_UNITS[id] = units;
  const { n, unit } = splitUnit(opts.value, units, opts.defaultUnit);
  return `<div class="numrow">
      <div class="bignum ${opts.prefix ? 'haspfx' : ''}">
        ${opts.prefix ? `<span class="pfx">${opts.prefix}</span>` : ''}
        <input id="${id}" inputmode="decimal" autocomplete="off" placeholder="${opts.placeholder || '0'}"
          value="${n}" oninput="numEcho('${id}')" onblur="numBlur('${id}')">
      </div>
      ${selectHtml(`u-${id}`, units, { value: unit, onPick: () => numEcho(id) })}
    </div>
    ${opts.quiet ? '' : `<div class="numwords" id="w-${id}">${opts.value ? esc((opts.prefix || '') + num(opts.value)) : (opts.hint || '')}</div>`}`;
}

const bigNumValue = id => {
  const n = parseFloat(String($(id)?.value || '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? Math.round(n * (Number(selValue(`u-${id}`)) || 1)) : null;
};

function numEcho(id) {
  const el = $(id);
  const clean = el.value.replace(/[^\d.]/g, '');
  if (clean !== el.value) el.value = clean;
  const total = bigNumValue(id);
  const w = $(`w-${id}`);
  const pfx = $(id).closest('.numrow')?.querySelector('.pfx')?.textContent || '';
  if (w) w.textContent = total ? `${pfx}${num(total)}` : '';
  if (id === 'bGoal') { B.goal = total || ''; syncBook(); }
}
/* Someone who pasted 5000000 meant fifty lakh, not fifty lakh lakh — so say it back properly. */

function numBlur(id) {
  const typed = parseFloat(String($(id).value).replace(/[^\d.]/g, ''));
  if (Number.isFinite(typed) && typed >= 10000) setBigNum(id, Math.round(typed));
  else if (id === 'bGoal') runAvailability();
}

function setBigNum(id, total) {
  const { n, unit } = splitUnit(total, BIGNUM_UNITS[id] || UNIT_SETS.indian);
  $(id).value = n;
  pickOption(`u-${id}`, unit, true);
  numEcho(id);
  if (id === 'bGoal') runAvailability();
}

const PICKERS = {};

const pickerState = id => (PICKERS[id] ||= { open: false, q: '' });

/* A menu whose list is drawn as it opens — a filter's values and their counts, a date filter's named
   periods — says how here; it is drawn again whenever a repaint puts the open menu back. */
const PICKER_OPEN = {};

function togglePicker(id) {
  const willOpen = !pickerState(id).open;
  Object.values(PICKERS).forEach(s => { s.open = false; });
  pickerState(id).open = willOpen;
  if (willOpen) { pickerState(id).w = 0; PICKER_OPEN[id]?.(); }
  syncPickers();
  // opened: the search if it has one, else the chosen option (a date menu's: the period in force, down
  // its rail) or the first, so arrows work at once
  if (willOpen) setTimeout(() => {
    positionPicker(id);
    const root = $(id);
    ($(`q-${id}`) || root?.querySelector('.drail .opt.on, .plist .opt.on:not([disabled])') || root?.querySelector('.plist .opt:not([disabled]), .calgrid button:not([disabled])'))?.focus();
  }, 0);
}

/* The panel is fixed to the viewport, not to the page, so nothing can clip it. It flips above the
   button when there is no room below, and never grows past the edge of the screen.
   ITS WIDTH IS WHAT IT HOLDS (9 Dec 2026, "UI is breaking across the project"): never narrower than its
   button or the floor its stylesheet sets, wide enough for its longest line and its footer, never past
   the screen — a fixed width cut a dial's Custom … Set in half and a menu's notes into ellipses. It
   never narrows while open, so typing in its search does not make it jump. */

function positionPicker(id) {
  const root = $(id);
  if (!root || !PICKERS[id]?.open) return;
  const btn = root.querySelector('.pickbtn'), panel = root.querySelector('.pickpanel');
  if (!btn || !panel) return;
  const r = btn.getBoundingClientRect(), gap = 6, edge = 12, st = PICKERS[id];
  panel.style.width = 'max-content';
  const natural = panel.getBoundingClientRect().width;   // the stylesheet's min- and max-width already applied
  st.w = Math.min(window.innerWidth - edge * 2, Math.max(natural, r.width, st.w || 0));
  panel.style.width = Math.ceil(st.w) + 'px';
  const below = window.innerHeight - r.bottom - gap - edge;
  const above = r.top - gap - edge;
  // measure what the panel actually wants, then open on the side that holds it
  panel.style.maxHeight = 'none';
  const want = Math.min(panel.scrollHeight, Math.round(window.innerHeight * 0.72));
  const flip = below < want && above > below;
  panel.style.maxHeight = Math.max(160, Math.min(want, flip ? above : below)) + 'px';
  // a list that now scrolls takes its scrollbar from the width, not from the words
  const list = panel.querySelector('.plist'), bar = list ? list.offsetWidth - list.clientWidth : 0;
  if (bar > 0 && list.scrollWidth > list.clientWidth) { st.w = Math.min(window.innerWidth - edge * 2, st.w + bar); panel.style.width = Math.ceil(st.w) + 'px'; }
  panel.style.left = Math.max(edge, Math.min(r.left, window.innerWidth - panel.offsetWidth - edge)) + 'px';
  if (flip) { panel.style.top = 'auto'; panel.style.bottom = (window.innerHeight - r.top + gap) + 'px'; }
  else { panel.style.bottom = 'auto'; panel.style.top = (r.bottom + gap) + 'px'; }
  // if the button itself is off-screen, bring it into view rather than parking the panel at an edge
  if (r.bottom > window.innerHeight || r.top < 0) {
    btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => positionPicker(id), 320);
  }
}

const repositionOpenPickers = () => Object.keys(PICKERS).forEach(id => PICKERS[id].open && positionPicker(id));
window.addEventListener('scroll', repositionOpenPickers, true);
window.addEventListener('resize', repositionOpenPickers);

function closePickers() { Object.values(PICKERS).forEach(s => { s.open = false; }); syncPickers(); }

function syncPickers() {
  document.querySelectorAll('.picker').forEach(p => {
    const open = !!PICKERS[p.id]?.open;
    p.classList.toggle('open', open);
    p.querySelector('.pickbtn')?.setAttribute('aria-expanded', String(open));
  });
}

function setCount(root, n) {
  const btn = root.querySelector('.pickbtn');
  let cv = btn.querySelector('.cv');
  if (!n) { cv?.remove(); return; }
  if (!cv) { cv = el('<span class="cv"></span>'); btn.insertBefore(cv, btn.querySelector('.ch')); }
  cv.textContent = n;
}

function filterPicker(id, q) { pickerState(id).q = q; applyFilter(id); }

function applyFilter(id) {
  const root = $(id);
  if (!root) return;
  const q = (pickerState(id).q || '').trim().toLowerCase();
  const opts = [...root.querySelectorAll('.plist .opt')];
  // the search reads an option's name, not the count beside it
  opts.forEach(o => { o.hidden = !!q && !(o.querySelector('.nm') || o).textContent.toLowerCase().includes(q); });
  // a group heading is only useful while something under it is still showing
  root.querySelectorAll('.optgroup').forEach(g => {
    let n = g.nextElementSibling, any = false;
    while (n && !n.classList.contains('optgroup')) {
      if (n.classList.contains('opt') && !n.hidden) any = true;
      n = n.nextElementSibling;
    }
    g.hidden = !any;
  });
  let none = root.querySelector('.pnone');
  const empty = q && opts.every(o => o.hidden);
  if (empty && !none) root.querySelector('.plist').append(el(`<div class="pnone">Nothing matches “${esc(q)}”</div>`));
  if (!empty) none?.remove();
  else if (none) none.textContent = `Nothing matches “${q}”`;
}
/* Called after any repaint: put the open state and the search text back. */

function restorePickers() {
  syncPickers();
  document.querySelectorAll('.picker').forEach(p => {
    const st = PICKERS[p.id];
    if (!st) return;
    const inp = $(`q-${p.id}`);
    if (inp) inp.value = st.q;
    if (st.open) PICKER_OPEN[p.id]?.();
    applyFilter(p.id);
    if (st.open) positionPicker(p.id);
  });
}
/* mousedown, not click: by the time a click bubbles to document the option handler has already
   repainted the list, so the clicked node is detached and would read as a click outside. */
document.addEventListener('mousedown', e => { if (!e.target.closest('.picker')) closePickers(); });
/* THE KEYBOARD (8 Dec 2026, UAT P15). Escape closes a menu and hands focus back to its button. Inside
   an open menu the arrows walk its options; on a calendar they walk the days (a week up or down).
   On a closed menu's button, Down opens it. */
document.addEventListener('keydown', e => {
  const root = e.target.closest?.('.picker');
  if (e.key === 'Escape') {
    const open = document.querySelector('.picker.open');
    closePickers();
    if (open) open.querySelector('.pickbtn')?.focus();
    return;
  }
  if (!root || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  if (!PICKERS[root.id]?.open) {
    if (e.target.classList.contains('pickbtn') && e.key === 'ArrowDown') { e.preventDefault(); togglePicker(root.id); }
    return;
  }
  const days = [...root.querySelectorAll('.calgrid button:not([disabled])')];
  if (days.includes(e.target)) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...root.querySelectorAll('.calgrid button')];
    let i = all.indexOf(e.target) + step;
    while (all[i] && all[i].disabled) i += Math.sign(step);
    all[i]?.focus();
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') return;   // a search box keeps its caret keys
  const opts = [...root.querySelectorAll('.drail .opt, .plist .opt:not([disabled])')].filter(o => !o.hidden);
  if (!opts.length) return;
  e.preventDefault();
  const i = opts.indexOf(document.activeElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1
    : e.key === 'ArrowDown' ? (i + 1) % opts.length : i <= 0 ? opts.length - 1 : i - 1;
  opts[next].focus();
});

/* ---------- the listing filters ---------- */

/* A filter holds `is` or `is not` and the values ticked; nothing ticked is any value. The search and the
   dates are their own: a word, and a period. */
const ANY = () => ({ op: 'is', vals: [] });

const FL = {
  deals: { q: '', status: ANY(), adv: ANY(), dates: null, cal: null },
  creatives: { q: '', status: ANY(), format: ANY(), adv: ANY(), lang: ANY(), use: ANY(), dates: null, cal: null },
  campaigns: { q: '', status: ANY(), format: ANY(), dates: null, cal: null },   // the campaign list on a deal's page
  book: { q: '', adv: ANY(), deal: ANY(), format: ANY() },                     // the Campaigns room
};
// what a list's date filter means: a deal or a campaign RUNS over a flight, a creative was ADDED on a day
const FL_DATES = { deals: 'flight', creatives: 'added', campaigns: 'flight' };

const hay = (...bits) => bits.filter(Boolean).join(' ').toLowerCase();

const matches = (q, s) => !q || s.includes(q.toLowerCase().trim());

const REPAINT = {};

/* What each listing filters on — registered by its toolbar. `hay` is what the search reads; each field
   says how to read its value off a row (`of`: one value, or a list — a creative's languages), names its
   values or lets the rows name them, and may keep some rows out until they are asked for by name
   (`hides` — the library leaves archived creatives out until Status is Archived). `rows` is the list the
   counts in a filter's menu are taken from; `all`, if given, the list its values are. */
const LIST = {};

const fsel = (key, k) => (FL[key][k] ||= ANY());

function selPasses(s, v) {
  if (!s?.vals?.length) return true;
  const hit = (Array.isArray(v) ? v : [v]).some(x => s.vals.includes(x));
  return s.op === 'not' ? !hit : hit;
}

const keptOut = (f, s, v) => !!f.hides?.includes(v) && !(s?.op !== 'not' && s?.vals?.includes(v));

/* The rows that pass every filter but `except` — the list itself, or the count a filter's menu gives
   beside each of its values (counted on what the OTHER filters leave, as a faceted list counts). */
function filterRows(key, rows, except) {
  const L = LIST[key] || { fields: [] }, F = FL[key];
  return rows.filter(r => (except === 'q' || !L.hay || matches(F.q, L.hay(r)))
    && L.fields.every(f => f.k === except || (selPasses(F[f.k], f.of(r)) && !keptOut(f, F[f.k], f.of(r))))
    && (except === 'dates' || !L.dates || inDateFilter(F.dates, r, L.dates)));
}

// what "of" counts against: every row, less the ones a field keeps out until asked
const baseRows = (key, rows) => rows.filter(r => !(LIST[key]?.fields || []).some(f => keptOut(f, FL[key][f.k], f.of(r))));

function fieldOptions(key, f) {
  if (f.options) return f.options;
  const L = LIST[key], seen = new Map();
  for (const r of (L.all || L.rows)()) for (const v of [].concat(f.of(r))) if (v != null && v !== '') seen.set(v, f.label ? f.label(v) : v);
  return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => String(a.label).localeCompare(String(b.label)));
}

function fieldCounts(key, f) {
  const rows = filterRows(key, LIST[key].rows(), f.k), n = new Map();
  for (const r of rows) for (const v of new Set([].concat(f.of(r)))) n.set(v, (n.get(v) || 0) + 1);
  return { n, total: rows.length };
}

/* THE FILTER — Looker's (9 Dec 2026, user call). The field's name sits over a box that says what it
   holds: Any value, "Live, Paused", "is not Ended". The box opens a menu that says is or is not, searches
   when the list is long, and ticks values — each with how many rows have it, counted on what the other
   filters leave — and Only keeps one. A change shows at once; there is no Apply. One control for every
   filter in the console: the listings, the Campaigns room and the report.
   A filter is { name, get() → {op, vals}, set(sel), options() → [{value, label}], counts?() → {n, total},
   remove?: an act that takes the filter away (the report's) }. */
const FLT = {};

function filterHtml(id, spec) {
  FLT[id] = spec;
  PICKER_OPEN[id] = () => fltPaint(id);
  const s = spec.get();
  return `<span class="fchip ${s.vals.length ? 'on' : ''}">
    <span class="flab"><label for="fb-${id}">${esc(spec.name)}</label>${spec.remove
      ? `<button class="frm" onclick="${spec.remove}" aria-label="Remove ${esc(spec.name)}">${I_X}</button>` : ''}</span>
    <span class="fbox">
      <div class="picker" id="${id}">
        <button class="pickbtn" id="fb-${id}" onclick="togglePicker('${id}')" aria-haspopup="true" aria-expanded="false"
          aria-label="${esc(spec.name)}: ${esc(fltSaid(id))}"><span class="lbl">${fltWords(id)}</span><span class="ch">▾</span></button>
        <div class="pickpanel fpanel">
          <div class="fhead"><div class="seg small" role="group" aria-label="Match">${[['is', 'is'], ['not', 'is not']].map(([op, w]) =>
            `<button data-op="${op}" onclick="fltOp('${id}','${op}')">${w}</button>`).join('')}</div></div>
          ${spec.options().length > 7 ? `<div class="phead"><input class="psearch" id="q-${id}" placeholder="Search"
            oninput="filterPicker('${id}', this.value)" autocomplete="off"></div>` : ''}
          <div class="plist"></div>
        </div>
      </div>${spec.remove ? '' : `<button class="fx" onclick="fltSet('${id}', ANY())" aria-label="Clear ${esc(spec.name)}">${I_X}</button>`}
    </span>
  </span>`;
}

// the box's words: Any value, one or two names, or two and how many more; "is not" said in front
function fltWords(id) {
  const spec = FLT[id], s = spec.get();
  if (!s.vals.length) return esc(spec.any || 'Any value');
  const opts = spec.options(), lab = v => opts.find(o => o.value === v)?.label ?? v;
  const names = s.vals.map(lab);
  const said = names.length <= 2 ? names.join(', ') : `${names[0]}, ${names[1]} +${names.length - 2}`;
  return `${s.op === 'not' ? '<span class="fop">is not</span> ' : ''}${esc(said)}`;
}

// the same, said in full, for a screen reader: the name over the box is only seen, so it is said first
function fltSaid(id) {
  const spec = FLT[id], s = spec.get(), opts = spec.options();
  return !s.vals.length ? spec.any || 'Any value'
    : (s.op === 'not' ? 'is not ' : '') + s.vals.map(v => opts.find(o => o.value === v)?.label ?? v).join(', ');
}

/* the box and its tint follow the filter — the bar is painted once, so this is how it stays true */
function fltSync(id) {
  const root = $(id), spec = FLT[id];
  if (!root || !spec) return;
  const s = spec.get(), btn = root.querySelector('.pickbtn');
  btn.querySelector('.lbl').innerHTML = fltWords(id);
  btn.setAttribute('aria-label', `${spec.name}: ${fltSaid(id)}`);
  // the box may say two and "+N", or run out of room: the exact filter is on hover
  if (s.vals.length) { const opts = spec.options();
    btn.title = (s.op === 'not' ? 'is not ' : '') + s.vals.map(v => opts.find(o => o.value === v)?.label ?? v).join(', '); }
  else btn.removeAttribute('title');
  root.closest('.fchip')?.classList.toggle('on', s.vals.length > 0);
}

function fltPaint(id) {
  const spec = FLT[id], root = $(id);
  if (!spec || !root) return;
  const s = spec.get(), c = spec.counts?.();
  const opts = [...spec.options()];
  for (const v of s.vals) if (!opts.some(o => o.value === v)) opts.push({ value: v, label: v });   // ticked, though no row has it now
  root.querySelectorAll('.fhead [data-op]').forEach(b => {
    b.classList.toggle('on', b.dataset.op === s.op);
    b.setAttribute('aria-pressed', String(b.dataset.op === s.op));
  });
  const kept = document.activeElement?.closest?.(`[id="${id}"] .plist`) ? document.activeElement.dataset.v : undefined;
  const count = v => c ? `<span class="kd">${num(c.n.get(v) || 0)}</span>` : '<span class="kd"></span>';
  root.querySelector('.plist').innerHTML = `
    <button class="opt fany ${s.vals.length ? '' : 'on'}" data-v="" onclick="fltSet('${id}', { op: FLT['${id}'].get().op, vals: [] })">
      <span class="bx">✓</span><span class="nm">${esc(spec.any || 'Any value')}</span>${c ? `<span class="kd">${num(c.total)}</span>` : ''}</button>
    ${opts.map(o => `<div class="fopt">
      <button class="opt ${s.vals.includes(o.value) ? 'on' : ''} ${c && !c.n.get(o.value) ? 'zero' : ''}" data-v="${esc(o.value)}"
        onclick="fltTick('${id}', this.dataset.v)"><span class="bx">✓</span><span class="nm">${esc(o.label)}</span>${count(o.value)}</button>
      <button class="fonly" tabindex="-1" onclick="fltOnly('${id}', this.previousElementSibling.dataset.v)">Only</button></div>`).join('')}`;
  applyFilter(id);
  if (kept !== undefined) [...root.querySelectorAll('.plist .opt')].find(b => b.dataset.v === kept)?.focus();
  fltSync(id);
}

function fltSet(id, s) { FLT[id].set(s); fltPaint(id); }

function fltTick(id, v) {
  const s = FLT[id].get();
  fltSet(id, { op: s.op, vals: s.vals.includes(v) ? s.vals.filter(x => x !== v) : [...s.vals, v] });
}

// Only is "this one and nothing else" — it means is, whatever the menu said before
function fltOnly(id, v) { fltSet(id, { op: 'is', vals: [v] }); }

function fltOp(id, op) { fltSet(id, { op, vals: FLT[id].get().vals }); }

/* THE DATE FILTER — one control, not two. Looker's date menu: the named periods ad-ops actually asks
   for down the left, and beside them the very calendar that answers anything else, so "running now" and
   "that fortnight in September" are the same box. Periods differ by listing because the date means a
   different thing: a deal RUNS over a period (its Flight), a creative was ADDED on a day. */

const DATE_PRESETS = {
  flight: [['now', 'Running now'], ['soon', 'Upcoming'], ['ended', 'Ended']],
  added: [['d7', 'Last 7 days'], ['d30', 'Last 30 days'], ['d90', 'Last 90 days']],
};
const DATE_NAME = { flight: 'Flight', added: 'Added' };

const dateLabel = d => !d ? 'Any time'
  : d.mode !== 'range'
    ? (DATE_PRESETS.flight.concat(DATE_PRESETS.added).find(p => p[0] === d.mode)?.[1] || '')
    : `${fmtDate(d.starts)} – ${fmtDate(d.ends)}`;

/* a date menu: its periods down the left (drawn as it opens), the one calendar beside them */
function dateMenuHtml(id, label, ctx, name) {
  return `<div class="picker" id="${id}">
    <button class="pickbtn" id="fb-${id}" onclick="togglePicker('${id}')" aria-haspopup="true" aria-expanded="false"
      ${name ? `aria-label="${esc(name)}: ${esc(label)}"` : ''}>
      <span class="lbl">${esc(label)}</span><span class="ch">▾</span></button>
    <div class="pickpanel dpanel"><div class="drail"></div><div class="plist">${rangeCalHtml(ctx)}</div></div></div>`;
}

// the periods, the one in force lit; Custom range is lit by a range picked on the calendar
function dateRailHtml(periods, on, pick, custom) {
  return periods.map(([m, label]) => `<button class="opt ${on === m ? 'on' : ''}" onclick="${pick(m)}"><span class="nm">${esc(label)}</span></button>`).join('')
    + `<span class="dsep"></span><button class="opt ${custom ? 'on' : ''}" onclick="this.closest('.picker').querySelector('.calgrid button:not([disabled])')?.focus()"><span class="nm">Custom range</span></button>`;
}

function dateFilterHtml(key, kind) {
  const ctx = `fl-${key}`, id = `d-${key}`;
  RANGE_CTX[ctx] = {
    id, past: true,
    max: kind === 'added' ? () => today() : undefined,   // nothing is added tomorrow
    get label() { return dateLabel(FL[key].dates); },
    get: () => FL[key].dates?.mode === 'range' ? FL[key].dates : null,   // a period, or nothing marked
    set: v => { FL[key].dates = { mode: 'range', ...v }; },
    cal: () => FL[key].cal, setCal: v => { FL[key].cal = v; },
    done() { syncDateChip(key); REPAINT[key]?.(); closePickers(); },
    jump(mo) { FL[key].dates = { mode: 'range', starts: mo.starts, ends: mo.ends };
      repaintRange(ctx); syncDateChip(key); REPAINT[key]?.(); closePickers(); },
  };
  PICKER_OPEN[id] = () => {
    const rail = $(id)?.querySelector('.drail'), cur = FL[key].dates;
    if (rail) rail.innerHTML = dateRailHtml([['', 'Any time'], ...(DATE_PRESETS[kind] || [])], cur?.mode === 'range' ? null : cur?.mode || '',
      m => `setDatePreset('${key}','${m}')`, cur?.mode === 'range');
  };
  return `<span class="fchip ${FL[key].dates ? 'on' : ''}" id="chip-${key}-dates">
    <span class="flab"><label for="fb-${id}">${DATE_NAME[kind] || 'Dates'}</label></span>
    <span class="fbox">${dateMenuHtml(id, dateLabel(FL[key].dates), ctx, DATE_NAME[kind] || 'Dates')}<button class="fx" onclick="setDatePreset('${key}','')" aria-label="Clear the dates">${I_X}</button></span>
  </span>`;
}

function setDatePreset(key, mode) {
  FL[key].dates = mode ? { mode } : null;
  syncDateChip(key);
  closePickers();
  REPAINT[key]?.();
}
/* the box has to say, at a glance, whether it is doing anything */

function syncDateChip(key) {
  const btn = $(`d-${key}`)?.querySelector('.pickbtn'), lbl = btn?.querySelector('.lbl');
  if (lbl) lbl.textContent = dateLabel(FL[key].dates);
  if (btn) btn.setAttribute('aria-label', `${$(`chip-${key}-dates`)?.querySelector('label')?.textContent}: ${dateLabel(FL[key].dates)}`);
  $(`chip-${key}-dates`)?.classList.toggle('on', !!FL[key].dates);
}
/* Does this row fall inside what the filter asked for? A flight is a period and overlaps; an
   upload is an instant and simply lands inside. */

function inDateFilter(d, row, kind) {
  if (!d) return true;
  const t = today();
  if (kind === 'added') {
    const day = dayAt(row.created_at);
    if (d.mode === 'range') return day >= d.starts && day <= d.ends;
    const back = { d7: 6, d30: 29, d90: 89 }[d.mode];
    return back === undefined ? true : day >= addDays(t, -back);
  }
  const { starts, ends } = row.flight || row;
  if (d.mode === 'range') return !(ends < d.starts || starts > d.ends);
  return d.mode === 'now' ? starts <= t && ends >= t
    : d.mode === 'soon' ? starts > t
    : d.mode === 'ended' ? ends < t : true;
}

/* THE LIST HEADER — Looker's filter bar (9 Dec 2026): the search, then one filter per field, each its
   name over a box saying what it holds, so the bar reads as a statement of what you are looking at. The
   ✕ on a box clears that one filter; Clear all appears only when something is set. */
const I_SEARCH = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.4"/><path d="m13.2 13.2-3-3"/></svg>';
const I_X = '<svg viewBox="0 0 10 10" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m1.5 1.5 7 7m0-7-7 7"/></svg>';

/* `cfg`: { hay(row), rows(), all?(), fields: [{ k, name, of(row), options?, label?(v), hides? }], dates? } */
function toolbarHtml(key, cfg) {
  LIST[key] = { fields: [], dates: FL_DATES[key], ...cfg };
  LIST[key].fields.forEach(f => fsel(key, f.k));
  return `<div class="tbar">
    <span class="tsearch">
      ${I_SEARCH}<input id="q-${key}" value="${esc(FL[key].q)}" autocomplete="off"
        placeholder="Search" oninput="setFilter('${key}','q',this.value)">
      <button class="tclear" id="qx-${key}" hidden tabindex="-1"
        onclick="$('q-${key}').value='';setFilter('${key}','q','');$('q-${key}').focus()" aria-label="Clear the search">${I_X}</button>
    </span>
    ${LIST[key].fields.map(f => filterHtml(`f-${key}-${f.k}`, {
      name: f.name,
      get: () => fsel(key, f.k),
      set: s => setFilter(key, f.k, s),
      options: () => fieldOptions(key, f),
      counts: () => fieldCounts(key, f),
    })).join('')}
    ${LIST[key].dates ? dateFilterHtml(key, LIST[key].dates) : ''}
    <button class="clearall" id="clear-${key}" hidden onclick="clearFilters('${key}')">Clear all</button>
    <span class="tcount"><span class="lcount" id="count-${key}"></span>
      <span class="pager" id="pager-${key}" hidden></span></span>
  </div>`;
}

/* A field takes { op, vals }; a bare value (an older caller, a test) means "is that one", '' any value. */
function setFilter(key, field, value) {
  FL[key][field] = field === 'q' || field === 'dates' ? value
    : typeof value === 'string' ? { op: 'is', vals: value ? [value] : [] }
    : Array.isArray(value) ? { op: 'is', vals: value } : value || ANY();
  PAGE[key] = 0;       // a new question starts at the top
  REPAINT[key]?.();   // paintCount keeps every stateful bit of the bar honest
}

/* Clear all, in place: the bar is painted once, so its search box is emptied by hand and every box is
   put right by the repaint's paintCount. */
function clearFilters(key) {
  freshFilters(key);
  const q = $(`q-${key}`);
  if (q) q.value = '';
  closePickers();
  REPAINT[key]?.();
}

// a list's filters back to nothing asked — the state only; the bar is put right by whoever paints next
function freshFilters(key) {
  const F = FL[key];
  F.q = ''; F.dates = null; F.cal = null;
  for (const k of Object.keys(F)) if (F[k]?.vals) F[k] = ANY();
  PAGE[key] = 0;
}

/* FILTERS IN THE ADDRESS (9 Dec 2026, UAT O9) — Looker's way: what a list is filtered by rides after
   its screen, so a reload, Back, or a link pasted into a ticket opens the list as it was seen. A filter
   is its field; `!=` is "is not"; values are joined by commas; the date is its period or a range.
     #creatives?status=needs+fix&adv=Freshfizz · #deals?status!=cancelled&flight=now
     #deal/ag_1006?q=news&flight=2026-12-01..2026-12-31                                          */
const encQ = v => encodeURIComponent(v).replace(/%20/g, '+');
const decQ = v => { try { return decodeURIComponent(v.replace(/\+/g, ' ')); } catch { return v; } };

function filterQuery(key) {
  const F = FL[key], out = [];
  if (!F) return '';
  if (F.q) out.push(`q=${encQ(F.q)}`);
  for (const [k, s] of Object.entries(F)) {
    if (s?.vals?.length) out.push(`${k}${s.op === 'not' ? '!' : ''}=${s.vals.map(encQ).join(',')}`);
  }
  const d = F.dates;
  if (d && FL_DATES[key]) out.push(`${FL_DATES[key]}=${d.mode === 'range' ? `${d.starts}..${d.ends}` : d.mode}`);
  return out.length ? `?${out.join('&')}` : '';
}

// the address is the filter: what it does not name is any value, and what this list has no field for is ignored
function filtersFromQuery(key, query) {
  const F = FL[key];
  if (!F) return;
  freshFilters(key);
  for (const part of (query || '').split('&')) {
    const at = part.indexOf('=');
    if (at < 1) continue;
    let k = decQ(part.slice(0, at));
    const raw = part.slice(at + 1), not = k.endsWith('!');
    if (not) k = k.slice(0, -1);
    if (k === 'q') F.q = decQ(raw);
    else if (k === FL_DATES[key]) F.dates = dateFromQuery(k, raw);
    else if (F[k]?.vals) {
      const vals = [...new Set(raw.split(',').map(decQ).filter(Boolean))];
      F[k] = { op: not && vals.length ? 'not' : 'is', vals };
    }
  }
}

function dateFromQuery(kind, raw) {
  const r = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(raw);
  if (r) return r[1] <= r[2] ? { mode: 'range', starts: r[1], ends: r[2] } : null;
  return (DATE_PRESETS[kind] || []).some(([m]) => m === raw) ? { mode: raw } : null;
}

/* THE PAGER — the Player Console's, and only once a list passes ten. It lives in the bar (painted
   once) and is toggled in place; the count beside it keeps saying what it is counting. */
const PAGE_SIZE = 10, PAGE = {};

function pageOf(key, rows) {
  const el = $(`pager-${key}`);
  if (!el) return rows;   // no bar, no pager: a short list shows whole
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const p = PAGE[key] = Math.min(PAGE[key] || 0, pages - 1);
  el.hidden = rows.length <= PAGE_SIZE;
  el.innerHTML = `<span class="pg-range">${p * PAGE_SIZE + 1}–${Math.min(rows.length, (p + 1) * PAGE_SIZE)}</span>
    <button class="pg-btn" ${p === 0 ? 'disabled' : ''} onclick="gotoPage('${key}',-1)">‹</button>
    <button class="pg-btn" ${p >= pages - 1 ? 'disabled' : ''} onclick="gotoPage('${key}',1)">›</button>`;
  return rows.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
}

function gotoPage(key, d) { PAGE[key] = (PAGE[key] || 0) + d; REPAINT[key]?.(); }

const NOUN = { deals: 'deal', creatives: 'creative', campaigns: 'campaign', book: 'campaign' };
function paintCount(key, shown, total) {
  const el = $(`count-${key}`);
  if (el) el.textContent = shown === total
    ? `${total} ${NOUN[key] || ''}${total === 1 ? '' : 's'}`
    : `${shown} of ${total}`;
  // the bar reflects its own state on every repaint — it is painted once and must not go stale
  const F = FL[key], fields = LIST[key]?.fields || [];
  const anyOn = !!(F.q || F.dates || fields.some(f => F[f.k]?.vals?.length));
  $(`count-${key}`)?.closest('.tbar')?.classList.toggle('filtered', anyOn);
  const clear = $(`clear-${key}`);
  if (clear) clear.hidden = !anyOn;
  const qx = $(`qx-${key}`);
  if (qx) qx.hidden = !F.q;
  fields.forEach(f => fltSync(`f-${key}-${f.k}`));
  syncDateChip(key);
  // an open filter's ticks and counts follow what the others now leave
  fields.forEach(f => { const id = `f-${key}-${f.k}`; if (PICKERS[id]?.open) fltPaint(id); });
  writeHash();   // and the address says what the list is filtered by (UAT O9)
}

// a status filter's values, in the order given, each said with a capital
const STATUS_OPTS = names => names.map(n => ({ value: n, label: n[0].toUpperCase() + n.slice(1) }));

/* ================= deals ================= */

const iso = (y, m, n) => `${y}-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}`;

/* TWO RANGE PICKERS, ONE CALENDAR. The campaign's flight and a deal's term are the same gesture —
   click a start, click an end, or jump to a tentpole — so they share the machinery; each context
   only says where its range lives and what completing a range should trigger. */

const AGD = { range: null, cal: null };   // the New-deal draft's dates

const ATD = { range: null, cal: null };   // a per-creative window inside its campaign's flight

const RANGE_CTX = {
  flight: {
    id: 'pkFlight',
    // a flight sits inside its deal (2 Dec 2026): days outside the deal are greyed where they sit
    min: () => (B.agreement?.starts > today() ? B.agreement.starts : today()),
    max: () => B.agreement?.ends || '9999-12-31',
    get: () => B.flight, set: v => { B.flight = v; },
    cal: () => B.cal, setCal: v => { B.cal = v; },
    // a day the pattern skips is crossed out right on the calendar — the answer where the question is
    skip: dt => B.t?.days?.length && dt >= B.flight.starts && dt <= B.flight.ends
      && !B.t.days.includes(dowOf(dt)),
    done() { paintDaysHint(); runAvailability(); },
    jump(mo) {
      B.flight = { starts: mo.starts, ends: mo.ends };
      B.cal = { month: mo.starts.slice(0, 7), pick: null };
      B.t.days = [];   // a festival window is every-day by nature
      paintCampaignSec(); runAvailability();
    },
  },
  deal: {
    id: 'pkDeal',
    get: () => AGD.range, set: v => { AGD.range = v; },
    cal: () => AGD.cal, setCal: v => { AGD.cal = v; },
    done() {},
    jump(mo) {
      AGD.range = { starts: mo.starts, ends: mo.ends };
      AGD.cal = { month: mo.starts.slice(0, 7), pick: null };
      repaintRange('deal');
    },
  },
};

function rangeCalHtml(ctx) {
  const c = RANGE_CTX[ctx], range = c.get() || {};
  /* A SINGLE DAY is the same calendar with one click instead of two (`single` contexts — an offer's
     last day, 30 Nov 2026). Still one control: the grid, the bounds and the months are this one. */
  const one = !!c.single;
  // open where the action is: the range's start, but never a month wholly in the past
  const startMonth = (range.starts || today()).slice(0, 7), nowMonth = today().slice(0, 7);
  const cal = c.cal() || { month: startMonth < nowMonth ? nowMonth : startMonth, pick: null };
  const [y, m] = cal.month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  /* Bounds belong to the context: a booking runs forward from today, a report looks back from
     today, a per-creative window sits inside its campaign's flight. Same calendar throughout. */
  const min = c.min ? c.min() : (c.past ? '0000-01-01' : today());
  const max = c.max ? c.max() : '9999-12-31';
  const from = one ? range.ends : (cal.pick || range.starts), to = one || cal.pick ? null : range.ends;
  const moDays = new Set((S.inv.moments || []).flatMap(mo => {
    const out = []; for (let d = mo.starts; d <= mo.ends; d = addDays(d, 1)) out.push(d); return out;
  }));
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let n = 1; n <= days; n++) {
    const dt = iso(y, m, n);
    const edge = dt === from || dt === to;
    const inR = from && to && dt > from && dt < to;
    const cls = [inR ? 'in' : '', edge ? 'edge' : '', dt === from && !to ? 'only' : dt === from ? 's' : dt === to ? 'e' : '',
      moDays.has(dt) ? 'moment' : '', c.skip?.(dt) ? 'skipday' : ''].filter(Boolean).join(' ');
    cells.push(`<button class="${cls}" ${dt < min || dt > max ? 'disabled' : ''} onclick="rangePick('${ctx}','${dt}')">${n}</button>`);
  }
  while (cells.length < 42) cells.push('<span></span>');   // always six rows, so the panel never resizes
  const label = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `<div class="calhead">
      <button onclick="rangeMonth('${ctx}',-1)" ${cal.month <= min.slice(0, 7) ? 'disabled' : ''}>‹</button>
      <span class="m">${esc(label)}</span>
      <button onclick="rangeMonth('${ctx}',1)" ${cal.month >= max.slice(0, 7) ? 'disabled' : ''}>›</button>
    </div>
    <div class="calgrid">${['M','T','W','T','F','S','S'].map(d => `<span class="dow">${d}</span>`).join('')}${cells.join('')}</div>
    <div class="calfoot">${one
      ? (range.ends ? `Last day ${fmtDate(range.ends)} · <button class="link" onclick="rangeClear('${ctx}')">No end date</button>` : 'Pick the last day')
      : cal.pick ? `${fmtDate(cal.pick)} — now pick the end`
      : range.starts ? `${fmtDate(range.starts)} – ${fmtDate(range.ends)}` : 'Pick the first day'}</div>`;
}

const flightCalHtml = () => rangeCalHtml('flight');

function momentRow(ctx = 'flight') {
  const up = (S.inv.moments || []).filter(mo => mo.ends >= today()).slice(0, 6);
  if (!up.length) return '';
  // a tentpole the deal doesn't cover is greyed where it sits, with the deal's dates as the reason
  const ag = ctx === 'flight' ? B.agreement : null;
  const outside = mo => ag && (mo.starts < ag.starts || mo.ends > ag.ends);
  return `<div class="moments"><span class="ml">Jump to</span>${up.map(mo => outside(mo)
    ? `<button class="mchip" disabled title="Outside the deal — it runs ${fmtDate(ag.starts)} – ${fmtDate(ag.ends)}">${mo.emoji} ${esc(mo.name)}</button>`
    : `<button class="mchip" onclick="rangeJump('${ctx}','${mo.id}')">${mo.emoji} ${esc(mo.name)}</button>`).join('')}</div>`;
}

function repaintRange(ctx) {
  const c = RANGE_CTX[ctx], root = $(c.id);
  if (!root) return;
  root.querySelector('.plist').innerHTML = rangeCalHtml(ctx);
  const range = c.get() || {};
  const lbl = root.querySelector('.pickbtn .lbl');
  // a context may keep its own word on the button (a column head's "Offer ends", 1 Dec 2026)
  if (lbl) lbl.textContent = c.label || (c.single ? (range.ends ? fmtDate(range.ends) : 'No end date')
    : `${fmtDate(range.starts)} – ${fmtDate(range.ends)}`);
}

function rangeClear(ctx) {
  const c = RANGE_CTX[ctx];
  c.clear?.();
  repaintRange(ctx);
  c.done();
}

function rangeMonth(ctx, d) {
  const c = RANGE_CTX[ctx];
  const cal = c.cal() || { month: (c.get()?.starts || today()).slice(0, 7), pick: null };
  const [y, m] = cal.month.split('-').map(Number);
  c.setCal({ ...cal, month: new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7) });
  repaintRange(ctx);
}

function rangePick(ctx, dt) {
  const c = RANGE_CTX[ctx];
  const cal = c.cal() || { month: dt.slice(0, 7), pick: null };
  let done = false;
  if (c.single) { c.set({ starts: dt, ends: dt }); c.setCal({ month: dt.slice(0, 7), pick: null }); done = true; }
  else if (!cal.pick || dt < cal.pick) { c.setCal({ ...cal, pick: dt }); }
  else { c.set({ starts: cal.pick, ends: dt }); c.setCal({ month: dt.slice(0, 7), pick: null }); done = true; }
  repaintRange(ctx);
  if (done) c.done();   // new dates mean a new answer, wherever this range lives
}

function rangeJump(ctx, id) {
  const mo = (S.inv.moments || []).find(x => x.id === id);
  if (mo) RANGE_CTX[ctx].jump(mo);
}

function pickerHtml(id, label, count, placeholder, optionsHtml, footer) {
  return `<div class="picker" id="${id}">
    <button class="pickbtn" onclick="togglePicker('${id}')" aria-haspopup="true" aria-expanded="false">
      <span class="lbl">${esc(label)}</span>
      ${count ? `<span class="cv">${count}</span>` : ''}
      <span class="ch">\u25be</span></button>
    <div class="pickpanel">
      ${placeholder ? `<div class="phead"><input class="psearch" id="q-${id}" placeholder="${esc(placeholder)}"
        oninput="filterPicker('${id}', this.value)" autocomplete="off"></div>` : ''}
      <div class="plist">${optionsHtml}</div>
      ${footer ? `<div class="pfoot">${footer}</div>` : ''}
    </div></div>`;
}

/* OUR OWN SELECT.
   A native dropdown is a different control on every operating system and cannot show a second line
   of explanation — so a choice list here is the same panel every other picker uses: searchable when
   long, the chosen one in accent (a box is for checklists only), and room for the note that says what
   an option means. */

const SEL = {}, SELOPTS = {}, SELCB = {};

function selectHtml(id, options, opts = {}) {
  SELOPTS[id] = options;
  SELCB[id] = opts.onPick || null;
  SEL[id] = opts.value !== undefined ? opts.value : (options[0]?.value ?? '');
  const cur = options.find(o => o.value === SEL[id]);
  const list = options.map(o => `<button class="opt ${o.value === SEL[id] ? 'on' : ''}" data-v="${esc(o.value)}"
      onclick="pickOption('${id}', this.dataset.v)">
      <span class="nm">${esc(o.label)}</span>
      ${o.note ? `<span class="kd">${esc(o.note)}</span>` : ''}</button>`).join('');
  // as a filter token: its NAME when idle, "Name · Value" when working — never "Any status"
  SELNAME[id] = opts.name || null;
  const label = opts.name
    ? (SEL[id] ? `${opts.name} · ${cur?.label || ''}` : opts.name)
    : (cur?.label || opts.placeholder || 'Choose…');
  return pickerHtml(id, label, 0,
    options.length > 8 ? (opts.search || 'Search…') : null, list);
}

const SELNAME = {};

const selValue = id => SEL[id];
/* `silent` is for code setting the value rather than a person clicking it: no panel to close,
   and the caller is already doing whatever the callback would have done. */

function pickOption(id, value, silent) {
  SEL[id] = value;
  const root = $(id);
  if (!root) return;
  root.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', b.dataset.v === value));
  const cur = (SELOPTS[id] || []).find(o => o.value === value);
  const lbl = root.querySelector('.pickbtn .lbl');
  if (lbl) lbl.textContent = SELNAME[id]
    ? (value ? `${SELNAME[id]} · ${cur?.label || ''}` : SELNAME[id])
    : (cur?.label || '');
  if (silent) return;
  togglePicker(id);
  root.querySelector('.pickbtn')?.focus({ preventScroll: true });   // the choice made, the keyboard is back on its menu
  SELCB[id]?.(value);
}

/* WHERE IT RUNS, as one statement rather than a stack of boxes.

   Every row is the same shape — a label on the left, the choices on the right — so the eye runs down
   one edge instead of hunting through nested cards. The property is a mark ON each feed rather than a
   row it lives under: most properties have one feed, and giving each its own row spent a line of the
   screen to say "Economic Times" once. */
