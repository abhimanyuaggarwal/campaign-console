/* ═════ builder.js — the campaign editor core: state (B), the ways in, the head, the rail, availability, book/save. ═════

   One page since 2 Dec 2026 (decision 4: ad-ops books campaigns all day, and a four-step wizard is
   for first-timers). Every section is open at once — Campaign · Targeting · Schedule · Creatives
   (builder-where.js, builder-creative.js) — the answer sits beside them in the rail (is the zone
   free, will it fit, what the viewer sees, what this edit changes), and the act is in the sticky head.
   Booking stays control plane: no availability answer, no Book (CLAUDE.md principle 3).

   Four ways in, one state:
     buildCampaign      a new campaign on a deal
     editCampaign       a booked one (ad type and sold-as locked — the check was made on them)
     duplicateCampaign  a new campaign from an old one — same everything, a fresh flight
     startWithCreative  a new campaign around the creative it was started from */

const B = {
  agreement: null, format: null, deal_type: 'impressions', goal: '', name: '',
  t: null, propMode: 'all',
  creatives: [], rotation: 'even', avail: null, checking: false, exposure: null,
};

const BLANK = () => ({
  format: null, deal_type: 'impressions', goal: '', name: '', note: '',
  t: emptyTargeting(), propMode: 'all', placement: null, exposure: null,
  creatives: [], rotation: 'even', avail: null, opts: null, checking: false,
  editing: null, dupOf: null, status: null, delivered: 0, wasDraft: false, original: null,
  formatLocked: false, left: false, backTo: null, from: null, previewOf: null, moreOpen: null, shareOpen: false,
  surfaces: null, changeSeq: null,
});

// a stored campaign, as the editor holds it
const fromCampaign = c => ({
  format: c.format, deal_type: c.deal_type, goal: c.goal || '', name: c.name || '', note: c.note || '',
  t: emptyTargeting(c.targeting),
  placement: c.placement, exposure: { ...(defaultExposure(c.format) || {}), ...(c.exposure || {}) },
  propMode: c.targeting?.properties?.length ? 'pick' : 'all',
  creatives: JSON.parse(JSON.stringify(c.creatives || [])), rotation: c.rotation || 'even',
  flight: { ...c.flight },
});

async function loadCampaign(id) {
  const r = await API.campaigns.get(id);
  if (!r.ok) { toast('Campaign not found', true); return null; }
  const ag = await API.deals.get(r.body.agreement_id);
  if (!ag.ok) { toast('Deal not found', true); return null; }
  return { c: r.body, ag: ag.body };
}

// the page is the Campaigns room's, wherever it was opened from
function enterBuild() {
  S.view = 'build'; S.params = {};
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.view === 'campaigns'));
  render();
  if (B.format) runAvailability();
}

async function buildCampaign(agreementId, from = null) {
  const r = await API.deals.get(agreementId);
  if (!r.ok) return toast('Deal not found', true);
  Object.assign(B, BLANK(), { agreement: r.body, from, flight: { starts: r.body.starts, ends: r.body.ends } });
  enterBuild();
}

// `from` is the room the campaign page was opened from, so finishing returns there too
async function editCampaign(id, from = null) {
  const got = await loadCampaign(id);
  if (!got) return;
  const { c, ag } = got;
  Object.assign(B, BLANK(), fromCampaign(c), {
    agreement: ag, editing: c.id, status: c.status, from, backTo: c.id,
    delivered: c.delivered || 0, wasDraft: c.status === 'draft', surfaces: c.surfaces || null,
  });
  B.original = snapshot();
  enterBuild();
}

/* A NEW CAMPAIGN FROM AN OLD ONE — a new flight, or a near-copy. Everything carries over except
   what cannot: the flight starts today at the earliest (a copy delivers nothing in the past) and
   keeps its length, and a creative that can no longer air is left out, by name. */
async function duplicateCampaign(id, from = null) {
  const got = await loadCampaign(id);
  if (!got) return;
  const { c, ag } = got;
  const len = Math.round((Date.parse(c.flight.ends + 'T00:00:00Z') - Date.parse(c.flight.starts + 'T00:00:00Z')) / 864e5);
  const starts = c.flight.starts > today() ? c.flight.starts : today();
  // same length again, but never past the deal — the deal is the outer wall (the ⋯ menu greys
  // Duplicate once the deal has ended, so there is always a day left to start on)
  const long = c.flight.ends >= starts ? c.flight.ends : addDays(starts, len);
  const ends = long > ag.ends ? ag.ends : long;
  if (starts > ends) return toast(`The deal ended ${fmtDate(ag.ends)}`, true);
  const can = a => ATTACHABLE.includes(S.creatives.find(x => x.id === a.creative_id)?.status);
  const left = (c.creatives || []).filter(a => !can(a));
  Object.assign(B, BLANK(), fromCampaign(c), {
    agreement: ag, dupOf: c.id, from, backTo: c.id, name: `${c.name} (copy)`,
    flight: { starts, ends },
    // an attachment's own dates belonged to the old flight
    creatives: (c.creatives || []).filter(can).map(a => ({ creative_id: a.creative_id, share: a.share ?? null,
      properties: a.properties || [], platforms: a.platforms || [], starts: null, ends: null })),
  });
  enterBuild();
  if (left.length) toast(`Left out: ${left.map(a => S.creatives.find(x => x.id === a.creative_id)?.name || a.creative_id).join(', ')} — can’t air`);
}

async function startWithCreative(id) {
  const agId = selValue('ucAg');
  const c = S.creatives.find(x => x.id === id);
  closeSheet();
  await buildCampaign(agId);
  B.formatLocked = true;
  B.creatives = [blankAttach(c.id)];
  setFormat(c.format, true);
}

const fmt = () => S.formats.find(f => f.id === B.format);

/* the client mirrors the server's shape, so nothing has to translate between them */
function emptyTargeting(from) {
  const t = { streams: ['fast', 'special', 'loop'], properties: [],
    countries: [], daypart: 'all', daypart_by: {}, days: [] };
  if (!from) return t;
  // nothing is bought by name (1 Nov 2026): a stored campaign's named lists, if any, are not carried
  const { fast, special, loop, event, events, ...rest } = from;
  return { ...t, ...rest, daypart_by: { ...(from.daypart_by || {}) },
    streams: (from.streams || t.streams).filter(x => x !== 'vod').map(x => x === 'event' ? 'special' : x) };
}

const snapshot = () => JSON.parse(JSON.stringify({
  name: B.name, goal: Number(B.goal) || null,
  placement: B.placement, exposure: B.exposure, t: B.t, flight: B.flight,
  creatives: B.creatives, rotation: B.rotation,
}));

/* Exactly what this edit changes, in the words the history will keep: the server writes the same lines
   on save (server.js diffOf; run.js holds the words both use) — CHG-01 holds them together. */
function changeList() {
  if (!B.original) return [];
  const a = B.original, b = snapshot(), out = [];
  const rot = id => (S.rotations || []).find(r => r.id === id)?.name || id;
  if ((a.name || '').trim() !== (b.name || '').trim()) out.push(`Renamed to “${b.name.trim() || defaultName()}”`);
  if ((a.goal || 0) !== (b.goal || 0)) out.push(`Goal ${goalWords(a.goal)} → ${goalWords(b.goal)}`);
  if (a.flight.starts !== b.flight.starts || a.flight.ends !== b.flight.ends)
    out.push(`Flight ${fmtDate(a.flight.starts)} – ${fmtDate(a.flight.ends)} → ${fmtDate(b.flight.starts)} – ${fmtDate(b.flight.ends)}`);
  out.push(...targetingLines(a.t, b.t, {
    property: id => invName('properties', id), stream: id => invName('streams', id),
    daypart: id => invName('dayparts', id) }));
  out.push(...dialLines(a.exposure || {}, b.exposure || {}, a.rotation === 'carousel' && b.rotation === 'carousel'));
  out.push(...creativeLines(a.creatives, b.creatives, {
    creative: id => S.creatives.find(c => c.id === id)?.name || id,
    property: id => invName('properties', id), platform: id => invName('platforms', id), day: fmtDate }));
  if (a.rotation !== b.rotation) out.push(rotationLine(a.rotation, b.rotation, b.exposure, rot));
  // in the order they were made (9 Dec 2026 UAT, O5): a line keeps the place it took when it first appeared,
  // and gives it up when it is undone. The history keeps the same lines in the record's fixed order.
  const seen = (B.changeSeq ||= new Map()), key = l => l.split(' ').slice(0, 2).join(' ');
  const now = new Set(out.map(key));
  [...seen.keys()].forEach(k => { if (!now.has(k)) seen.delete(k); });
  out.forEach(l => { if (!seen.has(key(l))) seen.set(key(l), seen.size); });
  return out.sort((x, y) => seen.get(key(x)) - seen.get(key(y)));
}

/* UNDO CHANGES — on the list of what moved, and it puts all of it back to the campaign as saved (9 Dec
   2026: it sat on the Schedule and undid only the schedule while the list beside it named three changes).
   Only an edit has a saved state to go back to, so only an edit has it. */
function undoChanges() {
  if (!B.original) return;
  const o = JSON.parse(JSON.stringify(B.original));
  Object.assign(B, {
    name: o.name || '', goal: o.goal || '', placement: o.placement, exposure: o.exposure, t: o.t,
    flight: o.flight, creatives: o.creatives, rotation: o.rotation,
    propMode: o.t?.properties?.length ? 'pick' : 'all', previewOf: null,
  });
  renderBuild();
  runAvailability();
}

function viewBuild() { renderBuild(); }

// back is where it was opened from: the campaign it edits or copies, else the room or the deal
function builderBack() {
  if (B.backTo) return openCampaign(B.backTo, B.from);
  B.from === 'book' ? go('campaigns') : go('agreement', { id: B.agreement.id });
}

/* THE PAGE — the head carries the act; the sections are painted one by one so a change repaints only
   what it touches (a picker or a field elsewhere never loses its state). */
function renderBuild() {
  const f = fmt();
  const title = B.editing ? 'Edit campaign' : B.dupOf ? 'Duplicate campaign' : 'New campaign';
  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="builderBack()">←</button>
      <div class="eh-title"><h1>${title}</h1>
        <div class="eh-sub">${esc(B.agreement.advertiser || '')} · ${esc(B.agreement.name)}</div></div>
      ${B.editing ? statusPill(B.status) : ''}
      <span class="eh-gap"></span>
      <span class="eh-why" id="gateCtx"></span>
      ${f && (!B.editing || B.wasDraft) ? '<button class="btn ghost" id="draftBtn" onclick="act(\'draft\')">Save as draft</button>' : ''}
      <button class="btn" id="bookBtn" onclick="act('${B.editing ? 'save' : 'book'}')">${B.editing ? 'Save changes' : 'Book campaign'}</button>
    </div>
    <div class="builder">
      <div class="bsecs">
        <section class="card bsec" id="secCampaign"></section>
        ${f ? `<section class="card bsec" id="secWhere"></section>
        <section class="card bsec" id="secCreatives"></section>` : ''}
      </div>
      <aside class="rail" id="buildRail">
        <div id="railDiff"></div>
        <div id="railAvail"></div>
        <div id="railPrev"></div>
      </aside>
    </div>`;
  paintCampaignSec();
  if (f) { paintTargeting(); paintRunSec(); }
  renderRail();
  syncBook();
}

/* ---------- the act ----------
   A greyed button that keeps its reason to itself reads as broken, so the reason sits beside it.
   While the zone is being checked the button waits quietly — the rail says so. */

function gateReason() {
  if (!B.format) return 'Choose the ad type';
  if (B.flight.starts < B.agreement.starts || B.flight.ends > B.agreement.ends)
    return `The deal runs ${fmtDate(B.agreement.starts)} – ${fmtDate(B.agreement.ends)}`;
  if (B.deal_type === 'impressions' && !(Number(B.goal) > 0)) return 'Set the goal';
  if (!runningDays().run) return 'No day in the flight plays';
  if (!B.placement || !B.t.streams.length) return 'Choose the streams';
  if (B.checking) return 'Checking the zone…';
  if (!B.avail) return 'The zone check didn’t answer';
  if (B.avail.verdict === 'blocked') return 'Already promised';
  return '';
}

/* ONE PRESS, ONE BOOKING (8 Dec 2026, UAT P12): from the press until the answer, both acts are locked
   and the pressed one says what it is doing — a double-click used to book twice. */
async function act(kind) {
  if (B.acting) return;
  B.acting = kind; syncBook();
  try { await ({ book: bookCampaign, save: saveCampaign, draft: saveDraft })[kind](); }
  finally { B.acting = null; if (S.view === 'build') syncBook(); }
}

function syncBook() {
  const why = gateReason();
  const b = $('bookBtn'), d = $('draftBtn');
  const busy = B.acting === 'book' || B.acting === 'save';
  if (b) {
    b.disabled = !!why || !!B.acting; b.title = why;
    b.toggleAttribute('aria-busy', busy);
    b.textContent = B.acting === 'book' ? 'Booking…' : B.acting === 'save' ? 'Saving…' : B.editing ? 'Save changes' : 'Book campaign';
  }
  if (d) { d.disabled = !!B.acting; d.toggleAttribute('aria-busy', B.acting === 'draft'); d.textContent = B.acting === 'draft' ? 'Saving…' : 'Save as draft'; }
  const c = $('gateCtx');
  if (c) c.textContent = B.checking ? '' : why;
  paintDaysHint();
  paintRailDiff();
}

/* ---------- the rail ---------- */

function renderRail() { paintRailDiff(); paintRailAvail(); paintRailPreview(); }

function paintRailAvail() {
  const el = $('railAvail');
  if (el) el.innerHTML = B.format ? availRailHtml() : '';
  const sb = $('sharingBox');
  if (sb) sb.innerHTML = sharingHtml();
}

/* What the viewer meets — the selected creative (or the empty slot) in the player, with every
   delivery setting live, and who else takes turns on the strip. */
function paintRailPreview() {
  const el = $('railPrev');
  if (!el) return;
  if (!B.format) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="herobox">
      <div class="hero" id="heroPrev"></div>
      <div class="stage-cap" id="heroCap"></div>
      <div id="sharingBox">${sharingHtml()}</div>
    </div>`;
  paintHero();
}

/* What this edit changes, and anything it would cost — before Save, not after. */
function paintRailDiff() {
  const el = $('railDiff');
  if (!el) return;
  if (!B.editing) { el.innerHTML = ''; return; }
  const changes = changeList();
  const warn = [];
  if (B.deal_type === 'impressions' && Number(B.goal) && B.delivered > Number(B.goal))
    warn.push(`Goal is under the ${num(B.delivered)} delivered — it completes on save`);
  if (B.flight.ends < today()) warn.push('Flight ends in the past — it stops on save');
  el.innerHTML = changes.length || warn.length ? `<div class="box chbox">
      <div class="bh">${changes.length} change${changes.length === 1 ? '' : 's'}${changes.length
        ? '<button class="link" onclick="undoChanges()">Undo changes</button>' : ''}</div>
      ${changes.length ? `<ul class="difflist">${changes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${warn.map(w => `<div class="chwarn">${esc(w)}</div>`).join('')}
    </div>` : '';
}

/* THE ANSWER, ALWAYS IN VIEW — is the zone free, and will the goal fit. Same pattern as an ad
   server's forecast panel: configure on the left, consequences on the right. Every number is
   counted or arithmetic; the ways out are rows on the card. */
function availRailHtml() {
  if (B.checking && !B.avail) return `<div class="box availcard"><div class="avh"><span class="dot wait"></span>Checking the zone…</div></div>`;
  const a = B.avail;
  if (!a) return `<div class="box availcard">
    <div class="avh"><span class="dot bad"></span>Couldn’t check the zone</div>
    <div class="avline">Booking waits for an answer.</div>
    <button class="way" onclick="runAvailability()">Try again <i>↻</i></button></div>`;

  if (a.verdict === 'blocked') {
    const b = a.blockers[0];
    const sc = b.scope || {};
    const askingExcl = B.deal_type === 'exclusivity';
    // one sentence carries the claim; the deal peek carries the detail — the held options are greyed where they sit
    const kinds = sc.streams?.length && sc.streams.length < 3 ? sc.streams.map(s => invName('streams', s)).join(', ') : '';
    const props = sc.properties?.length ? listNames('properties', sc.properties) : 'all properties';
    const what = kinds ? `${kinds} on ${props}` : props;
    const when = sc.daypart && sc.daypart !== 'all' ? ` · ${invName('dayparts', sc.daypart).toLowerCase()}s` : '';
    return `<div class="box availcard blocked">
      <div class="avh"><span class="dot bad"></span>${askingExcl ? 'Exclusivity can’t be promised' : 'Already promised'}</div>
      <div class="avline"><b>${esc(b.advertiser)}</b> holds <b>${esc(what)}</b>${when} until <b>${fmtDate(b.until)}</b>${askingExcl ? ' — exclusivity can’t sit over what is already sold' : ''}.</div>
      ${a.blockers.length > 1 ? `<div class="avline quiet">+ ${a.blockers.length - 1} more claim${a.blockers.length > 2 ? 's' : ''} — the free date counts them all.</div>` : ''}
      <div class="ways">
        ${a.free_from > B.agreement.ends
          ? `<button class="way" disabled title="The deal ends ${fmtDate(B.agreement.ends)}">Free from ${fmtDate(a.free_from)} — after the deal ends</button>`
          : `<button class="way" onclick="moveFlight('${a.free_from}')">Start ${fmtDate(a.free_from)} — free from then <i>→</i></button>`}
        <button class="way" onclick="peekDeal('${b.agreement_id}')">See their deal <i>→</i></button>
      </div>
    </div>`;
  }
  if (B.deal_type === 'exclusivity') return `<div class="box availcard">
    <div class="avh"><span class="dot ok"></span>Free to hold</div>
    <div class="avline quiet">Nobody else is booked here.</div></div>`;
  return fitCardHtml();
}

/* WILL THE GOAL FIT — the verdict is the title; the gauge is the ask with the part that fits filled
   in; the arithmetic rides on hover, exact to the digit. A shortfall warns with levers, never blocks:
   two ordinary campaigns may always share a zone, and the split follows the goals. */
function fitCardHtml() {
  const cap = B.avail?.capacity;
  if (!cap) return '';
  const others = cap.others || [];
  const box = inner => `<div class="box availcard">${inner}</div>`;

  if (!others.length && cap.fit !== 'short') {
    return box(`<div class="avh"><span class="dot ok"></span>Nothing else booked here</div>`);
  }
  if (!cap.history_days) {
    return box(`<div class="avh"><span class="dot warn"></span>Shared zone</div>
      <div class="avline">${others.map(o => `<b>${esc(o.advertiser)}</b> is owed <span title="${num(o.owed)}">${lk(o.owed)}</span>`).join(' · ')} in this flight.</div>
      <div class="avline quiet">No counted viewing here yet — no forecast.</div>`);
  }

  const { per_day, history_days, supply, committed, free, asked, fit, days_needed } = cap;
  if (!asked) return '';
  const exact = `${num(asked)} asked · ${num(free)} free of ${num(supply)} · ${num(committed)} already promised · ~${num(per_day)}/day over ${history_days} days`;
  const fill = Math.max(0, Math.min(100, (free / asked) * 100));
  const tone = fit === 'comfortable' ? 'ok' : fit === 'tight' ? 'warn' : 'bad';
  const title = fit === 'comfortable' ? 'Fits' : fit === 'tight' ? 'Just fits' : 'Doesn’t all fit';
  const line = fit === 'comfortable'
    ? `<b>${lk(asked)}</b> inside ~<b>${lk(free)}</b> free.`
    : fit === 'tight'
      ? `<b>${lk(asked)}</b> takes nearly all of ~<b>${lk(free)}</b> free.`
      : `~<b>${lk(free)}</b> of <b>${lk(asked)}</b> fits.`;
  const owed = !others.length ? '' : others.length === 1
    ? `${esc(others[0].advertiser)} is owed ${lk(others[0].owed)} first · `
    : `${others.length} campaigns are owed ${lk(committed)} first · `;
  const maxDays = Math.round((Date.parse(B.agreement.ends + 'T00:00:00Z') - Date.parse(B.flight.starts + 'T00:00:00Z')) / 864e5) + 1;
  const canExtend = days_needed && days_needed <= 120 && days_needed <= maxDays;
  // a goal someone would write down, and still inside what is free: down to the ten thousand (a lakh's tenth)
  const trimmed = free >= 100000 ? Math.floor(free / 10000) * 10000 : Math.floor(free / 1000) * 1000;

  return box(`
    <div class="avh"><span class="dot ${tone}"></span>${title}</div>
    <div class="fitbar" title="${esc(exact)}"><i class="${tone}" style="width:${fit === 'short' ? fill : 100}%"></i></div>
    <div class="avline" title="${esc(exact)}">${line}</div>
    <div class="avline quiet">${owed}based on ${history_days} days counted</div>
    ${fit === 'short' && (free >= 1000 || canExtend) ? `<div class="ways">
      ${free >= 1000 ? `<button class="way" onclick="trimAsk(${trimmed})">Trim the goal to ${lk(trimmed)} <i>→</i></button>` : ''}
      ${canExtend ? `<button class="way" onclick="extendWindow(${days_needed})">Run it ${days_needed} days <i>→</i></button>` : ''}
    </div>` : ''}
    ${fit === 'short' ? `
    <div class="avline quiet">Booked as it is, ${others.length ? 'every campaign here runs' : 'it runs'} behind.</div>` : ''}`);
}

/* ---------- availability ----------
   Rechecked on every change that moves the zone. An unanswered check fails CLOSED. */

let availTimer = null;

function runAvailability() {
  if (!B.format) return;
  clearTimeout(availTimer);
  B.checking = true; syncBook();
  availTimer = setTimeout(async () => {
    let r = null;
    try {
      r = await API.availability.check({ targeting: B.t, flight: B.flight, deal_type: B.deal_type,
        goal: Number(B.goal) || null, placement: B.placement, format: B.format,
        exposure: B.exposure, exclude_campaign: B.editing || undefined,
        agreement_id: B.agreement?.id });
    } finally {
      // no answer is never a stale answer: the rail says it couldn't check, and Book waits (UAT P14)
      B.avail = r?.ok ? r.body : null;
      B.checking = false;
      if (S.view === 'build') { paintRailAvail(); syncBook(); }
    }
    if (!r?.ok) return;
    // which options are even worth offering — held or fully-promised ones grey out where they are;
    // repaint only when the gating actually changed, so a search box never loses its focus to it
    API.availability.options({ flight: B.flight, goal: Number(B.goal) || null, placement: B.placement, format: B.format,
      exclude_campaign: B.editing || undefined, agreement_id: B.agreement?.id })
      .then(o => {
        const next = o.ok ? o.body : null;
        const changed = JSON.stringify(next) !== JSON.stringify(B.opts);
        B.opts = next;
        if (changed && S.view === 'build') paintTargeting();
      });
  }, 260);
}

function trimAsk(n) { B.goal = String(n); paintCampaignSec(); runAvailability(); }

function extendWindow(days) {
  B.flight = { starts: B.flight.starts, ends: addDays(B.flight.starts, days - 1) };
  paintCampaignSec(); runAvailability();
}

function moveFlight(from) {
  const days = Math.round((Date.parse(B.flight.ends + 'T00:00:00Z') - Date.parse(B.flight.starts + 'T00:00:00Z')) / 864e5);
  const ends = addDays(from, days);
  B.flight = { starts: from, ends: ends > B.agreement.ends ? B.agreement.ends : ends };   // the deal's end is the wall
  paintCampaignSec(); runAvailability();
}

/* ---------- saving ---------- */

// the server's refusal carries the answer it found — put it in the rail, where the ways out are
function refusedZone(r) {
  B.avail = r.body.availability; B.checking = false;
  paintRailAvail(); syncBook();
  toast('That zone is already promised', true);
}

async function saveCampaign() {
  const r = await API.campaigns.update(B.editing, campaignBody());
  if (!r.ok) {
    if (r.body?.availability) return refusedZone(r);
    return toast(r.body?.hint || r.body?.error || 'Could not save it', true);
  }
  await refresh();
  B.left = true;   // finishing, not abandoning
  openCampaign(B.editing, B.from);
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
  B.left = true;
  openCampaign((r.body.campaign || r.body).id, B.from);
  toast('Draft saved');
}

const defaultName = () => `${fmt()?.name || 'Campaign'} — ${B.agreement.name}`;

function campaignBody() {
  return {
    format: B.format, deal_type: B.deal_type,
    goal: Number(B.goal) || null,
    placement: B.placement, exposure: B.exposure, targeting: B.t, flight: B.flight,
    creatives: B.creatives, rotation: B.rotation,
    name: B.name.trim() || defaultName(),
  };
}

async function bookCampaign() {
  if (gateReason()) return;
  const r = await API.deals.addCampaign(B.agreement.id, campaignBody());
  if (!r.ok) {
    if (r.body?.availability) return refusedZone(r);
    return toast(r.body?.hint || r.body?.error || 'Could not book it', true);
  }
  await refresh();
  B.left = true;
  openCampaign(r.body.campaign.id, B.from);
  toast('Campaign booked');
}

// the server answered again after a silence: the zone check that went unanswered runs now (UAT P14)
document.addEventListener('console:back', () => { if (S.view === 'build' && B.format) runAvailability(); });
