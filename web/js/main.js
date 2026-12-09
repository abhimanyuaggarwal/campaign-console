/* ═════ main.js — Router, refresh, render, boot. ═════ */

/* WORK IN THE BUILDER THAT WOULD BE LOST: a half-built campaign, or an edit to a booked one with
   changes not yet saved (8 Dec 2026, UAT P13 — edits used to be thrown away without a word). Booking,
   drafting and saving set B.left before they navigate; they are not leaving, they are finishing. */
function unsavedBuild() {
  if (S.view !== 'build' || typeof B === 'undefined' || B.left) return null;
  if (B.editing) return changeList().length ? 'edit' : null;
  return B.format ? 'new' : null;
}

function go(view, params = {}) {
  const unsaved = unsavedBuild();
  if (unsaved) {
    // asked in our own words; the safe answer has the focus, and leaving resumes the navigation
    const n = unsaved === 'edit' ? changeList().length : 0;
    ask(unsaved === 'edit'
      ? { title: `Leave without saving ${n} change${n > 1 ? 's' : ''}?`, confirm: 'Discard changes', cancel: 'Keep editing',
          danger: true, body: 'The campaign stays as it was booked.' }
      : { title: 'Leave this campaign half-built?', confirm: 'Leave it', cancel: 'Stay here', danger: true,
          body: 'Nothing is saved. A draft holds no inventory.' })
      .then(yes => {
        if (yes) { B.left = true; go(view, params); }
        else writeHash(true);    // Back already moved the address; put it back where the work is
      });
    return;
  }
  S.view = view; S.params = params;
  // the room tab stays lit through its own pages: a deal is Deals; a campaign and the builder are
  // Campaigns, wherever they were opened from; the uploader is Creatives
  const room = { agreement: 'agreements', campaign: 'campaigns', build: 'campaigns', upload: 'creatives' }[view] || view;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.view === room));
  render();
}
document.querySelectorAll('#nav a').forEach(a => a.onclick = e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;   // a new tab opens the room by its address
  e.preventDefault();
  if (a.dataset.view === 'reporting') RP.page = 'list';   // the room means the list, not wherever you were
  go(a.dataset.view);
});

/* ================= addresses =================
   Every screen has an address (8 Dec 2026, UAT P3): Back works, reload lands where you were, and a
   campaign, deal or report can be pasted into a ticket. The address is written after every paint
   and read on boot and whenever it changes under us (Back, Forward, a pasted link).

     #campaigns · #campaigns/live · #deals · #creatives · #creatives/upload · #reports · #reports/new
     #campaign/cmp_1007 · #deal/ag_1006 · #report/rep_1001
     #build/ag_1006 (new campaign on a deal) · #edit/cmp_1007 · #copy/cmp_1007
   A listing's filters ride after its screen (9 Dec 2026, UAT O9 — the grammar is filterQuery's in
   controls.js): #creatives?status=needs+fix · #deal/ag_1006?status!=ended&flight=now. Changing a
   filter rewrites the address in place; only a new screen is a step for Back. The Campaigns room's tab
   is part of the screen, so a link to its Live tab opens on Live. */
const LIST_ON = { agreements: 'deals', creatives: 'creatives', agreement: 'campaigns', campaigns: 'book' };

function hashNow() {
  const v = S.view, key = LIST_ON[v];
  return screenNow() + (key ? filterQuery(key) : '');
}
function screenNow() {
  const v = S.view;
  if (v === 'agreements') return '#deals';
  if (v === 'agreement') return `#deal/${S.params.id}`;
  if (v === 'campaign') return `#campaign/${S.params.id}`;
  if (v === 'upload') return '#creatives/upload';
  if (v === 'reporting') return RP.page === 'list' ? '#reports' : RP.id ? `#report/${RP.id}` : '#reports/new';
  if (v === 'build') return B.editing ? `#edit/${B.editing}` : B.dupOf ? `#copy/${B.dupOf}` : `#build/${B.agreement?.id}`;
  if (v === 'campaigns' && BOOK.tab !== BOOK_TABS[0].id) return `#campaigns/${BOOK.tab}`;
  return `#${v || 'campaigns'}`;
}
const screenOf = h => h.split('?')[0];
let routing = false;
function writeHash(again = false) {
  const h = hashNow();
  if (!again && location.hash === h) return;
  // a screen reached by following an address replaces it, and so does a filter changed on the same
  // screen; a new screen reached by a click is a step for Back
  if (routing || screenOf(location.hash) === screenOf(h)) history.replaceState(null, '', h);
  else history.pushState(null, '', h);
}

async function followHash(h = location.hash) {
  if (!h || h === '#' || h === hashNow()) return;
  const [path, query = ''] = h.replace(/^#\/?/, '').split('?');
  const [room, id] = path.split('/');
  routing = true;
  try {
    if (room === 'deals') { filtersFromQuery('deals', query); go('agreements'); }
    else if (room === 'deal' && id) { filtersFromQuery('campaigns', query); FL.campaigns.of = id; go('agreement', { id }); }
    else if (room === 'campaign' && id) go('campaign', { id });
    else if (room === 'creatives' && id === 'upload') uploadCreative();
    else if (room === 'creatives') { filtersFromQuery('creatives', query); go('creatives'); }
    else if (room === 'reports') { if (id === 'new') newReport(); else { RP.page = 'list'; go('reporting'); } }
    else if (room === 'report' && id) await openSavedById(id);
    else if (room === 'build' && id) await buildCampaign(id);
    else if (room === 'edit' && id) await editCampaign(id);
    else if (room === 'copy' && id) await duplicateCampaign(id);
    else if (room === 'campaigns') {
      BOOK.tab = BOOK_TABS.some(t => t.id === id) ? id : BOOK_TABS[0].id;
      filtersFromQuery('book', query); go('campaigns');
    }
    else go('campaigns');
  } finally { routing = false; }
}
window.addEventListener('popstate', () => followHash());
window.addEventListener('hashchange', () => followHash());

/* Reload, Back past the console or closing the tab with work unsaved asks first — the browser's own
   question, the only one a page may ask at that moment (UAT P13). */
window.addEventListener('beforeunload', e => {
  if (!unsavedBuild() && !sheetDirty()) return;
  e.preventDefault(); e.returnValue = '';
});

/* A record's id, with a copy button — Slike counts by it and every support conversation starts
   with one (UAT P3). */
const idChip = id => `<button type="button" class="idchip" onclick="copyId('${esc(id)}')" aria-label="Copy id ${esc(id)}">${esc(id)}<span class="cp" aria-hidden="true">⧉</span></button>`;
async function copyId(id) {
  try { await navigator.clipboard.writeText(id); toast(`Copied ${id}`); }
  catch { toast(id); }
}
// the profile menu is pure DOM state; any click outside it closes it
document.addEventListener('click', e => { if (!e.target.closest('#me')) $('me')?.classList.remove('open'); });

/* THE BAND'S COUNTS — each room says how much it holds. */
function paintNav() {
  const set = (id, n) => { const el = $(id); if (el) el.textContent = n ? String(n) : ''; };
  set('nav-campaigns', S.agreements.reduce((n, a) => n + (a.campaigns || 0), 0));
  set('nav-agreements', S.agreements.length);
  set('nav-creatives', S.creatives.filter(c => c.status !== 'archived').length);
  set('nav-reporting', S.reports.length);
}

/* WHO IS SIGNED IN — initials, the name, and a menu that states the identity and no more. */
function renderMe() {
  const el = $('me');
  if (!el) return;
  el.innerHTML = `
    <button type="button" class="me-btn" onclick="event.stopPropagation();$('me').classList.toggle('open')" aria-haspopup="true">
      <span class="me-av">${esc(initials(USER))}</span>
      <span class="me-who"><span class="me-name">${esc(USER)}</span></span>
      <span class="me-chev">\u25be</span>
    </button>
    <div class="eh-menu me-menu">
      <div class="me-head"><span class="me-hname">${esc(USER)}</span><span class="me-hmail">${esc(USER_EMAIL)}</span></div>
      <div class="eh-item dim">Sign-in is managed outside this console</div>
    </div>`;
}

async function refresh() {
  const [ags, crs, advs, reps] = await Promise.all([
    API.deals.list(), API.creatives.list(), API.advertisers.list(), API.reports.list(),
  ]);
  if (ags.ok) S.agreements = ags.body.agreements;
  if (crs.ok) S.creatives = crs.body.creatives;
  if (advs.ok) S.advertisers = advs.body.advertisers;
  if (reps.ok) S.reports = reps.body.reports;
  paintNav();
}

function render() {
  // a new page opens at its top (8 Dec 2026, UAT polish — the campaign page used to open at whatever
  // depth the editor had been scrolled to); the same page painted again keeps where you were
  const at = screenNow();   // a filter is not a new page
  if (at !== render.at) window.scrollTo(0, 0);
  render.at = at;
  // the new screen arrives with a short rise rather than a cut
  const m = $('main');
  if (m) { m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); }
  const views = { campaigns: viewCampaigns, agreements: viewAgreements, agreement: viewAgreement, campaign: viewCampaign,
    creatives: viewCreatives, build: viewBuild, upload: renderUpload, reporting: viewReporting };
  (views[S.view] || viewCampaigns)();
  writeHash();
}

/* ================= finding things =================
   Every listing gets the same two tools and no more: type to narrow, and a couple of choices that
   answer the question actually being asked ("what is live?", "what is idle?"). The toolbar is
   painted once and only the rows repaint, so the search box never loses the caret mid-word. */

async function boot() {
  const [inv, fmts] = await Promise.all([API.inventory.get(), API.formats.list()]);
  S.inv = inv.body; S.formats = fmts.body.formats; S.placements = fmts.body.placements || [];
  S.rotations = fmts.body.rotations || [];
  S.exposure = fmts.body.exposure || {};
  S.breaks = fmts.body.breaks || [];
  S.dials = fmts.body.dials || [];
  S.layouts = fmts.body.layouts || [];
  S.dialGroups = fmts.body.dial_groups || [];
  S.trackEvents = fmts.body.track_events || [];
  S.languages = fmts.body.languages || [];
  renderMe();
  await refresh();
  // an address that names a screen opens on it; anything else opens on Campaigns
  const asked = location.hash;
  routing = true;
  render();
  routing = false;
  if (asked) await followHash(asked);
}
