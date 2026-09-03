/* ═════ builder.js — the campaign builder core: state (B), entry, steps rail, availability + fit card + clash, book/save. ═════ */

/* ═════ builder.js — The campaign builder: steps, targeting accordions, availability + fit card, creatives film, review, book/save. ═════ */

async function startWithCreative(id) {
  const agId = $('ucAg').value;
  const c = S.creatives.find(x => x.id === id);
  closeSheet();
  await buildCampaign(agId);
  setFormat(c.format);
  B.formatLocked = true;
  B.creatives = [{ creative_id: c.id, share: null, properties: [], platforms: [], starts: null, ends: null }];
  renderBuild();
}

/* ================= building a campaign ================= */

const B = {
  agreement: null, step: 1, format: null, deal_type: 'impressions',
  goal: '', note: '',
  t: null, propMode: 'all',
  creatives: [], rotation: 'even', avail: null, checking: false, exposure: null,
};

async function editCampaign(id) {
  closeCampaignDrawer();
  const r = await API.campaigns.get(id);
  if (!r.ok) return toast('Campaign not found', true);
  const c = r.body;
  const ag = await API.deals.get(c.agreement_id);
  if (!ag.ok) return toast('Deal not found', true);
  Object.assign(B, {
    agreement: ag.body, editing: c.id, step: 1,
    format: c.format, deal_type: c.deal_type,
    goal: c.goal || '', note: c.note || '',
    t: emptyTargeting(c.targeting),
    placement: c.placement, exposure: c.exposure || defaultExposure(c.format),
    propMode: c.targeting?.properties?.length ? 'pick' : 'all',
    creatives: JSON.parse(JSON.stringify(c.creatives || [])), rotation: c.rotation || 'even',
    avail: null, adding: false,
    flight: { ...c.flight }, delivered: c.delivered || 0, wasDraft: c.status === 'draft',
  });
  B.original = snapshot();
  S.view = 'build'; renderBuild(); runAvailability();
}

async function buildCampaign(agreementId) {
  const r = await API.deals.get(agreementId);
  if (!r.ok) return toast('Deal not found', true);
  Object.assign(B, {
    agreement: r.body, step: 1, format: null, deal_type: 'impressions',
    goal: '', note: '',
    t: emptyTargeting(),
    propMode: 'all',
    creatives: [], rotation: 'even', avail: null, adding: false, editing: null, delivered: 0,
    placement: null, exposure: null, formatLocked: false, left: false,
    flight: { starts: r.body.starts, ends: r.body.ends },
  });
  S.view = 'build'; renderBuild();
}

const fmt = () => S.formats.find(f => f.id === B.format);
/* the client mirrors the server's shape, so nothing has to translate between them */

function emptyTargeting(from) {
  const t = { streams: ['fast', 'special', 'loop'], properties: [],
    fast: { channels: [] }, special: { events: [] }, loop: { loops: [] },
    countries: [], daypart: 'all', daypart_by: {}, days: [] };
  if (!from) return t;
  return { ...t, ...from, daypart_by: { ...(from.daypart_by || {}) },
    streams: (from.streams || t.streams).filter(x => x !== 'vod').map(x => x === 'event' ? 'special' : x),
    fast: { channels: [], ...(from.fast || {}) },
    special: { events: [], ...(from.special || from.event || {}) },
    loop: { loops: [], ...(from.loop || {}) } };
}

const snapshot = () => JSON.parse(JSON.stringify({
  goal: Number(B.goal) || null,
  placement: B.placement, exposure: B.exposure, t: B.t, flight: B.flight,
  creatives: B.creatives, rotation: B.rotation,
}));

/* Exactly what this edit changes, in the words a seller would use. */

function changeList() {
  if (!B.original) return [];
  const a = B.original, b = snapshot(), out = [];
  if ((a.goal || 0) !== (b.goal || 0)) out.push(`Goal ${num(a.goal)} → ${num(b.goal)}`);
  if (a.flight.starts !== b.flight.starts || a.flight.ends !== b.flight.ends)
    out.push(`Flight ${fmtDate(a.flight.starts)} – ${fmtDate(a.flight.ends)} → ${fmtDate(b.flight.starts)} – ${fmtDate(b.flight.ends)}`);
  if (a.placement !== b.placement || JSON.stringify(a.exposure) !== JSON.stringify(b.exposure))
    out.push('Where in the video changed');
  [['properties'], ['streams'], ['countries'], ['special', 'events'], ['loop', 'loops'],
].forEach(path => {
    const get = o => path.reduce((x, k) => x?.[k], o) || [];
    if (JSON.stringify([...get(a.t)].sort()) !== JSON.stringify([...get(b.t)].sort()))
      out.push(`${TGT_LABEL[path[path.length - 1]]} changed`);
  });
  if (a.t.daypart !== b.t.daypart) out.push(`Daypart → ${invName('dayparts', b.t.daypart)}`);
  if (JSON.stringify(a.creatives) !== JSON.stringify(b.creatives)) out.push('Creatives changed');
  if (a.rotation !== b.rotation) out.push(`Rotation → ${b.rotation}`);
  return out;
}

const TGT_LABEL = { properties: 'Properties', events: 'Special Live', loops: 'Live Streams',
  streams: 'What is playing', countries: 'Countries' };

const canGo = () => {
  if (B.step === 1) return !!B.format && (B.deal_type !== 'impressions' || Number(B.goal) > 0)
    && runningDays().run > 0;
  if (B.step === 2) {
    const KEY = { fast: 'channels', special: 'events', loop: 'loops' };
    const limbo = ['fast', 'special', 'loop'].some(p => B.t.streams.includes(p) && B.zonePick?.[p] && !B.t[p][KEY[p]].length);
    // fail CLOSED: no verdict (still checking, or the check failed) means no Continue
    return !!B.placement && B.t.streams.length > 0 && !limbo
      && !B.checking && !!B.avail && B.avail.verdict !== 'blocked';
  }
  if (B.step === 3) return true;
  return true;
};

function viewBuild() { renderBuild(); }

function renderBuild() {
  const steps = ['What they bought', 'Where it runs', 'How it runs', 'Review'];
  $('main').innerHTML = `
    <div class="head"><button class="back" onclick="go('agreement',{id:'${B.agreement.id}'})">← ${esc(B.agreement.name)}</button></div>
    <div class="head"><h1 class="grow">${B.editing ? 'Edit campaign' : 'Add campaign'}</h1>
      ${B.editing ? `<span class="pill">${esc(statusWord())}</span>` : ''}</div>
    <div class="steprail">${steps.map((t, i) => `
      ${i ? '<span class="bar"></span>' : ''}
      <button class="st ${i + 1 === B.step ? 'on' : i + 1 < B.step ? 'done' : ''}"
        ${i + 1 < B.step ? `onclick="B.step=${i + 1};renderBuild()"` : ''}>
        <span class="n">${i + 1 < B.step ? '✓' : i + 1}</span>${esc(t)}</button>`).join('')}</div>
    <div class="builder ${B.step === 3 ? 'b3' : B.step === 4 ? 'b4' : ''}">
      <div class="card" id="buildBody"></div>
      <aside class="rail" id="buildRail"></aside>
    </div>
    <div class="actbar">
      ${B.step > 1 ? '<button class="btn" onclick="B.step--;renderBuild()">Back</button>' : ''}
      ${B.format && (!B.editing || B.wasDraft)
        ? `<button class="btn" onclick="saveDraft()">Save as draft</button>` : ''}
      <span class="grow"></span>
      <span class="ctx" id="gateCtx">${gateReason()}</span>
      ${B.step < 4
        ? `<button class="btn primary" id="nextBtn" onclick="nextStep()" ${canGo() ? '' : 'disabled'}>Continue</button>`
        : `<button class="btn primary" onclick="${B.editing ? 'saveCampaign()' : 'bookCampaign()'}">${B.editing ? 'Save changes' : 'Book campaign'}</button>`}
    </div>`;
  ({ 1: stepBought, 2: stepWhere, 3: stepCreative, 4: stepReview })[B.step]();
  renderRail();
}

/* What is being built, always in view — including whether it can be promised. */

function renderRail() {
  // step 4's centre IS the summary — a rail beside it would say the same things twice
  if (B.step === 4) { $('buildRail').innerHTML = ''; return; }
  const f = fmt();
  const row = (k, v, quiet) => `<dt>${esc(k)}</dt><dd class="${quiet ? 'q' : ''}">${v}</dd>`;
  const a = B.avail;

  // step 3 turns the rail into the hero preview — and the preview into the playground:
  // click it and every setting unrolls as a pill that cycles live on the player
  if (B.step === 3) {
    const e = B.exposure;
    $('buildRail').innerHTML = `
      <div class="herobox">
        <div class="herohd">Preview
          <button class="link tune ${B.ribbonOpen ? 'on' : ''}" onclick="toggleRibbon()">
            ${B.ribbonOpen ? 'Done' : 'Tune ▾'}</button></div>
        <div class="hero click" id="heroPrev" onclick="toggleRibbon()" title="${B.ribbonOpen ? '' : 'Click to tune'}"></div>
        ${B.ribbonOpen ? ribbonHtml() : `<div class="herocap">${e ? `<b>${scheduleLine(B)}</b>` : ''}</div>`}
      </div>
      <div id="sharingBox">${sharingHtml()}</div>
      ${a?.verdict === 'blocked' ? `<div class="box clash">
        <div class="bh" style="color:var(--red)">Zone already promised</div>
        <div class="cwho">${esc(a.blockers[0].advertiser)} holds part of where this runs.</div>
        <button class="btn" onclick="B.step=2;renderBuild()">Sort it in Where it runs</button></div>` : ''}`;
    paintHero();
    return;
  }

  $('buildRail').innerHTML = `
    <div class="box">
      <div class="bh">This campaign</div>
      <dl>
        ${row('Deal', esc(B.agreement.name))}
        ${row('Advertiser', esc(B.agreement.advertiser))}
        ${row('What plays', f ? esc(f.name) : 'not chosen yet', !f)}
        ${row('Sold as', B.deal_type === 'impressions'
          ? (Number(B.goal) ? `${num(B.goal)} impressions` : 'impressions — no number yet')
          : 'Exclusivity', B.deal_type === 'impressions' && !Number(B.goal))}
        ${B.step > 2 ? row('How often it shows', esc(scheduleLine(B)), !B.exposure) : ''}
        ${B.step > 1 ? row('Where it runs', esc(readbackOf(B.t) || 'Everywhere')) : ''}
        ${row('Runs', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`)}
      </dl>
    </div>
    ${B.step === 2 ? availRailHtml() : ''}`;
}

/* THE ANSWER, ALWAYS IN VIEW — a sticky rail card that reacts as the zone is shaped.
   Same pattern as an ad server's forecast panel: configure on the left, consequences on the right.
   Ways in are quiet rows, not a wall of buttons; every number is counted or arithmetic. */

function availRailHtml() {
  if (B.checking) return `<div class="box availcard"><div class="avh"><span class="dot wait"></span>Checking what is free…</div></div>`;
  const a = B.avail;
  if (!a) return `<div class="box availcard">
    <div class="avh"><span class="dot bad"></span>Couldn’t check</div>
    <div class="avline">A promise we can’t verify isn’t made — booking waits until this answers.</div>
    <button class="way" onclick="runAvailability()">Try again <i>↻</i></button></div>`;

  if (a.verdict === 'blocked') {
    const b = a.blockers[0];
    const sc = b.scope || {};
    const askingExcl = B.deal_type === 'exclusivity';
    /* One sentence carries the claim; the deal peek carries the detail. The held options are
       already greyed out where they live, so there is nothing to list twice here. */
    const feeds = [
      ...(sc.events || []).map(id => invName('events', id)),
      ...(sc.loops || []).map(id => invName('loops', id)),
      ...(sc.channels || []).map(id => invName('channels', id)),
    ];
    const what = feeds.length ? (feeds.length <= 2 ? feeds.join(' and ') : `${feeds.length} of your picks`)
      : sc.properties?.length ? listNames('properties', sc.properties) : 'all properties';
    const when = sc.daypart && sc.daypart !== 'all' ? ` · ${invName('dayparts', sc.daypart).toLowerCase()}s` : '';
    return `<div class="box availcard blocked">
      <div class="avh"><span class="dot bad"></span>${askingExcl ? 'Exclusivity can’t be promised' : 'Already promised'}</div>
      <div class="avline"><b>${esc(b.advertiser)}</b> holds <b>${esc(what)}</b>${when} until <b>${fmtDate(b.until)}</b>${askingExcl ? ' — exclusivity can’t sit over what is already sold' : ''}.</div>
      ${a.blockers.length > 1 ? `<div class="avline quiet">+ ${a.blockers.length - 1} more claim${a.blockers.length > 2 ? 's' : ''} here — the free-from date accounts for all of them.</div>` : ''}
      <div class="ways">
        <button class="way" onclick="moveFlight('${a.free_from}')">Start ${fmtDate(a.free_from)} — free from then <i>→</i></button>
        <div class="way haspick"><span>Pick different dates</span>${pickerHtml('pkFlight', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`, 0, null, flightCalHtml())}</div>
        <button class="way" onclick="peekDeal('${b.agreement_id}')">See their deal <i>→</i></button>
      </div>
    </div>`;
  }

  return fitCardHtml();
}

/* WILL THE PROMISE FIT — the one question this card answers, in the seller's own units.
   The verdict is the title; the gauge is the ask with the part that fits filled in; the arithmetic
   rides on hover, exact to the digit. A shortfall is advice with levers, never a refusal — two
   ordinary campaigns may always share a zone; they simply split what it carries. */

function fitCardHtml(wide) {
  const cap = B.avail?.capacity;
  if (!cap || B.deal_type === 'exclusivity') return '';
  const others = cap.others || [];
  const box = inner => `<div class="box availcard ${wide ? 'wide' : ''}">${inner}</div>`;

  if (!others.length && cap.fit !== 'short') {
    return box(`<div class="avh"><span class="dot ok"></span>Nothing else is booked here</div>
      <div class="avline quiet">The zone is yours as configured.</div>`);
  }
  if (!cap.history_days) {
    return box(`<div class="avh"><span class="dot warn"></span>Sharing this zone</div>
      <div class="avline">${others.map(o => `<b>${esc(o.advertiser)}</b> is owed <span title="${num(o.owed)}">${lk(o.owed)}</span>`).join(' · ')} in your window.</div>
      <div class="avline quiet">Nothing counted here yet — nothing honest to project. Delivery follows the goals.</div>`);
  }

  const { per_day, history_days, supply, committed, free, asked, fit, days_needed } = cap;
  if (!asked) return '';
  const exact = `${num(asked)} asked · ${num(free)} free of ${num(supply)} · ${num(committed)} already promised · ~${num(per_day)}/day over ${history_days} days`;
  const fill = Math.max(0, Math.min(100, (free / asked) * 100));
  const tone = fit === 'comfortable' ? 'ok' : fit === 'tight' ? 'warn' : 'bad';
  const title = fit === 'comfortable' ? 'Fits' : fit === 'tight' ? 'Just fits' : 'Doesn’t all fit';
  const line = fit === 'comfortable'
    ? `Your <b>${lk(asked)}</b> sits inside about <b>${lk(free)}</b> free here.`
    : fit === 'tight'
      ? `Your <b>${lk(asked)}</b> takes nearly all of the ~<b>${lk(free)}</b> free.`
      : `About <b>${lk(free)}</b> of your <b>${lk(asked)}</b> fits here.`;
  const owed = others.length === 1
    ? `${esc(others[0].advertiser)} is owed ${lk(others[0].owed)} of it first`
    : `${others.length} campaigns are owed ${lk(committed)} of it first`;
  const maxDays = Math.round((Date.parse(B.agreement.ends + 'T00:00:00Z') - Date.parse(B.flight.starts + 'T00:00:00Z')) / 864e5) + 1;
  const canExtend = days_needed && days_needed <= 120 && days_needed <= maxDays;

  return box(`
    <div class="avh"><span class="dot ${tone}"></span>${title}</div>
    <div class="fitbar" title="${esc(exact)}"><i class="${tone}" style="width:${fit === 'short' ? fill : 100}%"></i></div>
    <div class="avline" title="${esc(exact)}">${line}</div>
    <div class="avline quiet">${owed} · based on ${history_days} days of counted delivery.</div>
    ${fit === 'short' ? `<div class="ways">
      ${free >= 1000 ? `<button class="way" onclick="trimAsk(${free})">Trim the ask to ${lk(free)} <i>→</i></button>` : ''}
      ${canExtend ? `<button class="way" onclick="extendWindow(${days_needed})">Give it ${days_needed} days <i>→</i></button>` : ''}
    </div>
    <div class="avline quiet">Or press <b>Continue</b> to book it all anyway — every campaign here will then run behind, visibly.</div>` : ''}`);
}

/* The clash, said the way a seller needs it: what collides, and the ways out — starting with the
   narrow fix (drop the contested feed) before the blunt one (wait for the whole thing to end). */
/* THE CLASH, LAID OUT — not a verdict, a negotiation.
   What they hold is shown as the actual claim (their targeting, on chips), because "see the
   targeting" is the first thing a seller asks. The ways in are real controls: the carve keeps
   everything but their zone, the date is a full calendar (a suggestion is not a decision), and
   their deal is one click away. */

function clashBox(a) {
  const b = a.blockers[0];
  const sc = b.scope || {};
  const askingExcl = B.deal_type === 'exclusivity';
  // one sentence carries the claim; the deal peek carries the detail
  const feeds = [
    ...(sc.events || []).map(id => invName('events', id)),
    ...(sc.loops || []).map(id => invName('loops', id)),
    ...(sc.channels || []).map(id => invName('channels', id)),
  ];
  const what = feeds.length ? (feeds.length <= 2 ? feeds.join(' and ') : `${feeds.length} of your picks`)
    : sc.properties?.length ? listNames('properties', sc.properties) : 'all properties';
  const when = sc.daypart && sc.daypart !== 'all' ? ` · ${invName('dayparts', sc.daypart).toLowerCase()}s` : '';
  const more = a.blockers.length - 1;
  return `<div class="box clash claimbox">
    <div class="bh" style="color:var(--red)">${askingExcl ? 'Exclusivity can’t be promised here' : 'This zone is already promised'}</div>
    <div class="cwho"><b>${esc(b.advertiser)}</b> holds <b>${esc(what)}</b>${when} until <b>${fmtDate(b.until)}</b>${askingExcl ? ' — exclusivity can’t sit over what is already sold' : ''}.${more ? ` + ${more} more claim${more > 1 ? 's' : ''} here.` : ''}</div>
    <div class="claimways">
      <button class="btn" onclick="moveFlight('${a.free_from}')">Start ${fmtDate(a.free_from)} — when it frees up</button>
      <span class="ormove"><i>or pick the dates</i>${pickerHtml('pkFlight', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`, 0, null, flightCalHtml())}</span>
      <button class="link" onclick="peekDeal('${b.agreement_id}')">See their deal</button>
    </div>
  </div>`;
}

/* Dropping the contested feeds keeps everything else the seller picked. Leaving All-mode is the
   honest price: after a carve-out the campaign is a named list, not "everything incl. upcoming". */

function nextStep() { B.step++; renderBuild(); if (B.step === 2) runAvailability(); }

/* ---------- step 1 ----------
   Recurrence, kept to the two patterns anyone actually asks for. A day pattern is targeting
   (it survives into availability and the facts), so it lives on B.t.days. */

function syncNext() {
  const b = $('nextBtn');
  if (b) b.disabled = !canGo();
  const c = $('gateCtx');
  if (c) c.textContent = gateReason();
}

/* A greyed button that keeps its reasons to itself reads as broken. Whatever is holding Continue
   back is named right next to it — and when nothing is, the space stays quiet. */
function gateReason() {
  if (B.step === 1) {
    if (B.format && B.deal_type === 'impressions' && !(Number(B.goal) > 0)) return 'Set the impressions number to continue';
    if (B.format && !runningDays().run) return 'No days would run — widen the dates or the days';
    return '';
  }
  if (B.step === 2) {
    if (B.checking) return 'Checking what is free…';
    if (!B.avail) return 'The availability check didn’t answer — try again from the card';
    if (B.avail.verdict === 'blocked') return 'This zone is already promised — the ways out are on the card';
    const KEY = { fast: 'channels', special: 'events', loop: 'loops' };
    const NOUN = { fast: 'channel', special: 'event', loop: 'stream' };
    const stuck = ['fast', 'special', 'loop'].find(p => B.t.streams.includes(p) && B.zonePick?.[p] && !B.t[p][KEY[p]].length);
    if (stuck) return `Pick at least one ${NOUN[stuck]}, or set that viewing back to All`;
    if (B.avail.capacity?.fit === 'short') return 'Continue books the full ask — the shortfall is a warning, not a wall';
  }
  if (B.editing && B.delivered) return `${num(B.delivered)} already delivered — that never changes`;
  return '';
}

/* ---------- step 2: where it runs ----------
   A tree, because the inventory is one: a property owns feeds, and a feed is what gets bought.
   A live feed or a FAST channel IS the placement, so neither offers screens or sections. */

let availTimer = null;

function runAvailability() {
  clearTimeout(availTimer);
  B.checking = true; syncNext();
  availTimer = setTimeout(async () => {
    const r = await API.availability.check({ targeting: B.t, flight: B.flight, deal_type: B.deal_type,
      goal: Number(B.goal) || null, placement: B.placement,
      exposure: B.exposure, exclude_campaign: B.editing || undefined,
      agreement_id: B.agreement?.id });
    // booking is control plane, so an unanswered check fails CLOSED: no verdict, no Continue
    B.avail = r.ok ? r.body : null;
    B.checking = false;
    renderAvail(); renderRail(); syncNext();
    // which options are even worth offering — held or fully-promised ones grey out where they are.
    // repaint only when the gating actually changed, so a search box never loses its focus to it
    API.availability.options({ flight: B.flight, goal: Number(B.goal) || null, placement: B.placement,
      exclude_campaign: B.editing || undefined, agreement_id: B.agreement?.id })
      .then(o => {
        const next = o.ok ? o.body : null;
        const changed = JSON.stringify(next) !== JSON.stringify(B.opts);
        B.opts = next;
        if (changed && B.step === 2) stepWhere();
      });
    // the answer arrives after the repaint that asked for it, so it is patched in rather than
    // triggering another full render of a step the user may be part-way through
    if (applySettledGeometry() && B.step === 3) { stepCreative(); return; }
    const sb = $('sharingBox');
    if (sb) sb.innerHTML = sharingHtml();
  }, 260);
}

function renderAvail() {
  const box = $('availBox');
  if (!box) return;
  if (B.checking) { box.innerHTML = '<div class="smallnote">Checking what is free…</div>'; return; }
  const a = B.avail;
  if (!a) {
    box.innerHTML = `<div class="box clash"><div class="bh">Couldn’t check what’s free</div>
      <div class="cwho">Booking waits until this answers — a promise we can’t verify isn’t made.</div>
      <div class="cways"><button class="btn" onclick="runAvailability()">Try again</button></div></div>`;
    return;
  }
  // one clash card, with the ways out on it — not a message here and different buttons in the rail
  if (a.verdict === 'blocked') { box.innerHTML = clashBox(a); return; }
  box.innerHTML = capacityHtml();
}

/* ROOM IN THIS ZONE — can it carry what is being asked?
   Every number is counted or arithmetic, and the sentence says which. A shortfall never blocks:
   contention is not exclusivity — it offers the levers and lets the seller decide. */
// the review step gets the same card, a size up — one design, one truth

function capacityHtml() { return fitCardHtml(true); }

function trimAsk(n) {
  B.goal = String(n);
  renderRail(); runAvailability(); syncNext();
  toast(`Ask trimmed to ${num(n)}`);
}

function extendWindow(days) {
  B.flight = { starts: B.flight.starts, ends: addDays(B.flight.starts, days - 1) };
  renderRail(); runAvailability();
  toast(`Window extended to ${days} days`);
}

function moveFlight(from) {
  const days = Math.round((Date.parse(B.flight.ends + 'T00:00:00Z') - Date.parse(B.flight.starts + 'T00:00:00Z')) / 864e5);
  B.flight = { starts: from, ends: addDays(from, days) };
  stepWhere(); runAvailability();
  toast('Flight moved');
}

/* ---------- step 3: creatives ----------
   A campaign holds several. Duration already decides which can fill a slot; the rest is a share,
   an optional restriction, and optional dates. Settings live on the ATTACHMENT, so the same file in
   two campaigns can behave differently. */
/* One attached creative in the strip. The whole step's preview reflects whichever is selected,
   so the strip is both the list and the way you flip the hero between them. */

const statusWord = () => B.delivered ? 'Live' : 'Not delivering yet';

/* What this edit actually changes, and anything it would cost. */

function renderDiff() {
  const box = $('diffBox');
  if (!box) return;
  const changes = changeList();
  const warn = [];
  if (B.deal_type === 'impressions' && Number(B.goal) && B.delivered > Number(B.goal))
    warn.push(`The goal is now below the ${num(B.delivered)} already delivered — this campaign will complete the moment you save.`);
  if (B.flight.ends < today())
    warn.push('The flight now ends in the past, so it will stop delivering immediately.');
  box.innerHTML = `<div class="sh"><h2>What changes</h2>
      <span class="aside">${changes.length ? `${changes.length} change${changes.length > 1 ? 's' : ''}` : 'nothing yet'}</span></div>
    ${changes.length
      ? `<ul class="difflist">${changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`
      : '<div class="smallnote">You have not changed anything yet.</div>'}
    ${changes.length ? `<div class="smallnote">The ${num(B.delivered)} already delivered is not altered.
      Reporting shows the change, so the numbers either side of it are not like for like.</div>` : ''}
    ${warn.map(w => `<div class="avail tight"><div class="ah">Worth knowing</div><div>${esc(w)}</div></div>`).join('')}`;
}

async function saveCampaign() {
  const r = await API.campaigns.update(B.editing, campaignBody());
  if (!r.ok) {
    if (r.body?.availability) { B.avail = r.body.availability; B.step = 2; renderBuild(); return toast('That zone is already promised', true); }
    return toast(r.body?.hint || r.body?.error || 'Could not save it', true);
  }
  await refresh();
  B.left = true;   // finishing, not abandoning
  go('agreement', { id: B.agreement.id });
  openCampaignDrawer(B.editing);
  toast(r.body.changes.length ? `Saved — ${r.body.changes.length} change${r.body.changes.length > 1 ? 's' : ''}` : 'Nothing changed');
}

/* A draft can be incomplete and reserves nothing. The zone is only checked when it is activated. */

async function saveDraft() {
  const body = campaignBody();
  body.draft = true;
  const r = B.editing
    ? await API.campaigns.update(B.editing, body)
    : await API.deals.addCampaign(B.agreement.id, body);
  if (!r.ok) return toast(r.body?.hint || r.body?.error || 'Could not save the draft', true);
  await refresh();
  B.left = true;   // finishing, not abandoning
  go('agreement', { id: B.agreement.id });
  openCampaignDrawer((r.body.campaign || r.body).id);
  toast('Saved as a draft — it holds no inventory until you activate it');
}

function campaignBody() {
  return {
    format: B.format, deal_type: B.deal_type,
    goal: Number(B.goal) || null,
    placement: B.placement, exposure: B.exposure, targeting: B.t, flight: B.flight,
    creatives: B.creatives, rotation: B.rotation,
    name: `${fmt().name} — ${B.agreement.name}`,
  };
}

async function bookCampaign() {
  const body = campaignBody();
  const r = await API.deals.addCampaign(B.agreement.id, body);
  if (!r.ok) {
    if (r.body?.availability) { B.avail = r.body.availability; B.step = 2; renderBuild(); return toast('That zone is already promised', true); }
    return toast(r.body?.hint || r.body?.error || 'Could not book it', true);
  }
  await refresh();
  B.left = true;   // finishing, not abandoning
  go('agreement', { id: B.agreement.id });
  openCampaignDrawer(r.body.campaign.id);
  toast('Campaign booked');
}
