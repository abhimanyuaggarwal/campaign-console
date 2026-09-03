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
  document.querySelectorAll('#nav nav button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  render();
}
document.querySelectorAll('#nav nav button').forEach(b => b.onclick = () => {
  if (b.dataset.view === 'reporting') RP.page = 'list';   // the nav item means the list, not wherever you were
  go(b.dataset.view);
});
$('newDeal').onclick = () => newAgreement();

async function refresh() {
  const [ags, crs, advs] = await Promise.all([
    API.deals.list(), API.creatives.list(), API.advertisers.list(),
  ]);
  if (ags.ok) S.agreements = ags.body.agreements;
  if (crs.ok) S.creatives = crs.body.creatives;
  if (advs.ok) S.advertisers = advs.body.advertisers;
}

function render() {
  // the new screen arrives with a short rise rather than a cut
  const m = $('main');
  if (m) { m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); }
  document.body.classList.toggle('has-actbar', S.view === 'build' || S.view === 'upload');
  const views = { agreements: viewAgreements, agreement: viewAgreement, creatives: viewCreatives,
    build: viewBuild, upload: renderUpload, reporting: viewReporting };
  (views[S.view] || viewAgreements)();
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
  S.dialGroups = fmts.body.dial_groups || [];
  S.trackEvents = fmts.body.track_events || [];
  await refresh();
  render();
}
