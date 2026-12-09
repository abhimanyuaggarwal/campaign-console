/* ═════ run.js — how a campaign runs, drawn ONCE for both places it is set. ═════

   8 Dec 2026 (walkthrough, user call "fix all of them"): the campaign page and the editor showed the
   same settings in two shapes — "Delivery" meaning the schedule in one and the counts in the other,
   "30 seconds" against "30 s", 1st/2nd and ‹ › against A/B and ↑↓, a Frequency line against a
   timeline — and the history said it a third way. Now both draw these pieces, with these words:
     · the rotation (a segmented control, greyed where it would be refused) and a carousel's Each for;
     · one row per creative — letter, picture, name, its facts, its weight, ↑↓, its links;
     · the Schedule — First at · On screen · Repeats every · Motion · On cue · Position;
     · the 30-minute view, drawn from those numbers;
     · a weight typed on its row (the others share the rest), and a creative's limits in one sheet;
     · the words a change is said in, for the editor's list — the server's history says the same.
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
  // the reason a choice is greyed, in words beside it (not only on hover)
  const cw = few ? '' : carouselWhy(c);
  const line = few ? 'Add a second creative to rotate' : cw && c.rotation !== 'carousel' ? `No carousel — ${cw.charAt(0).toLowerCase()}${cw.slice(1)}` : '';
  return `${seg}${flip}${line ? `<span class="cp-why">${esc(line)}</span>` : ''}`;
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
   it back (the place's handler is told null). The others then share what is left (reweigh). */
function weightEdit(id, now, save) {
  const b = $(`sh-${id}`);
  if (!b) return;
  b.outerHTML = `<input class="cp-sharein" id="si-${id}" type="number" min="1" max="99" value="${now}" aria-label="Weight, %"
    onkeydown="if(event.key==='Enter'){event.preventDefault();this.onblur=null;${save}('${id}',this.value)}else if(event.key==='Escape'){this.onblur=null;${save}('${id}',null)}"
    onblur="${save}('${id}',this.value)">`;
  const inp = $(`si-${id}`);
  inp.focus(); inp.select();
}
/* THE WEIGHT YOU TYPE WINS (walkthrough, 8 Dec 2026: with A at 70%, typing 50% on B was refused until A
   was lowered first). The others share what is left in the proportions they had, each keeping at
   least 1%, and the weights always come to 100. One rule for both places.
   → { list } with every share set, or { why } when the number cannot be a weight here. */
function reweigh(list, id, n) {
  const others = list.filter(a => a.creative_id !== id);
  const max = 100 - others.length;
  if (!(n >= 1 && n <= max)) return { why: `A weight is 1–${max}%${others.length > 1 ? ` with ${list.length} creatives` : ''}` };
  const now = shareMap(list).map;
  const got = spread(others.map(a => [a.creative_id, now[a.creative_id] || 0]), 100 - n);
  return { list: list.map(a => ({ ...a, share: a.creative_id === id ? n : got[a.creative_id] })) };
}

// whole percentages, at least 1 each, coming to `total`: in proportion to `weights` ([[id, w]]), what
// rounding leaves over handed out by the largest remainder and taken back from the largest
function spread(weights, total) {
  const sum = weights.reduce((t, [, w]) => t + w, 0);
  const parts = weights.map(([id, w]) => {
    const v = sum ? (total * w) / sum : total / weights.length;
    return { id, v, f: Math.max(1, Math.floor(v)) };
  });
  if (!parts.length) return {};
  let left = total - parts.reduce((t, p) => t + p.f, 0);
  const byRemainder = [...parts].sort((p, q) => (q.v - Math.floor(q.v)) - (p.v - Math.floor(p.v)));
  for (let i = 0; left > 0; i++, left--) byRemainder[i % byRemainder.length].f++;
  while (left < 0) { parts.reduce((m, p) => (p.f > m.f ? p : m)).f--; left++; }
  return Object.fromEntries(parts.map(p => [p.id, p.f]));
}

/* Set weights keep coming to 100 when the list changes: what was added takes an even share and the rest
   keep their proportions; after a removal the rest are scaled back up. A list on even shares is left
   alone (no weight was ever set). `added` = the ids just put on. */
function fitShares(list, added = []) {
  if (list.length < 2) return list.map(a => ({ ...a, share: null }));   // one creative has no weight
  const old = list.filter(a => !added.includes(a.creative_id));
  if (!old.some(a => a.share > 0)) return list;
  const now = shareMap(old).map;
  const each = added.length ? Math.max(1, Math.floor(100 / list.length)) : 0;
  const got = { ...spread(old.map(a => [a.creative_id, now[a.creative_id] || 0]), 100 - each * added.length),
    ...Object.fromEntries(added.map(id => [id, each])) };
  return list.map(a => ({ ...a, share: got[a.creative_id] }));
}

/* What the player under the rows is showing — named, so the highlighted row reads as "the one in the
   preview", not "the one that is running" (walkthrough, 8 Dec 2026). Only with two or more. */
const previewCapHtml = (list, id) => {
  const i = list.findIndex(a => a.creative_id === id);
  return list.length > 1 && i >= 0
    ? `<span class="k">Preview</span><span class="cp-let">${LETTER(i)}</span><span class="ell">${esc(list[i].file?.name || '')}</span>` : '';
};

/* ---------- the schedule ----------
   When it first shows, how long it stays on screen, how often it comes back, whether live ops may also
   show it on cue, and where the player draws it — the same controls, the same words, wherever they are
   set. The card is "Schedule" (walkthrough, 8 Dec 2026: a card called On screen held a control called
   On screen); each control keeps its own name. */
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

// a typed number is kept inside the dial's bounds, and says so when it was moved; on a carousel with two
// or more creatives the hold's floor is two turns (9 Dec 2026 UAT, O7 — the menu greyed, the Custom field could not)
function clampDial(c, k, v, many) {
  const sp = (S.exposure || {})[c.format]?.[k];
  if (typeof v !== 'number' || !sp || sp.min == null) return v;
  const n = Math.round(v);
  if (!Number.isFinite(n)) return null;
  const turns = k === 'hold_s' && many && c.rotation === 'carousel' && c.exposure?.flip_s ? c.exposure.flip_s * 2 : 0;
  const lo = Math.max(sp.min, turns);
  const out = Math.min(sp.max, Math.max(lo, n));
  // `said`: why it was moved, for the receipt of a save that follows (the page saves at once)
  clampDial.said = out === n ? '' : turns && n < turns ? `Each for ${secShort(c.exposure.flip_s)} needs ${secShort(turns)} or more` : `${secShort(sp.min)} – ${secShort(sp.max)} only`;
  if (clampDial.said) toast(clampDial.said, true);
  return out;
}

/* `cue` (the campaign page, on a live overlay): { act, why, air } — Show now rides the On cue control it
   depends on, its reason under it, and what is on air beneath (9 Dec 2026: one place, not a card head) */
function onScreenDialsHtml(c, ended, h, { cue, many } = {}) {
  const spec = (S.exposure || {})[c.format], e = c.exposure;
  if (!spec || !e) return '';
  // a carousel's two turns must fit the hold: the holds that cannot take them are greyed where they sit,
  // as the Each for choices that will not fit are (9 Dec 2026 UAT: On screen 5 s was refused after the click)
  const holdWhy = many && c.rotation === 'carousel' && e.flip_s
    ? v => (v < e.flip_s * 2 ? `Each for ${secShort(e.flip_s)} needs ${secShort(e.flip_s * 2)} or more` : '') : null;
  const dial = (k, label, why) => `<div class="os-dial"><span class="k">${label}</span>${ended
    ? `<b>${esc(DIAL_SHOW[k](e[k]))}</b>` : dialPickerHtml(c, k, h, why ? { why } : {})}</div>`;
  // `why(v)`: the reason a choice is refused here, greyed where it sits and said under the control;
  // `extra`: an act that rides beside the control, with its own reason and what it put on air
  const seg = (k, label, opts, why, extra) => {
    const no = why ? opts.map(([v]) => why(v)).find(Boolean) : '';
    const ctl = ended
      ? `<b>${esc(opts.find(([v]) => v === e[k])?.[1] || '')}</b>`
      : `<div class="seg small">${opts.map(([v, w]) => `<button class="${e[k] === v ? 'on' : ''}"
          ${why?.(v) ? `disabled title="${esc(why(v))}"` : `onclick="${h.dial}('${k}',${handler(v)})"`}>${esc(w)}</button>`).join('')}</div>`;
    const say = !ended && (no || extra?.why);
    return `<div class="os-dial"><span class="k">${label}</span>${extra?.act && !ended ? `<div class="os-ctl">${ctl}${extra.act}</div>` : ctl}${
      say ? `<span class="cp-why">${esc(say)}</span>` : ''}${!ended && extra?.air ? extra.air : ''}</div>`;
  };
  if (!isOverlay(c)) return breaksDialsHtml(c, ended, seg);
  return `<div class="os-dials">
      ${dial('first_at_s', 'First at')}
      ${dial('hold_s', 'On screen', holdWhy)}
      ${dial('gap_s', 'Repeats every')}
      ${spec.motion ? seg('motion', 'Motion', [['crawl', 'Crawl'], ['flip', 'Flip']]) : ''}
      ${spec.direction ? seg('direction', 'Direction', [['rtl', 'Right to left'], ['ltr', 'Left to right']],
        () => (e.motion === 'flip' ? 'Only a crawl has a direction' : '')) : ''}
      ${spec.on_cue ? seg('on_cue', 'On cue', [[false, 'Timed only'], [true, 'Also on cue']], null, cue) : ''}
    </div>`;
}

/* A SPOT'S BREAKS (9 Dec 2026, user call): no clock — it plays when the stream gives it a moment. Pre-roll
   is the fact; mid-roll and post-roll are the campaign's choice, taken only on the stream's own markers;
   post-roll greys out where the campaign is not bought on Special Live (the one kind of live that ends);
   Skippable is the campaign's — not skippable by house default, after 5 s when it is. */
function breaksDialsHtml(c, ended, seg) {
  const breaks = S.breaks || [];
  const streams = c.targeting?.streams || [];
  const pre = breaks.find(b => b.id === 'preroll');
  const why = b => v => (v && b.streams && !b.streams.some(s => streams.includes(s)) ? 'Only Special Live ends' : '');
  return `<div class="os-dials breaks">
      ${pre ? `<div class="os-dial"><span class="k">${esc(pre.name)}</span><b>${esc(pre.when)}</b></div>` : ''}
      ${breaks.filter(b => b.dial).map(b => seg(b.dial, b.name, [[false, 'No'], [true, b.when]], why(b))).join('')}
      ${seg('skip_after_s', 'Skippable', [[0, 'Not skippable'], [5, 'After 5 s']])}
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
  // what showing k carries, by letter: the rule, drawn — a weighted or even draw is shown as the choice it is
  const carries = k => (n < 2 ? [n ? 'A' : '—']
    : c.rotation === 'order' ? [LETTER(k % n)]
    : c.rotation === 'carousel' ? Array.from({ length: turns }, (_, i) => LETTER((k * turns + i) % n))
    : [letters.join('/')]);
  const dense = times.length > 12 || n < 2;   // many showings, or one creative: the marks need no letters
  const sm = c.rotation === 'share' && n > 1 ? shareMap(list).map : null;
  const rule = n < 2 ? ''
    : c.rotation === 'order' ? 'in turn, then round again'
    : c.rotation === 'carousel' ? `${turns} turns of ${secShort(e.flip_s)} in each`
    : c.rotation === 'share' ? list.map((a, i) => `${LETTER(i)} ${sm[a.creative_id]}%`).join(' · ')
    : `${Math.round(100 / n)}% each`;
  return `<div class="tline ${dense ? 'dense' : ''}" aria-label="A 30-minute view">
      <div class="tl-track">${times.map((t, k) => `<span class="tl-mark" style="left:calc(8px + (100% - 16px) * ${(t / VIEW).toFixed(4)})"
          title="${clockAt(t)} — on screen ${secShort(e.hold_s)}">${dense ? '' : carries(k).map(x => `<i>${x}</i>`).join('')}</span>`).join('')}</div>
      <div class="tl-axis"><span>0:00</span><span>10:00</span><span>20:00</span><span>30:00</span></div>
    </div>
    <div class="smallnote tl-foot">${times.length === 1 ? 'Once' : `${times.length} showings`} in a 30-minute view${rule ? ` · ${esc(rule)}` : ''}</div>`;
}

/* ---------- THE RUN, IN ONE FLOW ----------
   9 Dec 2026, user call: "the configurations — even, weighted, sequential, carousel — and the schedule are
   disjointed; too difficult to see the flow and the connection". They were two cards with the player
   between them: the rotation on the Creatives head, a carousel's turn beside it, the clock on a Schedule
   card, the 30-minute view that joins them all at the very bottom. Now ONE card, read in the order the
   viewer meets it — a step's name on the left, its controls on the right, the same grammar as Terms:
     CREATIVES      what shows — the rows (letter, picture, name, weight, ↑↓, acts), then + Add creative
     ROTATION       how they take turns — the four, greyed with the reason in words; a carousel's Each for
     SCHEDULE       when — First at · On screen · Repeats every · On cue (Show now rides it on the page),
                    and the 30-minute view drawn right under the dials that draw it (a spot: BREAKS)
     IN THE PLAYER  where it lands — the position, and the page's player showing the row you pick
   `opts`: add (the act's name) · addId · sel (the row previewed) · under (html after the rows) ·
           cue (the page's Show now) · scheduleId (an id on the schedule step) · player (that step's html) */
function runFlowHtml(c, list, ended, h, { add, addId, sel, under = '', cue, scheduleId, player } = {}) {
  const n = list.length, many = n > 1;
  const shares = many && c.rotation === 'share' ? shareMap(list).map : null;
  const step = (label, body, cls = '', id = '') => `<div class="fk ${cls}"><span class="eyebrow">${label}</span></div>
    <div class="fv ${cls}"${id ? ` id="${id}"` : ''}>${body}</div>`;
  const rows = n ? `<div class="cp-rows ${many ? 'many' : ''}">${list.map((a, i) => creativeRowHtml(c, a, i,
        { many, shares, ended, sel: a.creative_id === sel, count: n }, h)).join('')}</div>
      ${!ended && add ? `<button class="link run-add" ${addId ? `id="${addId}"` : ''} onclick="${add}">＋ Add creative</button>` : ''}${under}`
    : `<div class="cp-none"><b>No creative</b>${!ended && add ? `<button class="btn" ${addId ? `id="${addId}"` : ''} onclick="${add}">Add creative</button>` : ''}</div>${under}`;
  const rot = n ? rotationHtml(c, list, ended, h) : '';
  return `<div class="run">
    ${step(`Creatives${n ? ` · ${n}` : ''}`, rows)}
    ${rot ? step('Rotation', `<div class="run-line">${rot}</div>`, 'mid') : ''}
    ${c.exposure ? step(isOverlay(c) ? 'Schedule' : 'Breaks', scheduleStepHtml(c, list, ended, h, cue), 'sched', scheduleId) : ''}
    ${player ? step('In the player', player, 'last') : ''}
  </div>`;
}
// the schedule step on its own — the page repaints just this when a cue it put on air ends
function scheduleStepHtml(c, list, ended, h, cue) {
  return `${onScreenDialsHtml(c, ended, h, { cue, many: list.length > 1 })}${isOverlay(c) ? timelineHtml(c, list) : ''}`;
}

/* ---------- a creative's limits ----------
   Only on some properties, some screens, some days of the flight — the three that vary in practice.
   One sheet for both places (it used to open only from a weight's ✎, so only Weighted could reach it).
   `ctx`: { name, flight, format, properties, platforms, onDone(next) }. */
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
        <div class="chips">${limScreens(ctx, f, a).map(p => `
          <button class="chip ${a.platforms.includes(p.id) ? 'on' : ''}" onclick="limToggle('platforms','${p.id}')">${esc(p.name)}</button>`).join('')}</div>
        <span class="hint">None picked: every screen it is placed on</span></div>
      <div class="field"><label>Only between</label>
        ${pickerHtml('pkAttach', ATD.range ? `${fmtDate(ATD.range.starts)} – ${fmtDate(ATD.range.ends)}` : 'The whole flight',
          0, null, rangeCalHtml('attach'),
          `<div class="dpresets"><button class="dpreset ${ATD.range ? '' : 'on'}" onclick="ATD.range=null;repaintRange('attach');closePickers();">The whole flight</button></div>`)}</div>
    </div>
    <div class="sf"><button class="btn ghost" onclick="closeSheet()">Cancel</button>
      <button class="btn" onclick="limDone()">Done</button></div>`);
}

/* The screens a creative may be limited to: those the campaign is placed on (`ctx.platforms`, from its
   surfaces), else those its ad type plays on — never a TV, which no overlay is drawn on and the server
   refuses (9 Dec 2026: Connected TV was offered, then refused on Done). One already picked stays, so it
   can be taken off. */
const placedOn = s => [...new Set((s?.on || []).map(x => x.platform))];
function limScreens(ctx, f, a) {
  return S.inv.platforms.filter(p => a.platforms.includes(p.id) || (p.screen !== 'tv' && (f.platforms || []).includes(p.id)
    && (!ctx.platforms?.length || ctx.platforms.includes(p.id))));
}

function limToggle(key, v) { toggleIn(LIM.a[key], v); paintLimits(); }

function limDone() {
  const next = { ...LIM.a, starts: ATD.range?.starts || null, ends: ATD.range?.ends || null };
  closeSheet();
  LIM.ctx.onDone(next);
}

/* ---------- the words a change is said in ----------
   The editor lists what an edit changes before Save; the server writes the history when it is saved
   (server.js diffOf). Both say every change with the control's own label and values — `On screen 20 s →
   15 s`, `Properties + Economic Times`, `Goal 20L → 25L`, `Limits X none → Only Times of India` — so the
   list you read before Save is the line the history keeps (walkthrough, 8 Dec 2026: the list said
   "Properties changed", the history "Targeting changed"). CHG-01 holds the two to the same words. */
const CHANGE_DIALS = [
  ['first_at_s', 'First at', secShort], ['hold_s', 'On screen', secShort], ['gap_s', 'Repeats every', secShort],
  ['on_cue', 'On cue', v => (v ? 'Also on cue' : 'Timed only')], ['flip_s', 'Each for', secShort],
  ['motion', 'Motion', v => (v === 'flip' ? 'Flip' : 'Crawl')],
  ['direction', 'Direction', v => (v === 'ltr' ? 'Left to right' : 'Right to left')],
  // a spot's breaks and skip (9 Dec 2026) — server.js DIAL_LINE says the same
  ['midroll', 'Mid-roll', v => (v ? 'On the stream’s markers' : 'No')],
  ['postroll', 'Post-roll', v => (v ? 'When the event ends' : 'No')],
  ['skip_after_s', 'Skippable', v => (Number(v) > 0 ? `After ${v} s` : 'Not skippable')],
];
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

// `turns`: both sides are carousels — Each for exists only there, so it is said only there (9 Dec 2026:
// switching to Carousel said "Each for 10 s → 5 s", a 10 s nobody had seen)
function dialLines(a = {}, b = {}, turns = false) {
  return CHANGE_DIALS.filter(([k, , w]) => (k !== 'flip_s' || turns) && w(a[k]) !== w(b[k]))
    .map(([k, label, w]) => `${label} ${w(a[k])} → ${w(b[k])}`);
}

// a rotation that becomes a carousel carries its turn in the same line
const rotationLine = (a, b, e, name) =>
  `Rotation ${name(a)} → ${name(b)}${b === 'carousel' && e?.flip_s ? `, each for ${secShort(e.flip_s)}` : ''}`;

// a list that grew or shrank says what joined and what left; to or from "all" it says both sides
function setLine(label, a = [], b = [], name) {
  const add = b.filter(x => !a.includes(x)), drop = a.filter(x => !b.includes(x));
  if (!add.length && !drop.length) return null;
  const all = l => (l.length ? l.map(name).join(', ') : 'All');
  if (!a.length || !b.length) return `${label} ${all(a)} → ${all(b)}`;
  return `${label}${add.length ? ` + ${add.map(name).join(', ')}` : ''}${drop.length ? ` − ${drop.map(name).join(', ')}` : ''}`;
}

const daysWords = d => {
  const on = WEEK.filter(x => (d || []).includes(x));
  return !on.length || on.length === 7 ? 'Every day' : on.join() === 'mon,tue,wed,thu,fri' ? 'Weekdays'
    : on.join() === 'sat,sun' ? 'Weekends' : on.map(x => x[0].toUpperCase() + x.slice(1)).join(', ');
};

// one line when every kind of live moved together; else one per kind (Special Live has no daypart)
function daypartLines(a, b, dp, stream) {
  const kinds = [...new Set([...(a.streams || []), ...(b.streams || [])])].filter(x => x !== 'special');
  const at = (t, k) => t.daypart_by?.[k] ?? t.daypart ?? 'all';
  const moved = kinds.filter(k => at(a, k) !== at(b, k));
  if (!moved.length) return [];
  const together = kinds.every(k => at(a, k) === at(a, kinds[0]) && at(b, k) === at(b, kinds[0]));
  return together ? [`Daypart ${dp(at(a, kinds[0]))} → ${dp(at(b, kinds[0]))}`]
    : moved.map(k => `Daypart on ${stream(k)} ${dp(at(a, k))} → ${dp(at(b, k))}`);
}

// `n`: { property, stream, daypart } — id to name
function targetingLines(a = {}, b = {}, n) {
  return [
    setLine('Properties', a.properties, b.properties, n.property),
    setLine('Streams', a.streams, b.streams, n.stream),
    ...daypartLines(a, b, n.daypart, n.stream),
    daysWords(a.days) === daysWords(b.days) ? null : `Days ${daysWords(a.days)} → ${daysWords(b.days)}`,
    setLine('Geo', a.countries, b.countries, x => x),
  ].filter(Boolean);
}

// `n`: { creative, property, platform, day } — id/date to words
function creativeLines(before = [], after = [], n) {
  const was = before.map(a => a.creative_id), now = after.map(a => a.creative_id);
  if (was.length === now.length) {
    const moved = was.map((id, i) => (id !== now[i] ? i : -1)).filter(i => i >= 0);
    if (moved.length === 1 && !was.includes(now[moved[0]])) return [`Creative ${n.creative(was[moved[0]])} → ${n.creative(now[moved[0]])}`];
  }
  const added = now.filter(id => !was.includes(id)), removed = was.filter(id => !now.includes(id));
  const out = [];
  if (added.length) out.push(`Creative added: ${added.map(n.creative).join(', ')}`);
  if (removed.length) out.push(`Creative removed: ${removed.map(n.creative).join(', ')}`);
  const stayed = now.filter(id => was.includes(id));
  if (stayed.join() !== was.filter(id => now.includes(id)).join()) out.push('Creatives reordered');
  // on the ones that stayed: the weight as its row showed it (9 Dec 2026: the row read 50%, the line
  // said "even"), and where and when it may run
  const shown = list => (list.length > 1 ? shareMap(list).map : {});
  const sharesBefore = shown(before), sharesAfter = shown(after);
  const pct = (m, id) => (m[id] ? `${m[id]}%` : 'even');
  const limits = a => [
    a.properties?.length ? `Only ${a.properties.map(n.property).join(', ')}` : '',
    a.platforms?.length ? `Only ${a.platforms.map(n.platform).join(', ')}` : '',
    a.starts && a.ends ? `${n.day(a.starts)} – ${n.day(a.ends)}` : '',
  ].filter(Boolean).join(' · ') || 'none';
  stayed.forEach(id => {
    const a = before.find(x => x.creative_id === id), b = after.find(x => x.creative_id === id);
    // a weight means something only beside another creative — on both sides, as the row showed it
    if (before.length > 1 && after.length > 1 && pct(sharesBefore, id) !== pct(sharesAfter, id)) out.push(`Weight ${n.creative(id)} ${pct(sharesBefore, id)} → ${pct(sharesAfter, id)}`);
    if (limits(a) !== limits(b)) out.push(`Limits ${n.creative(id)} ${limits(a)} → ${limits(b)}`);
  });
  return out;
}

// big numbers the way every screen says them — lakh and crore, one decimal, rounded down (util.js lk)
const goalWords = v => (v ? lk(v) : 'none');

