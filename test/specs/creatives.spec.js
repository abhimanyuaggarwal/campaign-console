/* ═════ creatives.spec.js — intake, the checks, and the preview. ═════ */

import { test } from '../harness.js';

const J = 'Creatives';

const openCreatives = async (ev, wait) => { await ev(() => go('creatives')); await wait(700); };

test({
  id: 'CV-01', journey: J, tags: ['smoke'],
  title: 'The list carries what a seller sorts by, and nothing they do not',
  given: 'The demo world',
  when: 'The creatives list is opened',
  then: 'Added is a column and the raw file size is not',
  async run({ ev, expect, wait }) {
    await openCreatives(ev, wait);
    const cols = await ev(() => [...document.querySelectorAll('#list-creatives th')].map(t => t.textContent.trim()));
    expect(cols.join(' | '), 'Added').toContain('Added');
    expect(cols.some(c => /^size$/i.test(c)), 'no Size column').toBeFalsy();
  },
});

test({
  id: 'CV-02', journey: J,
  title: 'Filtering by ad type shows exactly the ones of that type',
  given: 'The demo world',
  when: 'The list is filtered to L-band',
  then: 'The visible rows match the number of L-bands on file',
  async run({ ev, expect, wait }) {
    await openCreatives(ev, wait);
    await ev(() => setFilter('creatives', 'format', 'lband'));
    await wait(400);
    const [shown, expected] = await ev(() => [
      document.querySelectorAll('#list-creatives tbody tr').length,
      S.creatives.filter(c => c.format === 'lband').length,
    ]);
    expect(shown, 'rows shown').toBe(expected);
    expect(shown, 'and there are some').toBeAtLeast(1);
  },
});

/* A file from /samples (or drawn on a canvas) handed to the uploader exactly as a drop would hand it. */
const dropSamples = (names, id = 'page') => ({ names, id });
const DROP = async ({ names, id }) => {
  const files = await Promise.all(names.map(async n => {
    if (n.startsWith('canvas:')) {
      const [, w, h] = n.split(':');
      const c = document.createElement('canvas'); c.width = +w; c.height = +h;
      c.getContext('2d').fillRect(0, 0, 10, 10);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      return new File([blob], `drawn_${w}x${h}.png`, { type: 'image/png' });
    }
    const [src, as] = n.split('>');   // "sample.png>freshfizz_x.png" — the name an agency would send it under
    const blob = await (await fetch('/samples/' + src)).blob();
    return new File([blob], as || src, { type: blob.type });
  }));
  await upAdd(id, files);
};

test({
  id: 'CV-03', journey: J, tags: ['smoke'],
  title: 'Upload asks for the files first, and works out what each one is',
  given: 'The upload page',
  when: 'A banner, an L-band, a ticker strip and a video spot are dropped together',
  then: 'No ad-type question comes first; each row names its own type and none fails',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(600);
    expect(await ev(() => document.querySelectorAll('.tile, .kindtile').length), 'no type question first').toBe(0);
    expect(await ev(() => document.querySelector('#fi-page').multiple), 'many files at once').toBeTruthy();
    await ev(DROP, dropSamples(['banner_image.png', 'spare_lband_image.png', 'ticker_artwork.png', 'spot_tata_punch_15s.mp4']));
    await wait(800);
    const types = await ev(() => UPLOADERS.page.rows.map(r => r.format));
    expect(types, 'typed from the files').toEqual(['band', 'lband', 'ticker', 'spot']);
    expect(await ev(() => UPLOADERS.page.rows.every(rowPasses)), 'all pass').toBeTruthy();
    expect(await ev(() => document.querySelectorAll('.ul-row:not(.bad)').length), 'four rows, none failing').toBe(4);
    expect(await ev(() => [...document.querySelectorAll('.ul-row .ul-meta')].map(m => m.textContent.split(' · ')[0])), 'each says what it is')
      .toEqual(['Banner', 'L-band', 'Ticker', 'Video spot']);
  },
});

test({
  id: 'CV-04', journey: J,
  title: 'A file that fails is read as the type it was meant to be: one red line on its row, every miss beside it',
  given: 'The upload page',
  when: 'A 1920 × 300 strip is dropped',
  then: 'It reads as a banner; its row says the size found beside the sizes taken, with Replace; the side lists the check; nothing can be saved',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['canvas:1920:300']));
    await wait(700);
    expect(await ev(() => UPLOADERS.page.rows[0].format), 'read as a banner').toBe('band');
    expect(await ev(() => document.querySelector('.ul-row.bad .ul-problem')?.textContent || ''), 'the number found beside the ones taken')
      .toContain('1920 × 300 — we accept 1920 × 320');
    expect(await ev(() => document.querySelector('.ul-row.bad .btn')?.textContent.trim()), 'fixed where it sits').toBe('Replace');
    expect(await ev(() => document.querySelector('.ul-insp').textContent), 'the side names the check').toContain('Size: 1920 × 300');
    expect(await ev(() => $('upSaveBtn').disabled), 'nothing to save').toBeTruthy();
  },
});

test({
  id: 'CV-05', journey: J, tags: ['smoke'],
  title: 'Saving waits for the advertiser, leaves failing files out, and saving approves',
  given: 'Two passing files and one failing file on the upload page, named nothing that says whose they are',
  when: 'They are saved without an advertiser, then with Freshfizz and a website on each',
  then: 'Save is held, saying why on the button; then two creatives are saved ready, carrying the website — the failing one is not saved',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['banner_image.png', 'spare_lband_image.png', 'canvas:1920:300']));
    await wait(800);
    expect(await ev(() => document.querySelector('.ul-adv .pickbtn').textContent), 'the title asks').toContain('choose advertiser');
    expect(await ev(() => $('upSaveBtn').disabled), 'held').toBeTruthy();
    expect(await ev(() => $('upSaveBtn').title), 'and says why').toBe('Choose the advertiser');
    const before = await ev(() => S.creatives.length);
    await ev(() => { upSetAdvertiser('page', 'adv_1003'); UPLOADERS.page.rows.forEach(r => { r.details.landing_url = 'https://freshfizz.example/diwali'; }); upPaintFoot(UPLOADERS.page); });
    expect(await ev(() => $('upSaveBtn').textContent.trim()), 'the button counts what will be saved').toBe('Save 2');
    await ev(() => upSave('page'));
    await wait(900);
    const saved = await ev(() => S.creatives.filter(c => c.landing_url === 'https://freshfizz.example/diwali').map(c => c.status));
    expect(await ev(() => S.creatives.length) - before, 'two saved').toBe(2);
    expect(saved, 'saving approved them').toEqual(['ready', 'ready']);
    expect(await ev(() => document.querySelector('.ehead h1').textContent), 'the head says so').toContain('2 saved for Freshfizz');
    expect(await ev(() => document.querySelector('.ul-dh h2')?.textContent), 'and the page moves on').toBe('Put them on a campaign');
  },
});

test({
  id: 'CV-06', journey: J,
  title: 'A file that fails offers the template for its type and a file that passes',
  given: 'The upload page',
  when: 'A banner of the wrong size is dropped',
  then: 'Beside it: Replace, the banner template and a banner that passes',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['canvas:1920:300']));
    await wait(700);
    const html = await ev(() => document.querySelector('.ul-insp .ul-fixacts')?.innerHTML || '');
    expect(html, 'the template').toContain('/v2/formats/band/template.svg');
    expect(html, 'and a file that passes').toContain('/samples/banner_image.png');
  },
});

test({
  id: 'CV-07', journey: J, tags: ['smoke'],
  title: 'The preview is our own surface: light, split, with the advertiser stated first',
  given: 'The demo world',
  when: 'A creative is previewed',
  then: 'The player sits on one side and a record on the other, opening with the advertiser',
  async run({ ev, expect, wait }) {
    await ev(() => peekCreative('cr_1011'));
    await wait(1100);
    expect(await ev(() => !document.querySelector('.sheet').classList.contains('dark')), 'light').toBeTruthy();
    expect(await ev(() => !!document.querySelector('.cmmedia') && !!document.querySelector('.cmside')), 'split').toBeTruthy();
    const facts = await ev(() => [...document.querySelectorAll('.cmfact > span')].map(s => s.textContent.trim()));
    expect(facts[0], 'advertiser first').toBe('Advertiser');
    expect(facts.join(' | '), 'and the rest of the record').toContain('Ad type');
    expect(await ev(() => !!document.querySelector('.rch')), 'no platform chips — we do not sell screens').toBeFalsy();
  },
});

test({
  id: 'CV-08', journey: J, tags: ['smoke'],
  title: 'The one action the preview exists for is never out of reach',
  given: 'A creative preview',
  when: 'The sheet is measured',
  then: 'The call to action is on screen and Delete is not offered at all',
  async run({ page, ev, expect, wait }) {
    await page.setViewport({ width: 1280, height: 720 });
    await ev(() => peekCreative('cr_1011'));
    await wait(1100);
    const cta = await ev(() => { const b = document.querySelector('.cmfoot .btn:not(.ghost)'); return b ? b.getBoundingClientRect().bottom <= window.innerHeight + 1 : false; });
    expect(cta, 'CTA in view at 720px').toBeTruthy();
    expect(await ev(() => [...document.querySelectorAll('#cmBody .btn')].some(b => /delete/i.test(b.textContent))), 'no delete').toBeFalsy();
    await page.setViewport({ width: 1440, height: 900 });
  },
});

test({
  id: 'CV-09', journey: J,
  title: 'Putting a creative into a campaign happens in the sheet you are already in',
  given: 'A creative preview',
  when: 'Use in a campaign is pressed',
  then: 'The deal picker replaces the panel in place — no second modal opens',
  async run({ ev, expect, wait }) {
    await ev(() => peekCreative('cr_1011'));
    await wait(1100);
    await ev(() => document.querySelector('.cmfoot .btn:not(.ghost)').click());
    await wait(600);
    expect(await ev(() => !!document.getElementById('cmBody') && !!document.getElementById('ucAg')), 'picker in the same sheet').toBeTruthy();
    expect(await ev(() => document.querySelectorAll('.scrim:not([hidden])').length), 'still one layer').toBe(1);
  },
});

test({
  id: 'CV-10', journey: J,
  title: 'A video creative previews as video, cropped to the shape it will air in',
  given: 'The demo world',
  when: 'An L-band video is previewed',
  then: 'A video element is on the stage with the L-band window cut out of it',
  async run({ ev, expect, wait }) {
    await ev(() => peekCreative('cr_1016'));
    await wait(1400);
    expect(await ev(() => !!document.querySelector('#cmStage video')), 'a video plays').toBeTruthy();
    expect(await ev(() => document.querySelector('#cmStage video')?.getAttribute('style') || ''), 'cropped to the format').toContain('clip-path');
  },
});

test({
  id: 'CV-11', journey: J, scenario: 'no-creative',
  title: 'A live campaign with nothing attached says so where it is seen',
  given: 'A live campaign with no artwork',
  when: 'The deal is opened',
  then: 'Its state reads "No creative" rather than Live',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1004' }));
    await wait(900);
    expect(await ev(() => document.body.innerText), 'stated').toContain('No creative');
  },
});

test({
  id: 'CV-12', journey: J, surface: 'api',
  title: 'A typed ticker is refused by name until the player can draw type; a seeded one reads refused',
  given: 'The demo world, whose library holds a typed Arena ticker',
  when: 'A line of text is posted as a ticker, and the seeded one is read',
  then: '422 TYPED_TEXT_NOT_YET for the post; the seeded record is refused on the Typed text check',
  async run({ api, expect }) {
    const r = await api.post('/v2/creatives', { format: 'ticker', name: 'typed', advertiser_id: 'adv_1001',
      text: 'Maruti Arena. 0% interest till September.' });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('TYPED_TEXT_NOT_YET');
    const seeded = await api.get('/v2/creatives/cr_1012');
    expect(seeded.body.status, 'seeded status').toBe('refused');
    expect(seeded.body.checks[0].label, 'the check').toBe('Typed text');
  },
});

/* ---------- 30 Nov 2026: the mature intake — review, versions, details, archive, the video spot ---------- */

const BANNER = (over = {}) => ({ name: 'qa.png', type: 'image/png', kind: 'image', bytes: 120_000, width: 1920, height: 320, ...over });
const SPOT = (over = {}) => ({ name: 'qa_spot.mp4', type: 'video/mp4', kind: 'video', bytes: 9_400_000,
  width: 1920, height: 1080, duration_s: 15, codec: 'avc1', fps: 25, fps_constant: true,
  audio: true, audio_codec: 'mp4a', loudness_lufs: -16.7, ...over });
const newBanner = (api, over = {}) => api.post('/v2/creatives', { format: 'band', name: 'QA banner',
  advertiser_id: 'adv_1001', file: BANNER(), ...over });
// a live banner campaign of Maruti's, booked fresh with the given creatives (TOI loops — clear of every hold)
const bookBanner = (api, creatives) => api.post('/v2/agreements/ag_1006/campaigns', {
  format: 'band', deal_type: 'impressions', goal: 50000, placement: 'over',
  targeting: { properties: ['toi'], streams: ['loop'] }, creatives });

test({
  id: 'CV-13', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A passing file waits for ad-ops; approving makes it ready, and a rejection must say why',
  given: 'A banner that passes every check',
  when: 'It is saved, rejected without a reason, rejected with one, replaced, and the replacement approved',
  then: 'in review → REASON_REQUIRED → rejected with the reason kept → in review → ready, approver recorded',
  async run({ api, expect }) {
    const c = (await newBanner(api)).body;
    expect(c.status, 'saved').toBe('in review');
    const noWhy = await api.post(`/v2/creatives/${c.id}/reject`, {});
    expect(noWhy.body.error, 'a rejection needs a reason').toBe('REASON_REQUIRED');
    const other = await api.post(`/v2/creatives/${c.id}/reject`, { reason: 'other' });
    expect(other.body.error, '"Something else" needs a line').toBe('NOTE_REQUIRED');
    const no = await api.post(`/v2/creatives/${c.id}/reject`, { reason: 'unreadable', note: 'price line too small' });
    expect(no.body.status, 'rejected').toBe('rejected');
    expect(no.body.review.reason_name, 'the reason travels').toBe('Text too small or too fast to read');
    const again = await api.post(`/v2/creatives/${c.id}/approve`);
    expect(again.body.error, 'nothing left to approve').toBe('NOTHING_TO_REVIEW');
    const v2 = await api.post(`/v2/creatives/${c.id}/versions`, { file: BANNER({ name: 'qa_v2.png' }) });
    expect(v2.body.status, 'a fixed file goes back to review').toBe('in review');
    expect(v2.body.version, 'as version 2 of the same creative').toBe(2);
    const yes = await api.post(`/v2/creatives/${c.id}/approve`);
    expect(yes.body.status, 'approved').toBe('ready');
    expect(yes.body.review.by, 'who approved it').toBe('qa@streamads');
    expect(yes.body.versions.length, 'the rejected version is kept in its history').toBe(1);
  },
});

test({
  id: 'CV-14', journey: J, surface: 'api',
  title: 'Booking does not queue behind review: the campaign waits, then airs on approval',
  given: 'A banner still in review',
  when: 'It is booked on a live campaign, then approved',
  then: 'The campaign reads "awaiting approval", then live — a refused or rejected file still cannot be booked',
  async run({ api, expect }) {
    const c = (await newBanner(api)).body;
    const booked = await bookBanner(api, [{ creative_id: c.id }]);
    expect(booked.status, 'booked').toBe(201);
    const id = booked.body.campaign.id;
    expect(booked.body.campaign.status, 'waiting').toBe('awaiting approval');
    await api.post(`/v2/creatives/${c.id}/approve`);
    expect((await api.get(`/v2/campaigns/${id}`)).body.status, 'airs once approved').toBe('live');
    const r = (await newBanner(api, { name: 'QA reject' })).body;
    await api.post(`/v2/creatives/${r.id}/reject`, { reason: 'quality' });
    const refused = await bookBanner(api, [{ creative_id: r.id }]);
    expect(refused.body.error, 'a rejected file').toBe('CREATIVE_NOT_CLEARED');
    expect(refused.body.hint, 'says why').toContain('rejected in review');
  },
});

test({
  id: 'CV-15', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A corrected file is a new version; the approved one keeps airing until it is approved',
  given: 'The Arena banner (cr_1011), live on TOI FAST',
  when: 'A corrected file is uploaded, the player asks, the fix is approved, and the player asks again',
  then: 'Version 1 airs while version 2 is in review; after approval version 2 airs and version 1 is in the history',
  async run({ api, expect }) {
    const ask = { session_id: 's', property: 'toi', platform: 'web', country: 'India', content_type: 'live',
      ad_playing: false, content_id: 'toi24', at: `${new Date().toISOString().slice(0, 10)}T15:00:00+05:30` };
    const v = await api.post('/v2/creatives/cr_1011/versions', { file: BANNER({ name: 'arena_banner_fixed.png' }) });
    expect(v.status, 'taken').toBe(201);
    expect(v.body.status, 'the creative is still ready').toBe('ready');
    expect(v.body.pending.status, 'the fix waits').toBe('in review');
    expect((await api.post('/v2/serve', ask)).body.creative.version ?? 1, 'still version 1 on air').toBe(1);
    const ok = await api.post('/v2/creatives/cr_1011/approve');
    expect(ok.body.version, 'version 2 is now the one').toBe(2);
    expect(ok.body.file.name, 'with the new file').toBe('arena_banner_fixed.png');
    expect(ok.body.pending, 'nothing waiting').toBe(null);
    expect(ok.body.versions.map(x => x.version), 'version 1 kept').toEqual([1]);
    expect(ok.body.history.map(h => h.changes.join(' ')).join(' | '), 'the history says so').toContain('Approved version 2');
  },
});

test({
  id: 'CV-16', journey: J, surface: 'api',
  title: 'Only what a viewer meets sends a creative back to review',
  given: 'The approved Arena banner (cr_1011)',
  when: 'Its name, labels, language and note change; then its website changes',
  then: 'The first edit stays ready with no new version; the website is version 2, waiting, while version 1 airs',
  async run({ api, expect }) {
    const quiet = await api.patch('/v2/creatives/cr_1011', { name: 'Arena banner', labels: ['Festive', 'festive', 'news'],
      language: ['hi', 'xx'], notes: 'for the news bulletins' });
    expect(quiet.body.status, 'still ready').toBe('ready');
    expect(quiet.body.pending, 'no new version').toBe(null);
    expect(quiet.body.labels, 'labels cleaned').toEqual(['festive', 'news']);
    expect(quiet.body.language, 'unknown language dropped').toEqual(['hi']);
    const bad = await api.patch('/v2/creatives/cr_1011', { landing_url: 'marutisuzuki.example' });
    expect(bad.body.error, 'a website is a full https address').toBe('CREATIVE_DETAILS_INVALID');
    const site = await api.patch('/v2/creatives/cr_1011', { landing_url: 'https://marutisuzuki.example/arena' });
    expect(site.body.status, 'version 1 keeps airing').toBe('ready');
    expect(site.body.pending?.status, 'the website waits for approval').toBe('in review');
    expect(site.body.pending?.landing_url, 'carried by version 2').toBe('https://marutisuzuki.example/arena');
    expect(site.body.landing_url ?? null, 'not on air yet').toBe(null);
  },
});

test({
  id: 'CV-17', journey: J, surface: 'api',
  title: 'When the offer in a creative ends, it stops airing by itself',
  given: 'The approved Arena banner (cr_1011), the only creative on a live campaign',
  when: 'Its offer-ends date is set to yesterday',
  then: 'It reads ended, its campaign has nothing to run, the player gets nothing from it, and it cannot be booked',
  async run({ api, expect }) {
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    const r = await api.patch('/v2/creatives/cr_1011', { ends_on: y });
    expect(r.body.status, 'ended').toBe('ended');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.status, 'campaign').toBe('no creative');
    const ask = { session_id: 's', property: 'toi', platform: 'web', country: 'India', content_type: 'live',
      ad_playing: false, content_id: 'toi24', at: `${new Date().toISOString().slice(0, 10)}T15:00:00+05:30` };
    expect((await api.post('/v2/serve', ask)).body.answer, 'not served').toBe('none');
    const b = await bookBanner(api, [{ creative_id: 'cr_1011' }]);
    expect(b.body.hint, 'refused by name').toContain('offer that has ended');
  },
});

test({
  id: 'CV-18', journey: J, surface: 'api',
  title: 'Archive keeps the library clean without taking anything off air',
  given: 'The Arena banner on a live campaign, and an unused banner',
  when: 'Both are archived, then the unused one is restored',
  then: 'The live one is refused with the campaign named; the unused one archives, cannot be booked, and comes back ready',
  async run({ api, expect }) {
    const held = await api.post('/v2/creatives/cr_1011/archive');
    expect(held.body.error, 'refused').toBe('CREATIVE_IN_USE');
    expect(held.body.hint, 'names the campaign').toContain('Arena banner — news and business');
    const a = await api.post('/v2/creatives/cr_1018/archive');
    expect(a.body.status, 'archived').toBe('archived');
    expect((await bookBanner(api, [{ creative_id: 'cr_1018' }])).body.hint, 'out of every picker').toContain('archived');
    const back = await api.post('/v2/creatives/cr_1018/restore');
    expect(back.body.status, 'restored').toBe('ready');
  },
});

test({
  id: 'CV-19', journey: J, surface: 'api', tags: ['smoke'],
  title: 'The file says what ad type it is — nobody has to pick before dropping it',
  given: 'Five files with nothing said about them',
  when: 'Each is previewed without a format',
  then: 'Strip → banner, 16:9 still → L-band, 120-px strip → ticker, 16:9 MP4 with sound → video spot; every type carries its own verdict',
  async run({ api, expect }) {
    const guess = async file => (await api.post('/v2/creatives/preview', { file })).body;
    expect((await guess(BANNER())).format, 'strip').toBe('band');
    expect((await guess(BANNER({ width: 1920, height: 1080 }))).format, '16:9 still').toBe('lband');
    expect((await guess(BANNER({ width: 3840, height: 120 }))).format, 'ticker strip').toBe('ticker');
    const spot = await guess(SPOT());
    expect(spot.format, 'film with sound').toBe('spot');
    expect(spot.sure, 'and only a spot — an overlay clip is at most 6 MB').toBe(true);
    const muted = await guess(SPOT({ audio: false, bytes: 2_000_000, loudness_lufs: undefined }));
    expect(muted.format, 'a short muted 16:9 clip is an L-band').toBe('lband');
    expect(muted.fits.find(f => f.format === 'spot').checks.find(c => !c.ok).label, 'and says why it is not a spot').toBe('Sound');
    const dup = await guess({ ...SPOT(), sha256: '169c853bfb11ba3e792bf19fff174d0f2367f10ceb86b05f5eef8c17c1561c22' });
    expect(dup.duplicate_of?.name, 'a file already in the library is named').toBe('Arena — 20s spot');
  },
});

test({
  id: 'CV-20', journey: J, surface: 'api',
  title: 'A video spot is refused for what it is, with the number found beside the number needed',
  given: 'A 1080p H.264 spot with sound',
  when: 'It is offered silent, at 34 seconds, in HEVC, at 640 × 480 and at 12 fps',
  then: 'Each is refused on its own check; loudness is shown as measured and never refused',
  async run({ api, expect }) {
    const failing = async (file, label) => (await api.post('/v2/creatives/preview', { format: 'spot', file }))
      .body.checks.find(c => c.label === label);
    expect((await failing(SPOT({ audio: false }), 'Sound')).detail, 'silent').toContain('no sound track');
    expect((await failing(SPOT({ loudness_lufs: -99 }), 'Sound')).detail, 'a silent track').toContain('silent');
    expect((await failing(SPOT({ duration_s: 34.2 }), 'Length')).detail, 'too long').toContain('34.2s — a spot runs 5 to 30 seconds');
    expect((await failing(SPOT({ codec: 'hvc1' }), 'Codec')).detail, 'codec').toContain('HEVC — a spot must be H.264');
    expect((await failing(SPOT({ width: 640, height: 480 }), 'Size')).detail, 'shape').toContain('16:9');
    expect((await failing(SPOT({ fps: 12 }), 'Frame rate')).detail, 'frame rate').toContain('12 fps — we take');
    const loud = await failing(SPOT({ loudness_lufs: -9.5 }), 'Sound');
    expect(loud.ok, 'loud is fine — Slike evens it').toBe(true);
    expect(loud.detail, 'the number shown').toContain('-9.5 LUFS');
  },
});

test({
  id: 'CV-21', journey: J, surface: 'api',
  title: 'A spot is processing until Slike answers, and nobody can approve it before then',
  given: 'A spot that passes every check',
  when: 'It is saved, approved too early, then Slike reports its copies',
  then: 'processing → STILL_PROCESSING → in review, with the copies recorded',
  async run({ api, expect }) {
    const c = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001', file: SPOT() })).body;
    expect(c.status, 'processing').toBe('processing');
    expect((await api.post(`/v2/creatives/${c.id}/approve`)).body.error, 'too early').toBe('STILL_PROCESSING');
    const none = await api.post(`/v2/creatives/${c.id}/encoded`, { version: 1, renditions: [] });
    expect(none.body.error, 'Slike must say what it made').toBe('RENDITIONS_REQUIRED');
    const done = await api.post(`/v2/creatives/${c.id}/encoded`, { version: 1, renditions: [
      { width: 1920, height: 1080, kbps: 4000, url: 'https://cdn.example/1080.mp4' },
      { width: 640, height: 360, kbps: 400, url: 'https://cdn.example/360.mp4' }] });
    expect(done.body.status, 'ready for review').toBe('in review');
    expect(done.body.encoding.renditions.length, 'copies recorded').toBe(2);
  },
});

test({
  id: 'CV-22', journey: J, surface: 'api',
  title: 'A creative only ever goes on a campaign of its own ad type',
  given: 'The approved Arena 20s spot (cr_1023)',
  when: 'It is put on a banner campaign',
  then: 'Refused CREATIVE_WRONG_FORMAT, naming what the campaign plays',
  async run({ api, expect }) {
    const r = await bookBanner(api, [{ creative_id: 'cr_1023' }]);
    expect(r.body.error, 'error').toBe('CREATIVE_WRONG_FORMAT');
    expect(r.body.hint, 'hint').toContain('Banner creatives only');
  },
});

test({
  id: 'CV-23', journey: J, tags: ['smoke'],
  title: 'The review queue is one click from the library, and approving moves a creative on',
  given: 'The demo world: a new L-band in review and a live L-band with a fix waiting',
  when: 'Needs review is pressed, the new one is opened and approved',
  then: 'The list narrows to the two waiting; after approval it reads Ready and the queue counts one',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives'));
    await wait(600);
    await ev(() => document.querySelector('.queuebtn').click());
    await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-creatives tbody tr').length), 'two waiting').toBe(2);
    await ev(() => peekCreative('cr_1025'));
    await wait(1000);
    expect(await ev(() => document.querySelector('#cmFoot').textContent), 'the decision is the foot').toContain('Approve');
    await ev(() => approveCreative());
    await wait(900);
    expect(await ev(() => document.querySelector('.cmhead .pill').textContent.trim()), 'approved').toBe('Ready');
    expect(await ev(() => document.querySelector('.queuebtn b')?.textContent), 'one left').toBe('1');
  },
});

test({
  id: 'CV-24', journey: J,
  title: 'Inside a campaign, a file of another ad type is named for what it is and never attached',
  given: 'A video-spot campaign being built for Tata',
  when: 'Upload new is used with a spot and a banner',
  then: 'The banner row says it is a banner; only the spot is offered to the campaign',
  async run({ ev, expect, wait }) {
    await ev(() => buildCampaign('ag_1008'));
    await wait(700);
    await ev(() => { setFormat('spot'); B.step = 3; renderBuild(); addNewCreative(); });
    await wait(500);
    await ev(DROP, { names: ['spot_tata_punch_15s.mp4', 'banner_image.png'], id: 'inline' });
    await wait(900);
    expect(await ev(() => document.querySelectorAll('.ul-row')[1].querySelector('.ul-problem')?.textContent || ''), 'named').toContain('This is a Banner');
    expect(await ev(() => $('upfoot-inline').textContent), 'one offered').toContain('Add 1');
    expect(await ev(() => saveable(UPLOADERS.inline).length), 'only the spot').toBe(1);
    await ev(() => { closeSheet(); B.left = true; });
  },
});

test({
  id: 'CV-25', journey: J,
  title: 'A rejected creative is fixed in its own sheet, and saving the fix puts it back on air',
  given: 'The rejected Freshfizz Diwali banner (cr_1026)',
  when: 'Replace file is pressed in its sheet and a passing banner is dropped and saved',
  then: 'The sheet never closes; the creative comes back as version 2, ready — saving approves',
  async run({ ev, expect, wait }) {
    await ev(() => peekCreative('cr_1026'));
    await wait(1000);
    expect(await ev(() => document.querySelector('.cmstate.no')?.textContent || ''), 'the reason is shown').toContain('Text too small');
    await ev(() => startReplace());
    await wait(300);
    await ev(DROP, { names: ['banner_gif.gif'], id: 'cmrep' });
    await wait(800);
    await ev(() => upSave('cmrep'));
    await wait(1200);
    expect(await ev(() => document.querySelectorAll('.scrim:not([hidden])').length), 'still one sheet').toBe(1);
    expect(await ev(() => document.querySelector('.cmhead .pill').textContent.trim()), 'ready').toBe('Ready');
    expect(await ev(() => document.querySelector('.cmwho span').textContent), 'version 2').toContain('version 2');
  },
});

/* ═════ Saving approves (decision 2, 1 Dec 2026). Ad-ops is the only user and the uploader is
   the approver, so the upload screen's Save is the approval: a still airs at once, a spot the moment
   Slike answers. A new version saved the same way replaces the one on air — a spot's after Slike,
   with the old one airing until then. ═════ */

const COPIES = { renditions: [{ width: 1920, height: 1080, kbps: 4000, url: 'https://cdn.example/1080.mp4' }] };

test({
  id: 'CV-26', journey: J, surface: 'api',
  title: 'Saving approves: a still is ready at once, a spot the moment Slike answers',
  given: 'A banner and a spot that pass every check',
  when: 'Each is saved with the uploader’s approval, and Slike reports the spot’s copies',
  then: 'The banner is ready on save; the spot is processing, then ready with no second step; the history says who approved',
  async run({ api, expect }) {
    const b = (await api.post('/v2/creatives', { format: 'band', name: 'QA banner', advertiser_id: 'adv_1003', file: BANNER(), approve: true })).body;
    expect(b.status, 'banner').toBe('ready');
    expect(b.history[0].changes[0], 'history').toContain('approved');
    const s = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001', file: SPOT(), approve: true })).body;
    expect(s.status, 'spot, while Slike works').toBe('processing');
    const done = (await api.post(`/v2/creatives/${s.id}/encoded`, { version: 1, ...COPIES })).body;
    expect(done.status, 'spot, after Slike').toBe('ready');
  },
});

test({
  id: 'CV-27', journey: J, surface: 'api',
  title: 'A new version saved by ad-ops goes on air at once; a spot’s waits for Slike while the old one airs',
  given: 'The live Arena banner (cr_1011) and the live Arena 20s spot (cr_1023)',
  when: 'Each gets a new file saved with approval, and Slike reports the new spot',
  then: 'The banner is on version 2 with nothing waiting; the spot keeps version 1 on air until Slike answers, then version 2 airs',
  async run({ api, expect }) {
    const b = (await api.post('/v2/creatives/cr_1011/versions', { file: BANNER({ width: 1280, height: 214 }), approve: true })).body;
    expect(b.version, 'banner on air').toBe(2);
    expect(b.pending, 'nothing waiting').toBe(null);
    expect(b.status, 'banner').toBe('ready');
    const s = (await api.post('/v2/creatives/cr_1023/versions', { file: SPOT(), approve: true })).body;
    expect(s.version, 'version 1 still airs').toBe(1);
    expect(s.pending?.status, 'version 2 with Slike').toBe('processing');
    const after = (await api.post('/v2/creatives/cr_1023/encoded', { version: 2, ...COPIES })).body;
    expect(after.version, 'version 2 on air').toBe(2);
    expect(after.pending, 'nothing waiting').toBe(null);
    expect(after.status, 'spot').toBe('ready');
  },
});

test({
  id: 'CV-28', journey: J,
  title: 'Upload ends on the campaign: the advertiser comes from the file names, a column head sets every file, Save approves',
  given: 'Two Freshfizz L-bands, named the way an agency sends them',
  when: 'They are dropped, Hindi is set for all from the Language head, they are saved and added to the cricket L-band',
  then: 'The title reads Freshfizz on its own; both carry Hindi; the cricket campaign is offered and now rotates three creatives',
  async run({ api, ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['spare_lband_image.png>freshfizz_diwali_lband.png', 'lband_gif.gif>freshfizz_diwali_lband_animated.gif']));
    await wait(1000);
    expect(await ev(() => UPLOADERS.page.advertiser_id), 'read from the names').toBe('adv_1003');
    expect(await ev(() => document.querySelector('.ul-adv .pickbtn').textContent), 'in the title').toContain('Freshfizz');
    await ev(() => upAllLang('page', 'hi'));
    expect(await ev(() => UPLOADERS.page.rows.every(r => r.details.language.includes('hi'))), 'for all').toBeTruthy();
    await ev(() => upSave('page'));
    await wait(1400);
    const camps = await ev(() => [...document.querySelectorAll('.ul-camp b')].map(b => b.textContent));
    expect(camps, 'its L-band campaigns').toContain('L-band through the cricket');
    await ev(() => [...document.querySelectorAll('.ul-camp')].find(r => /cricket/.test(r.textContent)).querySelector('.btn').click());
    await wait(1000);
    expect(await ev(() => document.querySelector('.ul-ok')?.textContent || ''), 'said in place').toContain('In rotation');
    expect((await api.get('/v2/campaigns/cmp_1005')).body.creatives.length, 'now rotating three').toBe(3);
  },
});
