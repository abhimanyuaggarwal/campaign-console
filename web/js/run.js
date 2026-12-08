/* ═════ run.js — how a campaign runs, drawn ONCE for both places it is set. ═════

   8 Dec 2026 (walkthrough, user call "fix all of them"): the campaign page and the editor showed the
   same settings in two shapes — "Delivery" meaning the schedule in one and the counts in the other,
   "30 seconds" against "30 s", 1st/2nd and ‹ › against A/B and ↑↓, a Frequency line against a
   timeline — and the history said it a third way. Now both draw these pieces, with these words:
     · the rotation (a segmented control, greyed where it would be refused) and a carousel's Each for;
     · one row per creative — letter, picture, name, its facts, its weight, ↑↓, its links;
     · On screen — First at · On screen · Repeats every · Motion · On cue · Position;
     · the 30-minute view, drawn from those numbers;
     · a weight typed on its row, and a creative's limits in one sheet.
   Each place passes `h`, the NAMES of its own acts (inline handlers need names):
     h.rotate(id) · h.dial(k, v) · h.move(id, dir) · h.weight(id, n | null) · h.show(id) · h.acts(a, ended)
   The campaign page saves each act at once; the editor keeps it until Save changes.            */

const LETTER = i => String.fromCharCode(65 + i);
const isOverlay = c => (S.formats || []).find(f => f.id === c.format)?.slot !== 'preroll';
const turnsIn = e => Math.max(1, Math.floor(e.hold_s / e.flip_s));
// the offered choices, plus a value the campaign was set to that is not among them
const withCurrent = (options, v) => (v == null || options.includes(v) ? options : [...options, v].sort((a, b) => a - b));
// seconds as every control says them: 15 s · 5 min · 1 min 30 s
const secShort = v => (v % 60 === 0 && v >= 60 ? `${v / 60} min` : v > 60 ? `${Math.floor(v / 60)} min ${v % 60} s` : `${v} s`);
const clockAt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const handler = v => (typeof v === 'string' ? `'${v}'` : v);   // a value as it reads inside onclick="…"

/* ---------- the rotation ---------- */

// a carousel needs two turns in one showing; when none fits the hold it is greyed where it sits — the
// server refuses the same (CAROUSEL_TOO_SHORT)
function carouselWhy(c) {
  const spec = (S.exposure || {})[c.format]?.flip_s, hold = c.exposure?.hold_s || 0;
  return spec && !spec.options.some(v => v * 2 <= hold) ? `On screen ${secShort(hold)} is too short for two turns` : '';
}

function rotationHtml(c, list, ended, h) {
  const rots = (S.rotations || []).filter(r => !r.overlay_only || isOverlay(c));
  const name = rots.find(r => r.id === c.rotation)?.name || '';
  if (ended) return list.length > 1 ? `<span class="smallnote">${esc(name)}</span>` : '';
  const few = list.length < 2;
  const why = r => (few ? 'Add a second creative to rotate' : r.id === 'carousel' ? carouselWhy(c) : '');
  const seg = `<div class="seg small cp-rotseg" role="group" aria-label="Rotation">${rots.map(r => `<button
      class="${c.rotation === r.id && !few ? 'on' : ''}" ${why(r) ? `disabled title="${esc(why(r))}"` : `onclick="${h.rotate}('${r.id}')"`}>${esc(r.name)}</button>`).join('')}</div>`;
  const spec = (S.exposure || {})[c.format]?.flip_s;
  const flip = c.rotation === 'carousel' && !few && spec ? `<span class="cp-flip"><span class="k">Each for</span>${dialPickerHtml(c, 'flip_s', h,
    { why: v => (v * 2 > c.exposure.hold_s ? `On screen ${secShort(c.exposure.hold_s)} fits one ${secShort(v)} turn` : '') })}</span>` : '';
  return `${seg}${flip}`;
}

// a carousel keeps its turn when two fit the hold, else takes the longest that does
function carouselExposure(c) {
  const e = c.exposure, spec = (S.exposure || {})[c.format]?.flip_s;
  if (!e || !spec || e.flip_s * 2 <= e.hold_s) return null;
  const fit = spec.options.filter(x => x * 2 <= e.hold_s).at(-1);
  return fit ? { ...e, flip_s: fit } : null;
}

/* ---------- one row per creative ----------
   Its name and, only when it is not simply ready, its state; then the facts that bound it — where and
   when it is limited to, a version waiting, its offer's last day. An offer that ends before the flight
   is named in the warning colour: it is the room's "runs out". The rotation's controls sit on the row
   it orders: the letter (the 30-minute view names it), the weight that is the button which edits it,
   ↑↓ for a sequence or a carousel. */
function creativeRowHtml(c, a, i, { many, shares, ended, sel, count }, h) {
  const f = a.file;
  const early = !ended && f.status === 'ready' && f.ends_on && f.ends_on < c.flight.ends;
  const facts = [
    a.properties?.length ? `Only ${listNames('properties', a.properties)}` : '',
    a.platforms?.length ? `Only ${a.platforms.map(p => invName('platforms', p)).join(', ')}` : '',
    a.starts && a.ends ? `${fmtDate(a.starts)} – ${fmtDate(a.ends)}` : '',
    f.pending ? `Version ${f.pending.version} waiting` : '',
    f.ends_on && !early && f.status !== 'ended' ? `Until ${fmtDate(f.ends_on)}` : '',
  ].filter(Boolean);
  return `<div class="cp-row ${sel ? 'on' : ''}" data-id="${a.creative_id}"
      ${many ? `onclick="${h.show}('${a.creative_id}')"` : ''}>
    ${many ? `<span class="cp-let" aria-label="Creative ${LETTER(i)}">${LETTER(i)}</span>` : ''}
    ${thumb(f, 56)}
    <div class="cp-body">
      <div class="cp-line"><b class="cp-name ell">${esc(f.name)}</b>${f.status !== 'ready' ? statusPill(f.status) : ''}</div>
      ${early ? `<div class="cp-warn">Ends ${fmtDate(f.ends_on)} · flight to ${fmtDate(c.flight.ends)}</div>` : ''}
      ${facts.length ? `<div class="smallnote ell">${esc(facts.join(' · '))}</div>` : ''}
    </div>
    ${shares ? `<span class="cp-share" onclick="event.stopPropagation()">${ended ? `${shares[a.creative_id]}%`
      : `<button class="cp-sharebtn" id="sh-${a.creative_id}" title="Its weight — click to change"
          onclick="weightEdit('${a.creative_id}',${shares[a.creative_id]},'${h.weight}')">${shares[a.creative_id]}%</button>`}</span>` : ''}
    ${many && !ended && (c.rotation === 'order' || c.rotation === 'carousel') ? `<span class="cp-move" onclick="event.stopPropagation()">
      <button aria-label="Earlier" ${i ? `onclick="${h.move}('${a.creative_id}',-1)"` : 'disabled'}>↑</button>
      <button aria-label="Later" ${i < count - 1 ? `onclick="${h.move}('${a.creative_id}',1)"` : 'disabled'}>↓</button></span>` : ''}
    <div class="cp-act" onclick="event.stopPropagation()">${h.acts(a, ended)}</div>
  </div>`;
}

/* A weight is edited where it is read: the percentage turns into a field; Enter keeps it, Escape puts
   it back (the place's handler is told null). The others share what is left (shareMap). */
function weightEdit(id, now, save) {
  const b = $(`sh-${id}`);
  if (!b) return;
  b.outerHTML = `<input class="cp-sharein" id="si-${id}" type="number" min="1" max="99" value="${now}" aria-label="Weight, %"
    onkeydown="if(event.key==='Enter'){event.preventDefault();this.onblur=null;${save}('${id}',this.value)}else if(event.key==='Escape'){this.onblur=null;${save}('${id}',null)}"
    onblur="${save}('${id}',this.value)">`;
  const inp = $(`si-${id}`);
  inp.focus(); inp.select();
}
// one rule for both places: 1–99 %, and the set weights never past 100
function weightRefusal(list, id, n) {
  if (!(n >= 1 && n <= 99)) return 'A weight is 1–99%';
  const total = list.reduce((t, a) => t + (a.creative_id === id ? n : a.share > 0 ? a.share : 0), 0);
  return total > 100 ? 'Weights come to more than 100% — lower another first' : '';
}

/* ---------- on screen ----------
   When it first shows, how long it stays, how often it comes back, whether live ops may also show it on
   cue, and where the player draws it — the same controls, the same words, wherever they are set. */
const DIAL_SHOW = { first_at_s: secShort, hold_s: secShort, gap_s: secShort, flip_s: secShort };

// a number dial: the offered values, and Custom for one nobody thought to offer (inside its bounds)
function dialPickerHtml(c, k, h, { why } = {}) {
  const sp = (S.exposure || {})[c.format]?.[k], v = c.exposure[k], w = DIAL_SHOW[k];
  return pickerHtml(`os-${k}`, w(v), 0, null,
    withCurrent(sp.options, v).map(o => {
      const no = why?.(o);
      return `<button class="opt ${o === v ? 'on' : ''}" data-v="${o}" ${no ? `disabled title="${esc(no)}"`
        : `onclick="closePickers();${h.dial}('${k}',${o})"`}><span class="nm">${esc(w(o))}</span></button>`;
    }).join(''),
    sp.min != null ? `<div class="custom"><label>Custom</label>
      <input type="number" id="cu-${k}" min="${sp.min}" max="${sp.max}" value="${v}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();${h.dial}('${k}',Number(this.value))}">
      <span class="u">s</span>
      <button class="btn ghost small" onclick="${h.dial}('${k}',Number($('cu-${k}').value))">Set</button></div>` : '');
}

// a typed number is kept inside the dial's bounds, and says so when it was moved
function clampDial(format, k, v) {
  const sp = (S.exposure || {})[format]?.[k];
  if (typeof v !== 'number' || !sp || sp.min == null) return v;
  const n = Math.round(v);
  if (!Number.isFinite(n)) return null;
  const out = Math.min(sp.max, Math.max(sp.min, n));
  if (out !== n) toast(`${secShort(sp.min)} – ${secShort(sp.max)} only`, true);
  return out;
}

function onScreenDialsHtml(c, ended, h) {
  const spec = (S.exposure || {})[c.format], e = c.exposure;
  if (!spec || !e) return '';
  const dial = (k, label) => `<div class="os-dial"><span class="k">${label}</span>${ended
    ? `<b>${esc(DIAL_SHOW[k](e[k]))}</b>` : dialPickerHtml(c, k, h)}</div>`;
  const seg = (k, label, opts) => `<div class="os-dial"><span class="k">${label}</span>${ended
    ? `<b>${esc(opts.find(([v]) => v === e[k])?.[1] || '')}</b>`
    : `<div class="seg small">${opts.map(([v, w]) => `<button class="${e[k] === v ? 'on' : ''}"
        onclick="${h.dial}('${k}',${handler(v)})">${esc(w)}</button>`).join('')}</div>`}</div>`;
  const lay = (S.formats || []).find(f => f.id === c.format)?.layout;
  return `<div class="os-dials">
      ${dial('first_at_s', 'First at')}
      ${dial('hold_s', 'On screen')}
      ${dial('gap_s', 'Repeats every')}
      ${spec.motion ? seg('motion', 'Motion', [['crawl', 'Crawl'], ['flip', 'Flip']]) : ''}
      ${spec.on_cue ? seg('on_cue', 'On cue', [[false, 'Timed only'], [true, 'Also on cue']]) : ''}
      ${lay ? `<div class="os-dial"><span class="k">Position</span><b>${esc(lay.name)}</b></div>` : ''}
    </div>`;
}

/* THE 30-MINUTE VIEW — each showing at its second, carrying the creatives the rotation puts there.
   Arithmetic from the settings, never a count. */
function timelineHtml(c, list) {
  const e = c.exposure, VIEW = 1800, n = list.length;
  const times = [];
  for (let t = e.first_at_s; t < VIEW && times.length < 60; t += e.gap_s) times.push(t);
  if (!times.length) return '<div class="smallnote">Never inside a 30-minute view</div>';
  const turns = turnsIn(e);
  const letters = n > 3 ? [`${LETTER(0)}–${LETTER(n - 1)}`] : list.map((_, i) => LETTER(i));
  // what showing k carries, by letter: the rule, drawn — a draw afresh is shown as the choice it is
  const carries = k => (n < 2 ? [n ? 'A' : '—']
    : c.rotation === 'order' ? [LETTER(k % n)]
    : c.rotation === 'carousel' ? Array.from({ length: turns }, (_, i) => LETTER((k * turns + i) % n))
    : [letters.join('/')]);
  const dense = times.length > 12 || n < 2;   // many showings, or one creative: the marks need no letters
  const sm = c.rotation === 'share' && n > 1 ? shareMap(list).map : null;
  const rule = n < 2 ? ''
    : c.rotation === 'order' ? 'in turn, then round again'
    : c.rotation === 'carousel' ? `${turns} turns of ${secShort(e.flip_s)} in each`
    : c.rotation === 'share' ? `drawn afresh · ${list.map((a, i) => `${LETTER(i)} ${sm[a.creative_id]}%`).join(' · ')}`
    : 'drawn afresh each showing';
  return `<div class="tline ${dense ? 'dense' : ''}" aria-label="A 30-minute view">
      <div class="tl-track">${times.map((t, k) => `<span class="tl-mark" style="left:calc(8px + (100% - 16px) * ${(t / VIEW).toFixed(4)})"
          title="${clockAt(t)} — on screen ${secShort(e.hold_s)}">${dense ? '' : carries(k).map(x => `<i>${x}</i>`).join('')}</span>`).join('')}</div>
      <div class="tl-axis"><span>0:00</span><span>10:00</span><span>20:00</span><span>30:00</span></div>
    </div>
    <div class="smallnote tl-foot">${times.length === 1 ? 'Once' : `${times.length} showings`} in a 30-minute view${rule ? ` · ${esc(rule)}` : ''}</div>`;
}

/* ---------- a creative's limits ----------
   Only on some properties, some screens, some days of the flight — the three that vary in practice.
   One sheet for both places (it used to open only from a weight's ✎, so only Weighted could reach it).
   `ctx`: { name, flight, format, onDone(next) }. */
const LIM = { a: null, ctx: null };

function limitsSheet(a, ctx) {
  LIM.a = { ...a, properties: [...(a.properties || [])], platforms: [...(a.platforms || [])] };
  LIM.ctx = ctx;
  ATD.range = a.starts && a.ends ? { starts: a.starts, ends: a.ends } : null;
  ATD.cal = null;
  paintLimits();
}

function paintLimits() {
  const a = LIM.a, ctx = LIM.ctx, f = (S.formats || []).find(x => x.id === ctx.format) || {};
  RANGE_CTX.attach = {
    id: 'pkAttach', min: () => ctx.flight.starts, max: () => ctx.flight.ends,
    get: () => ATD.range || ctx.flight,
    set: v => { ATD.range = v; },
    cal: () => ATD.cal, setCal: v => { ATD.cal = v; },
    done() { closePickers(); }, jump() {},
  };
  openSheet(`
    <div class="sh"><h2>${esc(ctx.name)}</h2><button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      <div class="field"><label>Only on these properties</label>
        <div class="chips">${S.inv.properties.filter(p => !ctx.properties?.length || ctx.properties.includes(p.id)).map(p => `
          <button class="chip ${a.properties.includes(p.id) ? 'on' : ''}" onclick="limToggle('properties','${p.id}')">${esc(p.name)}</button>`).join('')}</div>
        <span class="hint">None picked: everywhere the campaign runs</span></div>
      <div class="field"><label>Only on these screens</label>
        <div class="chips">${S.inv.platforms.filter(p => (f.platforms || []).includes(p.id)).map(p => `
          <button class="chip ${a.platforms.includes(p.id) ? 'on' : ''}" onclick="limToggle('platforms','${p.id}')">${esc(p.name)}</button>`).join('')}</div></div>
      <div class="field"><label>Only between</label>
        ${pickerHtml('pkAttach', ATD.range ? `${fmtDate(ATD.range.starts)} – ${fmtDate(ATD.range.ends)}` : 'The whole flight',
          0, null, rangeCalHtml('attach'),
          `<div class="dpresets"><button class="dpreset ${ATD.range ? '' : 'on'}" onclick="ATD.range=null;repaintRange('attach');closePickers();">The whole flight</button></div>`)}</div>
    </div>
    <div class="sf"><button class="btn ghost" onclick="closeSheet()">Cancel</button>
      <button class="btn" onclick="limDone()">Done</button></div>`);
}

function limToggle(key, v) { toggleIn(LIM.a[key], v); paintLimits(); }

function limDone() {
  const next = { ...LIM.a, starts: ATD.range?.starts || null, ends: ATD.range?.ends || null };
  closeSheet();
  LIM.ctx.onDone(next);
}
