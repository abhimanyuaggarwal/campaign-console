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

function togglePicker(id) {
  const willOpen = !pickerState(id).open;
  Object.values(PICKERS).forEach(s => { s.open = false; });
  pickerState(id).open = willOpen;
  syncPickers();
  // opened: the search if it has one, else the chosen option (or the first), so arrows work at once
  if (willOpen) setTimeout(() => {
    positionPicker(id);
    const root = $(id);
    ($(`q-${id}`) || root?.querySelector('.plist .opt.on:not([disabled])') || root?.querySelector('.plist .opt:not([disabled]), .calgrid button:not([disabled])'))?.focus();
  }, 0);
}

/* The panel is fixed to the viewport, not to the page, so nothing can clip it. It flips above the
   button when there is no room below, and never grows past the edge of the screen. */

function positionPicker(id) {
  const root = $(id);
  if (!root || !PICKERS[id]?.open) return;
  const btn = root.querySelector('.pickbtn'), panel = root.querySelector('.pickpanel');
  if (!btn || !panel) return;
  const r = btn.getBoundingClientRect(), gap = 6, edge = 12;
  // the menu is the trigger's own width; a searchable list or a calendar states its own
  panel.style.minWidth = panel.querySelector('.calgrid, .phead') ? '' : Math.max(180, Math.round(r.width)) + 'px';
  const below = window.innerHeight - r.bottom - gap - edge;
  const above = r.top - gap - edge;
  // measure what the panel actually wants, then open on the side that holds it
  panel.style.maxHeight = 'none';
  const want = Math.min(panel.scrollHeight, Math.round(window.innerHeight * 0.72));
  const flip = below < want && above > below;
  panel.style.maxHeight = Math.max(160, Math.min(want, flip ? above : below)) + 'px';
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
  const opts = [...root.querySelectorAll('.opt')];
  opts.forEach(o => { o.hidden = !!q && !o.textContent.toLowerCase().includes(q); });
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
  const opts = [...root.querySelectorAll('.plist .opt:not([disabled])')].filter(o => !o.hidden);
  if (!opts.length) return;
  e.preventDefault();
  const i = opts.indexOf(document.activeElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1
    : e.key === 'ArrowDown' ? (i + 1) % opts.length : i <= 0 ? opts.length - 1 : i - 1;
  opts[next].focus();
});

/* ---------- router ---------- */

const FL = {
  deals: { q: '', status: '', dates: null, cal: null },
  creatives: { q: '', format: '', use: '', status: '', lang: '', dates: null, cal: null },
  campaigns: { q: '', status: '', dates: null, cal: null },   // the campaign list on a deal's page
  book: { q: '' },                                            // the Campaigns room
};

const hay = (...bits) => bits.filter(Boolean).join(' ').toLowerCase();

const matches = (q, s) => !q || s.includes(q.toLowerCase().trim());

const REPAINT = {};

/* THE DATE FILTER — one control, not two. The named periods a seller actually asks for sit in the
   footer of the very calendar that answers anything else, so "running now" and "that fortnight in
   September" are the same button. Presets differ by listing because the date means a different
   thing: a deal RUNS over a period, a creative was ADDED on a day. */

const DATE_PRESETS = {
  flight: [['now', 'Running now'], ['soon', 'Upcoming'], ['ended', 'Ended']],
  added: [['d7', 'Last 7 days'], ['d30', 'Last 30 days'], ['d90', 'Last 90 days']],
};

const dateLabel = d => !d ? 'Dates'
  : 'Dates · ' + (d.mode !== 'range'
    ? (DATE_PRESETS.flight.concat(DATE_PRESETS.added).find(p => p[0] === d.mode)?.[1] || '')
    : `${fmtDate(d.starts)} – ${fmtDate(d.ends)}`);

function dateFilterHtml(key, kind) {
  const ctx = `fl-${key}`;
  RANGE_CTX[ctx] = {
    id: `d-${key}`, past: true,
    get: () => FL[key].dates?.mode === 'range' ? FL[key].dates : { starts: today(), ends: today() },
    set: v => { FL[key].dates = { mode: 'range', ...v }; },
    cal: () => FL[key].cal, setCal: v => { FL[key].cal = v; },
    done() { syncDateChip(key); REPAINT[key]?.(); closePickers(); },
    jump(mo) { FL[key].dates = { mode: 'range', starts: mo.starts, ends: mo.ends };
      repaintRange(ctx); syncDateChip(key); REPAINT[key]?.(); closePickers(); },
  };
  const cur = FL[key].dates;
  const foot = `<div class="dpresets">
    ${(DATE_PRESETS[kind] || []).map(([m, label]) =>
      `<button class="dpreset ${cur?.mode === m ? 'on' : ''}" onclick="setDatePreset('${key}','${m}')">${label}</button>`).join('')}
    ${cur ? `<button class="dpreset clear" onclick="setDatePreset('${key}','')">Clear</button>` : ''}
  </div>`;
  return `<span class="fchip ${cur ? 'on' : ''}" id="chip-${key}-dates">${
    pickerHtml(`d-${key}`, dateLabel(cur), 0, null, rangeCalHtml(ctx), foot)}
    <button class="fx" onclick="setDatePreset('${key}','')" aria-label="Clear the dates">${I_X}</button>
  </span>`;
}

function setDatePreset(key, mode) {
  FL[key].dates = mode ? { mode } : null;
  syncDateChip(key);
  closePickers();
  REPAINT[key]?.();
}
/* the chip has to say, at a glance, whether it is doing anything */

function syncDateChip(key) {
  const lbl = $(`d-${key}`)?.querySelector('.pickbtn .lbl');
  if (lbl) lbl.textContent = dateLabel(FL[key].dates);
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

/* THE LIST HEADER. One control family — same height, same radius, real icons. A filter is a token:
   its NAME when idle, "Name · Value ✕" when working, so the bar reads as a sentence about what you
   are looking at. The ✕ clears that one filter; Clear all appears only when something is set. */
const I_SEARCH = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.4"/><path d="m13.2 13.2-3-3"/></svg>';
const I_X = '<svg viewBox="0 0 10 10" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m1.5 1.5 7 7m0-7-7 7"/></svg>';

function toolbarHtml(key, cfg) {
  return `<div class="tbar">
    <span class="tsearch">
      ${I_SEARCH}<input id="q-${key}" value="${esc(FL[key].q)}" autocomplete="off"
        placeholder="Search" oninput="setFilter('${key}','q',this.value)">
      <button class="tclear" id="qx-${key}" hidden tabindex="-1"
        onclick="$('q-${key}').value='';setFilter('${key}','q','');$('q-${key}').focus()" aria-label="Clear the search">${I_X}</button>
    </span>
    ${cfg.fields.map(f => `<span class="fchip ${FL[key][f.k] ? 'on' : ''}" id="chip-${key}-${f.k}">${
      selectHtml(`f-${key}-${f.k}`, f.options, { value: FL[key][f.k], name: f.name,
        onPick: v => setFilter(key, f.k, v) })}
      <button class="fx" onclick="pickOption('f-${key}-${f.k}','',true);setFilter('${key}','${f.k}','')" aria-label="Clear ${esc(f.name)}">${I_X}</button>
    </span>`).join('')}
    ${cfg.dates ? dateFilterHtml(key, cfg.dates) : ''}
    <button class="clearall" id="clear-${key}" hidden onclick="clearFilters('${key}')">Clear all</button>
    <span class="lcount" id="count-${key}"></span>
    <span class="pager" id="pager-${key}" hidden></span>
  </div>`;
}

function setFilter(key, field, value) {
  FL[key][field] = value;
  PAGE[key] = 0;       // a new question starts at the top
  REPAINT[key]?.();   // paintCount keeps every stateful bit of the bar honest
}

function clearFilters(key) {
  Object.assign(FL[key], { q: '', status: '', format: '', use: '', lang: '', dates: null, cal: null });
  PAGE[key] = 0;
  ({ deals: viewAgreements, creatives: viewCreatives, campaigns: viewAgreement })[key]?.();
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
  const anyOn = !!(FL[key].q || FL[key].status || FL[key].format || FL[key].use || FL[key].lang || FL[key].dates);
  el?.closest('.tbar')?.classList.toggle('filtered', anyOn);
  const clear = $(`clear-${key}`);
  if (clear) clear.hidden = !anyOn;
  const qx = $(`qx-${key}`);
  if (qx) qx.hidden = !FL[key].q;
  for (const k of ['status', 'format', 'use', 'lang']) $(`chip-${key}-${k}`)?.classList.toggle('on', !!FL[key][k]);
  $(`chip-${key}-dates`)?.classList.toggle('on', !!FL[key].dates);
}

const STATUS_OPTS = names => [{ value: '', label: 'Any status' },
  ...names.map(n => ({ value: n, label: n[0].toUpperCase() + n.slice(1) }))];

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
      : cal.pick ? `${fmtDate(cal.pick)} — now pick the end` : `${fmtDate(range.starts)} – ${fmtDate(range.ends)}`}</div>`;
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
