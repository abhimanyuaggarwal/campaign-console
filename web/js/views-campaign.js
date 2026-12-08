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
        <div class="card csec" id="campCreatives">${creativesCardHtml(c, list, ended)}</div>
        <div class="card csec">
          <div class="eyebrow">Terms</div>
          <div class="downs">${campTerms(c, ag).map(([k, v, raw]) =>
            `<span class="dk">${esc(k)}</span><span class="dv">${raw ? v : esc(v)}</span>`).join('')}</div>
        </div>
      </div>
      <div class="cside">
        <div class="card csec">
          <div class="eyebrow">Delivery</div>
          <div id="delivBox"><div class="smallnote">Loading…</div></div>
        </div>
        <div class="card csec">
          <div class="eyebrow">History</div>
          ${historyHtml(c.history)}
        </div>
      </div>
    </div>`;
  paintCampStage();
  paintDelivery(c);
  // arrived from the room's Add creative: open the library once, then forget it so a repaint does not
  if (S.params.act === 'add') { S.params.act = null; if (!ended) campAdd(); }
}

/* ---------- what airs ---------- */

function creativesCardHtml(c, list, ended) {
  const many = list.length > 1;
  const shares = many && c.rotation === 'share' ? shareMap(list).map : null;
  const rot = !many ? ''
    : ended ? `<span class="smallnote">${esc((S.rotations || []).find(r => r.id === c.rotation)?.name || '')}</span>`
    : `<span class="cp-rot">${selectHtml('cpRot', (S.rotations || []).map(r => ({ value: r.id, label: r.name })),
        { value: c.rotation, onPick: campRotation })}</span>`;
  const add = !ended && list.length ? '<button class="btn ghost small" id="campAdd" onclick="campAdd()">Add creative</button>' : '';
  return `<div class="cp-head"><div class="eyebrow">Creatives${list.length ? ` · ${list.length}` : ''}</div>${rot}${add}</div>
    ${list.length ? `
      <div class="cp-rows ${many ? 'many' : ''}">${list.map((a, i) => creativeRowHtml(c, a, i, { many, shares, ended })).join('')}</div>
      <div class="dstage" id="dStage"></div>`
    : `<div class="cp-none"><b>No creative</b>
        ${ended ? '' : '<button class="btn" id="campAdd" onclick="campAdd()">Add creative</button>'}</div>`}`;
}

/* One line per creative: its name and, only when it is not simply ready, its state; then the facts
   that bound it — its share, where and when it is limited to, a version waiting, its offer's last day.
   An offer that ends before the flight is named in the warning colour: it is the room's "runs out". */
function creativeRowHtml(c, a, i, { many, shares, ended }) {
  const f = a.file;
  const early = !ended && f.status === 'ready' && f.ends_on && f.ends_on < c.flight.ends;
  const facts = [
    shares ? `${shares[a.creative_id]}%` : '',
    a.properties?.length ? `Only ${listNames('properties', a.properties)}` : '',
    a.platforms?.length ? `Only ${a.platforms.map(p => invName('platforms', p)).join(', ')}` : '',
    a.starts && a.ends ? `${fmtDate(a.starts)} – ${fmtDate(a.ends)}` : '',
    f.pending ? `Version ${f.pending.version} waiting` : '',
    f.ends_on && !early && f.status !== 'ended' ? `Until ${fmtDate(f.ends_on)}` : '',
  ].filter(Boolean);
  return `<div class="cp-row ${a.creative_id === campPrev ? 'on' : ''}" data-id="${a.creative_id}"
      ${many ? `onclick="campShow('${a.creative_id}')"` : ''}>
    ${many && c.rotation === 'order' ? `<span class="cp-num">${i + 1}</span>` : ''}
    ${thumb(f, 56)}
    <div class="cp-body">
      <div class="cp-line"><b class="cp-name ell">${esc(f.name)}</b>${f.status !== 'ready' ? statusPill(f.status) : ''}</div>
      ${early ? `<div class="cp-warn">Ends ${fmtDate(f.ends_on)} · flight to ${fmtDate(c.flight.ends)}</div>` : ''}
      ${facts.length ? `<div class="smallnote ell">${esc(facts.join(' · '))}</div>` : ''}
    </div>
    <div class="cp-act" onclick="event.stopPropagation()">
      <button class="link" onclick="peekCreative('${a.creative_id}')">Open</button>
      ${ended ? '' : `<button class="link" onclick="campSwap('${a.creative_id}')">Swap</button>
      <button class="link danger" onclick="campRemove('${a.creative_id}')">Remove</button>`}
    </div>
  </div>`;
}

// the stage plays the chosen creative in the player; choosing another repaints only the stage
function campShow(id) {
  campPrev = id;
  document.querySelectorAll('#campCreatives .cp-row').forEach(r => r.classList.toggle('on', r.dataset.id === id));
  paintCampStage();
}

function paintCampStage() {
  const a = (CAMP?.creatives || []).find(x => x.creative_id === campPrev);
  if ($('dStage') && a?.file) renderStage($('dStage'), CAMP.format, a.file.url, a.file.file, { bare: true, exposure: CAMP.exposure });
}

/* ---------- changing what airs, in place ---------- */

const attachmentsOf = c => (c.creatives || []).map(({ creative_id, share, properties, platforms, starts, ends }) =>
  ({ creative_id, share, properties, platforms, starts, ends }));
const campFile = id => (CAMP?.creatives || []).find(a => a.creative_id === id)?.file;

// the page repaints with the result — the row, the status and the history say it, so no toast
async function saveCampCreatives(list) {
  const r = await API.campaigns.update(CAMP.id, { creatives: list });
  if (!r.ok) return toast(r.body?.hint || 'Could not change what airs', true);
  await refresh();
  render();
}

function campPickCtx(more) {
  const ag = S.agreements.find(a => a.id === CAMP.agreement_id) || {};
  return { format: CAMP.format, advertiser_id: ag.advertiser_id, advertiser: ag.advertiser || '',
    attached: (CAMP.creatives || []).map(a => a.creative_id), exposure: CAMP.exposure, ...more };
}

function campAdd() {
  const x = campPickCtx({
    title: `Add ${anA(formatName(CAMP.format))}`, cta: n => (n ? `Add ${n}` : 'Add'),
    onPick: ids => { campPrev = ids[0]; saveCampCreatives([...attachmentsOf(CAMP), ...ids.map(blankAttach)]); },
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
    saveCampCreatives([...into(list[0].id), ...list.slice(1).map(c => blankAttach(c.id))]);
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
  saveCampCreatives(rest);
}

async function campRotation(v) {
  if (v === CAMP.rotation) return;
  const r = await API.campaigns.update(CAMP.id, { rotation: v });
  if (!r.ok) return toast(r.body?.hint || 'Could not change the rotation', true);
  render();
}

/* ---------- the terms ---------- */

function campTerms(c, ag) {
  const goal = c.deal_type === 'exclusivity' ? ['Goal', 'Exclusive']
    : ['Goal', c.goal ? `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>` : '—', true];
  return [
    ['Deal', `<button class="link" onclick="go('agreement',{id:'${c.agreement_id}'})">${esc(ag.name || '—')}</button>`, true],
    goal,
    ...termsRows(c),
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
  const report = `<button class="link cp-report" onclick="openReport({agreement:'${c.agreement_id}',campaign:'${c.id}'})">Build a report →</button>`;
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
