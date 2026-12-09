/* ═════ views-campaign.js — the campaign page: what airs, the terms, how it is going. ═════

   One campaign under the sticky head — a page since 31 Oct 2026 (a thing's home is a page; the side sheet is for looking up),
   its own file since 30 Nov 2026. Ad-ops is the only user, and changing what airs is routine work
   (festive refreshes, a new cut), so the creatives are managed where they are shown:
     Add creative   the library sheet (or a fresh upload from it), any number at once
     Swap           another creative takes this one's place — its share, properties, screens and
                    dates belong to the place, so they stay
     Remove         asks first only when it takes the campaign off air
   Each change saves at once through the editor's own PATCH, so the server's rules hold (this ad
   type, this advertiser, something that can still air) and the history names what moved. Duplicate
   (a new flight, or a near-copy — 2 Dec 2026) and Remove campaign sit behind ⋯ — Remove never one
   slip away from Pause. */

let CAMP = null;        // the campaign on screen
let campPrev = null;    // which creative the stage is showing

// `act: 'add'` comes from the Campaigns room's Add creative: the page opens with the library over it
function openCampaign(id, from = null, act = null) { go('campaign', { id, from, act }); }
// the way back is the room it was opened from — the Campaigns room, or the deal it sits under
function campaignBack() { S.params.from === 'book' ? go('campaigns') : go('agreement', { id: CAMP?.agreement_id }); }

// past its last day, its goal reached, ended early or cancelled with its deal: what it showed is
// history, so nothing on it changes in place
const campStopped = c => c.status === 'ended' || c.status === 'cancelled';
const campEnded = c => c.status === 'complete' || campStopped(c) || c.flight.ends < today();

async function viewCampaign() {
  const r = await API.campaigns.get(S.params.id);
  if (S.view !== 'campaign') return;   // left while it loaded
  if (!r.ok) { go('campaigns'); return; }
  const c = CAMP = r.body;
  const ag = S.agreements.find(a => a.id === c.agreement_id) || {};
  const list = (c.creatives || []).filter(a => a.file);
  if (!list.some(a => a.creative_id === campPrev)) campPrev = list[0]?.creative_id || null;
  const ended = campEnded(c);

  // the acts, quiet to loud: the one that changes its state is the accent; the one that ends it is behind ⋯
  const from = S.params.from ? `'${S.params.from}'` : 'null';
  const act = campStopped(c) ? [] : [`<button class="btn ghost" onclick="editCampaign('${c.id}', ${from})">Edit</button>`];
  if (['live', 'no creative', 'not placed', 'creative processing'].includes(c.status) && !ended)
    act.push(`<button class="btn ghost" onclick="pauseCampaign('${c.id}','pause')">Pause</button>`);
  if (c.status === 'paused' && !ended) act.push(`<button class="btn ghost" onclick="pauseCampaign('${c.id}','resume')">Resume</button>`);
  if (c.status === 'draft') act.push(`<button class="btn" onclick="activateCampaign('${c.id}')">Activate</button>`);
  act.push(`<span class="cp-more">${pickerHtml('cpMore', '⋯', 0, null,
    `${ag.ends < today()
       ? `<button class="opt" disabled title="A campaign sits inside its deal"><span class="nm">Duplicate</span><span class="kd">Deal ended ${fmtDate(ag.ends)}</span></button>`
       : `<button class="opt" onclick="closePickers();duplicateCampaign('${c.id}', ${from})"><span class="nm">Duplicate</span></button>`}
     ${endOrRemoveHtml(c, ended)}`)}</span>`);

  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="campaignBack()">←</button>
      <div class="eh-title">
        <h1>${esc(c.name)}</h1>
        <div class="eh-sub">${esc(ag.advertiser || '')} · ${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)} · ${esc(formatName(c.format))} · ${idChip(c.id)}</div>
      </div>
      ${campPill(c)}
      <span class="eh-gap"></span>
      ${act.join('')}
    </div>
    <div class="cpage">
      <div class="cp-main">
        <div class="card csec" id="campCreatives">${runCardHtml(c, list, ended)}</div>
      </div>
      <div class="cside">
        <div class="card csec">
          <div class="eyebrow">Delivery</div>
          <div id="delivBox"><div class="smallnote">Loading…</div></div>
        </div>
        <div class="card csec">
          <div class="eyebrow">Terms</div>
          <div class="downs">${campTerms(c, ag).map(([k, v, raw]) =>
            `<span class="dk">${esc(k)}</span><span class="dv">${raw ? v : esc(v)}</span>`).join('')}</div>
        </div>
        ${historyCardHtml(c.history)}
      </div>
    </div>`;
  paintCampStage();
  paintDelivery(c);
  // arrived from the room's Add creative: open the library once, then forget it so a repaint does not
  if (S.params.act === 'add') { S.params.act = null; if (!ended) campAdd(); }
  // arrived from Upload with new files on it: the Creatives & rotation card is where they landed
  if (S.params.act === 'rotation') {
    S.params.act = null;
    const card = $('campCreatives');
    card?.scrollIntoView({ block: 'center' });
    card?.classList.add('flash');
  }
}

/* ---------- what airs ---------- */

/* THE RUN (8 Dec 2026, user call: the run settings live here, edited in place; 9 Dec 2026: one card, one
   flow — see run.js). The rows, the rotation, the clock, the 30-minute view and the player are drawn by
   run.js — the editor draws the same ones — with this page's acts, each saved at once. */
const H_PAGE = {
  rotate: 'campRotation', dial: 'campExposure', move: 'campMove', weight: 'campWeight', show: 'campShow',
  acts: (a, ended) => `<button class="link" onclick="peekCreative('${a.creative_id}')">Open</button>
    ${ended ? '' : `<button class="link" onclick="campLimits('${a.creative_id}')">Limits</button>
    <button class="link" onclick="campSwap('${a.creative_id}')">Swap</button>
    <button class="link danger" onclick="campRemove('${a.creative_id}')">Remove</button>`}`,
};

function runCardHtml(c, list, ended) {
  const lay = (S.formats || []).find(f => f.id === c.format)?.layout;
  // where it lands: the position the player draws it in, and the player itself showing the row you pick
  const player = list.length || lay ? `<div class="run-player">${list.length ? '<div class="dstage" id="dStage"></div>' : ''}
      <div class="run-pfacts">${lay ? `<div class="downs"><span class="dk">Position</span><span class="dv">${esc(lay.name)}</span></div>` : ''}
        <div class="stage-cap" id="dStageCap"></div></div></div>` : '';
  return runFlowHtml(c, list, ended, H_PAGE, { add: 'campAdd()', addId: 'campAdd', sel: campPrev, scheduleId: 'campOnScreen',
    cue: campCueOpts(c, ended), player });
}

// the stage plays the chosen creative in the player; choosing another repaints only the stage
function campShow(id) {
  campPrev = id;
  document.querySelectorAll('#campCreatives .cp-row').forEach(r => r.classList.toggle('on', r.dataset.id === id));
  paintCampStage();
}

function paintCampStage() {
  const list = (CAMP?.creatives || []).filter(x => x.file);
  const a = list.find(x => x.creative_id === campPrev);
  if ($('dStage') && a?.file) renderStage($('dStage'), CAMP.format, a.file.url, a.file.file, { bare: true, exposure: CAMP.exposure });
  if ($('dStageCap')) $('dStageCap').innerHTML = a ? previewCapHtml(list, a.creative_id) : '';
}

/* ---------- changing what airs, in place ---------- */

const attachmentsOf = c => (c.creatives || []).map(({ creative_id, share, properties, platforms, starts, ends }) =>
  ({ creative_id, share, properties, platforms, starts, ends }));
const campFile = id => (CAMP?.creatives || []).find(a => a.creative_id === id)?.file;

/* SAVED, SAID (walkthrough, 8 Dec 2026): every change here saves the moment it is made — on a live
   campaign it is on air at once — while the history that records it sits at the foot of the page. So
   each save ends on one quiet receipt naming what moved, in the history's words — one line, the first
   change and how many more (a pill is two seconds; the history has the rest). */
function savedToast(r, tail = '') {
  const ch = r.body?.changes || [];
  if (ch.length) toast(`Saved — ${ch[0]}${ch.length > 1 ? ` +${ch.length - 1}` : ''}${tail ? ` · ${tail}` : ''}`);
}

async function saveCampCreatives(list) {
  const r = await API.campaigns.update(CAMP.id, { creatives: list });
  if (!r.ok) return toast(r.body?.hint || 'Could not change what airs', true);
  await refresh();
  render();
  savedToast(r);
}

function campPickCtx(more) {
  const ag = S.agreements.find(a => a.id === CAMP.agreement_id) || {};
  return { format: CAMP.format, advertiser_id: ag.advertiser_id, advertiser: ag.advertiser || '',
    attached: (CAMP.creatives || []).map(a => a.creative_id), exposure: CAMP.exposure, ...more };
}

function campAdd() {
  const x = campPickCtx({
    title: `Add ${anA(formatName(CAMP.format))}`, cta: n => (n ? `Add ${n}` : 'Add'),
    onPick: ids => { campPrev = ids[0]; saveCampCreatives(fitShares([...attachmentsOf(CAMP), ...ids.map(blankAttach)], ids)); },
  });
  x.onUpload = () => uploadCreatives({ ...x, onSaved: list => list.length && x.onPick(list.map(c => c.id)) });
  pickCreatives(x);
}

function campSwap(id) {
  const into = newId => attachmentsOf(CAMP).map(a => (a.creative_id === id ? { ...a, creative_id: newId } : a));
  const x = campPickCtx({
    single: true, title: `Swap ${campFile(id)?.name || ''} for…`, cta: () => 'Swap in',
    onPick: ([newId]) => { campPrev = newId; saveCampCreatives(into(newId)); },
  });
  // an upload swaps its first file in; any others it carried are added after it
  x.onUpload = () => uploadCreatives({ ...x, onSaved: list => {
    if (!list.length) return;
    campPrev = list[0].id;
    const more = list.slice(1).map(c => c.id);
    saveCampCreatives(fitShares([...into(list[0].id), ...more.map(blankAttach)], more));
  } });
  pickCreatives(x);
}

async function campRemove(id) {
  const rest = attachmentsOf(CAMP).filter(a => a.creative_id !== id);
  // asks only when this was the last ready one on a booked campaign — the one removal that takes it off air
  const offAir = CAMP.status !== 'draft' && !campEnded(CAMP) && campFile(id)?.status === 'ready'
    && !rest.some(a => campFile(a.creative_id)?.status === 'ready');
  if (offAir && !await ask({
    title: rest.length ? 'Remove the last ready creative?' : 'Remove its only creative?', danger: true, confirm: 'Remove it',
    body: 'It goes off air until another is added.',
  })) return;
  saveCampCreatives(fitShares(rest));
}

async function campRotation(v) {
  if (v === CAMP.rotation) return;
  const body = { rotation: v };
  const turn = v === 'carousel' && carouselExposure(CAMP);
  if (turn) body.exposure = turn;
  const r = await API.campaigns.update(CAMP.id, body);
  if (!r.ok) return toast(r.body?.hint || 'Could not change the rotation', true);
  await refresh(); render(); savedToast(r);
}

// a sequence is reordered on its rows; the letters follow the places
function campMove(id, dir) {
  const list = attachmentsOf(CAMP);
  const i = list.findIndex(a => a.creative_id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  saveCampCreatives(list);
}

// a weight typed on its row (run.js weightEdit) wins and the others share the rest; null is Escape
function campWeight(id, v) {
  if (v === null) return render();
  const r = reweigh(attachmentsOf(CAMP), id, Math.round(Number(v)));
  if (r.why) { toast(r.why, true); return render(); }
  saveCampCreatives(r.list);
}

// where and when one creative may run inside the campaign — the editor opens the same sheet
function campLimits(id) {
  const a = attachmentsOf(CAMP).find(x => x.creative_id === id);
  if (!a) return;
  limitsSheet(a, { name: campFile(id)?.name || '', flight: CAMP.flight, format: CAMP.format,
    properties: CAMP.targeting?.properties || [], platforms: placedOn(CAMP.surfaces),
    onDone: next => saveCampCreatives(attachmentsOf(CAMP).map(x => (x.creative_id === id ? next : x))) });
}

/* ---------- the schedule: the clock, edited in place (8 Dec 2026, user call) ----------
   The controls and the 30-minute view are run.js's (the editor draws the same); this page adds what
   only a live overlay has — Show now, riding the On cue control, and what is on air under it. */
function campCueOpts(c, ended) {
  if (!isOverlay(c) || c.status !== 'live' || ended) return null;
  return { ...showNowHtml(c), air: onAirHtml(c) };
}

async function campExposure(k, v) {
  closePickers();
  v = clampDial(CAMP, k, v, (CAMP.creatives || []).filter(a => a.file).length > 1);
  if (v === null || CAMP.exposure?.[k] === v) return;
  const r = await API.campaigns.update(CAMP.id, { exposure: { ...CAMP.exposure, [k]: v } });
  if (!r.ok) { toast(r.body?.hint || 'Could not change the schedule', true); return render(); }
  await refresh(); render(); savedToast(r, clampDial.said);   // a moved value says why on its receipt
}

/* SHOW NOW — the moment trigger (8 Dec 2026, user call). One place it runs: one button. Several: the
   button is a menu of property × kind of live, and a pick shows it there at once. Always on a live
   overlay's card (walkthrough: it used to appear only once On cue was switched on) — greyed with the
   reason while it is timed only, and a place with a cue on air is greyed with until when. While a cue
   is on air the card says so beside its name, and repaints itself when it ends. */
const IST_CLOCK = ms => new Date(ms).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const airing = c => (c.on_air || []).filter(x => x.until > Date.now());

function onAirHtml(c) {
  const mine = airing(c).filter(x => !x.campaign);
  clearTimeout(onAirHtml.t);
  const next = Math.min(...airing(c).map(x => x.until));
  if (Number.isFinite(next)) {
    onAirHtml.t = setTimeout(() => {
      if (S.view !== 'campaign' || CAMP?.id !== c.id || !$('campOnScreen')) return;
      const ended = campEnded(CAMP);
      $('campOnScreen').innerHTML = scheduleStepHtml(CAMP, (CAMP.creatives || []).filter(a => a.file), ended, H_PAGE, campCueOpts(CAMP, ended));
    }, next - Date.now() + 300);
  }
  return mine.map(x => `<span class="pill green cp-air"><i class="dot"></i>On air · ${esc(invName('properties', x.property))}
    until ${IST_CLOCK(x.until)}</span>`).join('');
}
function cueWheres(c) {
  const t = c.targeting || {};
  const props = t.properties?.length ? t.properties : (S.inv?.properties || []).map(p => p.id);
  return props.flatMap(p => (t.streams || []).map(s => ({ property: p, live_kind: s })));
}
/* Greyed BEFORE the click, the reason in words under the control (9 Dec 2026 UAT: on a campaign starting in
   two days Show now was live and refused only when pressed): the flight not yet begun, not its day, not its
   daypart — the rules the server holds a cue to, read from the same clock (IST) and the inventory's own
   daypart hours. A place another campaign holds is greyed in the menu with until when; on a single place
   the on-air pill under the control already says it. */
const istNow = () => {
  const f = o => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...o }).format(new Date());
  return { hour: Number(f({ hour: 'numeric', hourCycle: 'h23' })), dow: f({ weekday: 'short' }).toLowerCase().slice(0, 3), day: f({ weekday: 'long' }) };
};
// the daypart a place is limited to, when this hour is outside it (null when it may show now)
function daypartNotNow(t, kind, hour) {
  const id = t.daypart_by?.[kind] ?? t.daypart ?? 'all';
  const dp = (S.inv?.dayparts || []).find(d => d.id === id);
  if (!dp || dp.from == null) return null;
  const inside = dp.from < dp.to ? hour >= dp.from && hour < dp.to : hour >= dp.from || hour < dp.to;
  return inside ? null : dp;
}
// → { act, why }: the button (or the menu of places), and the reason it is greyed, said in words where
// it sits (walkthrough, 8 Dec 2026: only a hover said it)
function showNowHtml(c) {
  const off = (why, title = why) => ({ why, act: `<button class="btn small" disabled title="${esc(title)}">Show now</button>` });
  if (!c.exposure.on_cue) return off('Needs Also on cue', 'Timed only — switch on Also on cue first');
  const t = c.targeting || {}, now = istNow();
  if (today() < c.flight.starts) return off(`Starts ${fmtDate(c.flight.starts)}`);
  if (t.days?.length && !t.days.includes(now.dow)) return off(`Not on ${now.day}s`);
  const where = cueWheres(c);
  const late = w => { const dp = daypartNotNow(t, w.live_kind, now.hour); return dp ? `${dp.name} only (${dp.hours})` : ''; };
  const busy = w => airing(c).find(x => x.property === w.property && x.live_kind === w.live_kind);
  const held = w => { const b = busy(w); return b ? `${b.campaign ? `${b.campaign} is on air` : 'On air'} until ${IST_CLOCK(b.until)}` : ''; };
  if (where.length === 1) {
    const w = where[0], no = late(w);
    if (no) return off(no);
    const b = held(w);
    return { act: `<button class="btn small" ${b ? `disabled title="${esc(b)}"` : `onclick="campCue('${w.property}','${w.live_kind}')"`}>Show now</button>` };
  }
  // one daypart keeping every place greys the button itself; otherwise each place says its own in the menu
  const lates = where.map(late);
  if (lates.every(Boolean) && new Set(lates).size === 1) return off(lates[0]);
  return { act: `<span class="cp-cue">${pickerHtml('cpCue', 'Show now', 0, null, where.map((w, i) => {
    const no = lates[i] || held(w);
    return `<button class="opt" ${no ? `disabled title="${esc(no)}"` : `onclick="closePickers();campCue('${w.property}','${w.live_kind}')"`}>
      <span class="nm">${esc(invName('properties', w.property))}${no ? ` · ${esc(invName('streams', w.live_kind))}` : ''}</span>
      <span class="kd">${esc(lates[i] || (no ? `On air until ${IST_CLOCK(busy(w).until)}` : invName('streams', w.live_kind)))}</span></button>`;
  }).join(''))}</span>` };
}
async function campCue(property, live_kind) {
  const r = await API.campaigns.cue(CAMP.id, { property, live_kind });
  if (!r.ok) return toast(r.body?.hint || 'Could not show it', true);
  // the card says it in place from here (On air · … until …); the history keeps it
  await refresh(); render();
}

/* ---------- the terms ---------- */

function campTerms(c, ag) {
  const goal = c.deal_type === 'exclusivity' ? ['Goal', 'Exclusive']
    : ['Goal', c.goal ? `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>` : '—', true];
  return [
    ['Deal', `<button class="link" onclick="go('agreement',{id:'${c.agreement_id}'})">${esc(ag.name || '—')}</button>`, true],
    goal,
    // the card above says the schedule, and a spot's breaks — the terms say them only when there is no card
    ...termsRows(c).filter(([k]) => !((k === 'Frequency' || k === 'Position' || k === 'Plays') && c.exposure)),
  ];
}

/* ---------- the campaign's own acts ----------
   Anything that has delivered is ended, never removed (8 Dec 2026): its delivery, its deal's total and
   its history all point at it. End stops it today and frees its zone; Remove is for what never
   delivered — a draft, a booking made in error. Once it has ended there is nothing left to do here. */

function endOrRemoveHtml(c, ended) {
  if (!(c.delivered > 0)) return `<button class="opt danger" onclick="closePickers();removeCampaign('${c.id}')"><span class="nm">Remove campaign</span></button>`;
  if (ended || c.status === 'draft' || c.flight.starts > today()) return '';
  return `<button class="opt danger" onclick="closePickers();endCampaign('${c.id}')"><span class="nm">End campaign</span></button>`;
}

async function endCampaign(id) {
  if (!await ask({ title: 'End this campaign today?', danger: true, confirm: 'End it',
    body: 'It stops serving and frees its zone. Its delivery stays on record.' })) return;
  const r = await API.campaigns.end(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not end it', true);
  await refresh(); render();   // the page repaints; the status pill says it in place
}

async function removeCampaign(id) {
  if (!await ask({ title: 'Remove this campaign?', danger: true, confirm: 'Remove it',
    body: 'Nothing has delivered on it, so it goes for good.' })) return;
  const r = await API.campaigns.remove(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not remove it', true);
  await refresh();
  campaignBack();   // back to where it was opened from
  toast('Campaign removed');
}

async function activateCampaign(id) {
  const r = await API.campaigns.activate(id);
  if (!r.ok) {
    if (r.body?.availability?.verdict === 'blocked') {
      const b = r.body.availability.blockers[0];
      return toast(`${b.advertiser} holds it until ${fmtDate(r.body.availability.free_from)}`, true);
    }
    return toast(r.body?.hint || 'Could not activate it', true);
  }
  await refresh(); render(); toast('Campaign activated');
}

async function pauseCampaign(id, action) {
  const r = await API.campaigns[action](id);
  if (!r.ok) return toast(r.body?.hint || 'Could not do that', true);
  await refresh(); render();   // the page repaints; the status pill says it in place
}

/* ---------- how it is going ----------
   Counted delivery in lakh and crore, exact on hover. The bar fills toward the goal; its mark is where
   the goal × the share of the flight gone says it should be by today — the Campaigns room's own bar,
   so the two read the same. */

const PACE_TONE = { 'on track': 'green', ahead: 'green', behind: 'red', complete: '', 'not started': '' };
// after its last day, pace is over: under the goal it ended short (the room's word), else it delivered
const paceWord = (pace, ended) => ended && pace.state !== 'complete'
  ? `<span class="pill ${pace.pct < 100 ? 'red' : ''}">${pace.pct < 100 ? 'Ended short' : 'Delivered'}</span>`
  : `<span class="pill ${PACE_TONE[pace.state] || ''}">${esc(pace.state.replace(/^./, m => m.toUpperCase()))}</span>`;

async function paintDelivery(c) {
  const box = $('delivBox');
  if (!box) return;
  // nothing asks for it, so nothing is counted — a pace against the goal would read as "behind"
  if (c.status === 'not placed') { box.innerHTML = '<div class="smallnote">Not placed — nothing delivered</div>'; return; }
  const r = await API.campaigns.delivery(c.id);
  if (CAMP?.id !== c.id || !$('delivBox')) return;   // left while it loaded
  if (!r.ok) { $('delivBox').innerHTML = '<div class="smallnote">No delivery yet.</div>'; return; }
  const { series, delivered, pace } = r.body;
  const ended = campEnded(c);
  const report = `<button class="link cp-report" onclick="openReport({agreement:'${c.agreement_id}',campaign:'${c.id}'})">New report</button>`;
  const facts = delivFactsHtml(r.body, ended);
  if (!pace) {
    $('delivBox').innerHTML = `
      <div class="cp-dline"><span class="big" title="${num(delivered)} delivered">${lk(delivered)}</span>
        <span class="smallnote grow">delivered</span></div>
      ${facts}${spark(series, r.body.counted_to)}${report}`;
    return;
  }
  const due = !ended && pace.expected ? ` · ${num(pace.expected)} due by today` : '';
  const left = ended ? `ended ${fmtDate(c.flight.ends)}` : c.flight.starts > today() ? `starts ${fmtDate(c.flight.starts)}`
    : pace.days_left ? `${dayWord(pace.days_left)} left` : 'last day';
  const bar = pace.state === 'complete' ? 'done' : pace.state === 'behind' ? 'behind' : '';
  const mark = !ended && pace.expected ? `<i style="left:${Math.min(100, (pace.expected / pace.goal) * 100).toFixed(1)}%"></i>` : '';
  $('delivBox').innerHTML = `
    <div class="cp-dline">
      <span class="big" title="${num(delivered)} delivered of ${num(pace.goal)}${due}">${lk(delivered)}</span>
      <span class="smallnote grow">of ${lk(pace.goal)} · ${left}</span>
      ${paceWord(pace, ended)}
    </div>
    <div class="pbar wide ${bar}"><b style="width:${Math.min(100, pace.pct)}%"></b>${mark}</div>
    ${facts}${spark(series, r.body.counted_to)}${report}`;
}

/* The numbers under the bar, each with its micro-label, only where they say something (UAT S1, S3, S4):
   behind, what it needs a day from here next to what it has averaged on whole days — arithmetic on
   counts, never a forecast; a spot, how many were watched to the end; a creative that opens a website,
   its taps. A rate is shown beside the two counts it is worked out from. */
function delivFactsHtml(d, ended) {
  const p = d.pace;
  const pct = (a, b, places) => (b ? `${(Math.round((a / b) * 100 * 10 ** places) / 10 ** places).toFixed(places)}%` : '');
  const out = [];
  if (p && p.state === 'behind' && !ended && p.need_per_day) {
    out.push(['Needs a day', `<span title="${num(d.pace.goal - d.delivered)} left over ${dayWord(Math.max(1, p.days_left))}">${num(p.need_per_day)}</span>`]);
    if (p.per_day != null) out.push(['Averaging', num(p.per_day)]);
  }
  if (d.slot === 'preroll' && d.delivered) {
    out.push(['Watched to the end', `<span title="${num(d.completes)} of ${num(d.delivered)}">${lk(d.completes)}</span> <span class="smallnote">${pct(d.completes, d.delivered, 0)}</span>`]);
  }
  if (d.taps) out.push(['Taps', `<span title="${num(d.taps)} of ${num(d.delivered)}">${lk(d.taps)}</span> <span class="smallnote">${pct(d.taps, d.delivered, 2)} CTR</span>`]);
  return out.length ? `<div class="dfacts">${out.map(([k, v]) => `<div><span class="dk">${k}</span><span class="dv">${v}</span></div>`).join('')}</div>` : '';
}


/* A plain daily trend. No axes, no legend — it is a shape, not a chart. */

/* The day the counts were read on is only so far (UAT S5): its bar is drawn pale and marked, and the
   foot says when they were read. */
function spark(series, countedTo) {
  if (!series?.length) return '';
  const max = Math.max(1, ...series.map(s => s.imps));
  // bars nearly as wide as they are tall read as blocks, not as a trend
  const W = 520, H = 54, bw = Math.max(2, (W / series.length) * 0.42);
  const part = series[series.length - 1].so_far;
  return `<div class="sparkbox">${part ? '<span class="sofar">so far</span>' : ''}
    <svg viewBox="0 0 ${W} ${H}" class="spark" role="img" aria-label="impressions a day">
    ${series.map((s, i) => {
      const slot = W / series.length;
      const x = i * slot + (slot - bw) / 2, h = Math.max(1, (s.imps / max) * (H - 4));
      return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}"
        rx="1.5" fill="var(--accent)" opacity="${!s.imps ? .18 : s.so_far ? .38 : .85}" ${s.so_far ? 'class="so-far"' : ''}><title>${fmtDate(s.day)}${s.so_far ? ' so far' : ''} — ${num(s.imps)}</title></rect>`;
    }).join('')}</svg></div>
    <div class="spark-foot smallnote"><span>${fmtDate(series[0].day)} – ${fmtDate(series[series.length - 1].day)}</span>
      ${countedTo ? `<span class="counted">Counted to ${countedWords(countedTo)}</span>` : ''}</div>`;
}

/* HISTORY IS THE LAST THING ON EVERY RECORD (8 Dec 2026, user review — it sat in the campaign page's
   right rail, at the foot of the deal page, and in a different grammar in the creative's sheet). One
   card in one grammar everywhere; the sheet ends on the same rows. 9 Dec 2026 (user call): back in the
   RIGHT RAIL, as the Player Console's record pages carry theirs — the last card of the rail, under the
   facts, never a full-width band under the page. */
const historyCardHtml = list => `<div class="card csec rec-hist">
    <div class="eyebrow">History</div>
    ${historyHtml(list)}
  </div>`;

function historyHtml(list) {
  if (!list?.length) return '<div class="smallnote">Nothing recorded yet.</div>';
  return `<ol class="tl">${[...list].reverse().map(h => `
    <li><span class="av sm">${esc(initials(h.by))}</span>
      <div class="tlb">
        <div class="tlh"><b>${esc(String(h.by).split('@')[0])}</b>
          <span title="${new Date(h.at).toLocaleString('en-IN')}">${esc(AGO(h.at))}</span></div>
        ${h.changes.map(ch => `<div class="tlc">${esc(ch)}</div>`).join('')}
      </div></li>`).join('')}</ol>`;
}
