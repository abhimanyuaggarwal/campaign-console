/* ═════ main.js — Router, refresh, render, boot. ═════ */

function go(view, params = {}) {
  /* A half-built campaign dies silently if any navigation repaints over it — so leaving mid-build
     asks once. Booking, drafting and editing set B.left before they navigate; they are not leaving,
     they are finishing. */
  if (S.view === 'build' && typeof B !== 'undefined' && B.format && !B.left && !B.editing) {
    // the question is asked in our own words, and answering it resumes the navigation
    ask({ title: 'Leave this campaign half-built?', confirm: 'Leave it', cancel: 'Stay here',
      body: 'Nothing here is saved yet. <b>Save as draft</b> keeps it without holding any inventory.' })
      .then(yes => { if (yes) { B.left = true; go(view, params); } });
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
  e.preventDefault();
  if (a.dataset.view === 'reporting') RP.page = 'list';   // the room means the list, not wherever you were
  go(a.dataset.view);
});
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
  // the new screen arrives with a short rise rather than a cut
  const m = $('main');
  if (m) { m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); }
  document.body.classList.toggle('has-actbar', S.view === 'build' || S.view === 'upload');
  const views = { campaigns: viewCampaigns, agreements: viewAgreements, agreement: viewAgreement, campaign: viewCampaign,
    creatives: viewCreatives, build: viewBuild, upload: renderUpload, reporting: viewReporting };
  (views[S.view] || viewCampaigns)();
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
  S.dials = fmts.body.dials || [];
  S.layouts = fmts.body.layouts || [];
  S.dialGroups = fmts.body.dial_groups || [];
  S.trackEvents = fmts.body.track_events || [];
  S.languages = fmts.body.languages || [];
  S.rejectReasons = fmts.body.reject_reasons || [];
  renderMe();
  await refresh();
  render();
}
