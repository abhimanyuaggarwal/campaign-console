/* ═════ creatives.spec.js — intake, the checks, and the preview. ═════ */

import { test } from '../harness.js';

const J = 'Creatives';

const openCreatives = async (ev, wait) => { await ev(() => go('creatives')); await wait(700); };

test({
  id: 'CV-01', journey: J, tags: ['smoke'],
  title: 'The list carries what ad-ops sorts by, and nothing they do not',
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
    expect(await ev(() => [...document.querySelectorAll('.ul-row')].map(r => r.querySelector('.ul-type, .pickbtn .lbl').textContent.trim())), 'each says what it is, in its Type column')
      .toEqual(['Banner', 'L-band', 'Ticker', 'Video spot']);
  },
});

test({
  id: 'CV-04', journey: J,
  title: 'A file that fails is read as the type it was meant to be: one red line on its row, every miss beside it',
  given: 'The upload page',
  when: 'A 1920 × 300 strip is dropped',
  then: 'It reads as a banner; its row says the size found beside the sizes taken, with Replace; its side sheet lists the check it missed; nothing can be saved',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['canvas:1920:300']));
    await wait(700);
    expect(await ev(() => UPLOADERS.page.rows[0].format), 'read as a banner').toBe('band');
    expect(await ev(() => document.querySelector('.ul-row.bad .ul-problem')?.textContent || ''), 'the number found beside the ones taken')
      .toContain('1920 × 300 — we accept 1920 × 320');
    expect(await ev(() => document.querySelector('.ul-row.bad .btn')?.textContent.trim()), 'fixed where it sits').toBe('Replace');
    await ev(() => document.querySelector('.ul-row.bad').click());
    await wait(300);
    expect(await ev(() => document.querySelector('#upSideBody .ul-checks li.no')?.textContent || ''), 'the sheet names the check').toContain('Size1920 × 300');
    await ev(() => closeSheet());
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
    expect(await ev(() => document.querySelector('#adv-page .pickbtn').textContent), 'the field asks').toContain('Choose');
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
  then: 'Its side sheet: Replace, the banner template and a banner that passes',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['canvas:1920:300']));
    await wait(700);
    await ev(() => document.querySelector('.ul-row.bad').click());
    await wait(300);
    const html = await ev(() => document.querySelector('#upSideBody .ul-fixacts')?.innerHTML || '');
    await ev(() => closeSheet());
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
  title: 'A ticker is always a strip: a typed line the console drew passes as the strip it became and keeps its words; a line with no strip is refused by name',
  given: 'The demo world, whose library holds a typed Arena ticker from before the console drew strips',
  when: 'A 120-px strip carrying the line it was drawn from is previewed and saved; a bare line is posted; the seeded one is read',
  then: 'The strip passes the strip checks and the record carries the line; 422 TYPED_TEXT_NOT_YET for the bare line; the seeded record needs a fix, on the Typed text check',
  async run({ api, expect }) {
    const drawn = { name: 'maruti-arena.png', type: 'image/png', kind: 'image', bytes: 48_000, width: 2560, height: 120,
      text: 'Maruti Arena. 0% interest till September.' };
    const p = await api.post('/v2/creatives/preview', { format: 'ticker', file: drawn });
    expect(p.body.checks.every(c => c.ok), 'the strip the console drew passes the strip checks').toBe(true);
    expect(p.body.checks.map(c => c.label), 'checked as a strip').toEqual(['File type', 'File size', 'Height', 'Width', 'Colour']);
    const saved = await api.post('/v2/creatives', { format: 'ticker', name: 'Arena typed', advertiser_id: 'adv_1001', file: drawn });
    expect(saved.status, 'saved').toBe(201);
    expect(saved.body.file.text, 'the line rides the record').toBe(drawn.text);
    expect(saved.body.status, 'ready — saving is the approval').toBe('ready');
    const r = await api.post('/v2/creatives', { format: 'ticker', name: 'typed', advertiser_id: 'adv_1001',
      text: 'Maruti Arena. 0% interest till September.' });
    expect(r.status, 'a bare line').toBe(422);
    expect(r.body.error, 'error').toBe('TYPED_TEXT_NOT_YET');
    const seeded = await api.get('/v2/creatives/cr_1012');
    expect(seeded.body.status, 'seeded status').toBe('needs fix');
    expect(seeded.body.checks[0].label, 'the check').toBe('Typed text');
  },
});

/* ---------- 30 Nov 2026: the mature intake — versions, details, archive, the video spot ----------
   Since 1 Dec 2026 saving is the approval (decision 2): there is no review step. */

const BANNER = (over = {}) => ({ name: 'qa.png', type: 'image/png', kind: 'image', bytes: 120_000, width: 1920, height: 320, ...over });
const SPOT = (over = {}) => ({ name: 'qa_spot.mp4', type: 'video/mp4', kind: 'video', bytes: 9_400_000,
  width: 1920, height: 1080, duration_s: 15, codec: 'avc1', fps: 25, fps_constant: true,
  audio: true, audio_codec: 'mp4a', loudness_lufs: -16.7, ...over });
// what Slike says when it has made a spot's copies
const COPIES = { renditions: [{ width: 1920, height: 1080, kbps: 4000, url: 'https://cdn.example/1080.mp4' }] };
const newBanner = (api, over = {}) => api.post('/v2/creatives', { format: 'band', name: 'QA banner',
  advertiser_id: 'adv_1001', file: BANNER(), ...over });
// a live banner campaign of Maruti's, booked fresh with the given creatives (TOI loops — clear of every hold)
const bookBanner = (api, creatives) => api.post('/v2/agreements/ag_1006/campaigns', {
  format: 'band', deal_type: 'impressions', goal: 50000, placement: 'over',
  targeting: { properties: ['toi'], streams: ['loop'] }, creatives });
// the same for a video spot, on pre-roll
const bookSpot = (api, creatives) => api.post('/v2/agreements/ag_1006/campaigns', {
  format: 'spot', deal_type: 'impressions', goal: 50000, placement: 'preroll',
  targeting: { properties: ['toi'], streams: ['loop'] }, creatives });

test({
  id: 'CV-13', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Saving is the approval: a passing file is ready at once, and nothing approves or rejects',
  given: 'A banner that passes every check',
  when: 'It is saved, and the approve and reject routes the console used to have are called',
  then: 'Ready on save with one history line naming who saved it; both routes are gone and no reject reasons are offered',
  async run({ api, expect }) {
    const c = (await newBanner(api)).body;
    expect(c.status, 'saved').toBe('ready');
    expect(c.history.map(h => h.changes.join(' · ')), 'one line').toEqual(['Uploaded · version 1']);
    expect(c.history[0].by, 'who saved it').toBe('qa@streamads');
    expect('review' in c, 'no review on the record').toBeFalsy();
    expect((await api.post(`/v2/creatives/${c.id}/approve`)).status, 'no approve').toBe(404);
    expect((await api.post(`/v2/creatives/${c.id}/reject`, { reason: 'quality' })).status, 'no reject').toBe(404);
    expect('reject_reasons' in (await api.get('/v2/formats')).body, 'no reasons').toBeFalsy();
  },
});

test({
  id: 'CV-14', journey: J, surface: 'api',
  title: 'Booking never waits on Slike: the campaign reads creative processing, then airs; a spot Slike could not encode cannot be booked',
  given: 'A spot still with Slike, and one Slike could not encode',
  when: 'The first is booked on pre-roll and Slike makes its copies; the second is booked',
  then: '"creative processing" (flagged in the Campaigns room), then live; the second is refused CREATIVE_NOT_CLEARED — it needs a fix',
  async run({ api, expect }) {
    const s = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001', file: SPOT() })).body;
    const booked = await bookSpot(api, [{ creative_id: s.id }]);
    expect(booked.status, 'booked').toBe(201);
    const id = booked.body.campaign.id;
    expect(booked.body.campaign.status, 'waiting on Slike').toBe('creative processing');
    const row = (await api.get('/v2/campaigns')).body.campaigns.find(x => x.id === id);
    expect(row?.attention?.kind, 'the room flags it').toBe('creative_processing');
    await api.post(`/v2/creatives/${s.id}/encoded`, { version: 1, ...COPIES });
    expect((await api.get(`/v2/campaigns/${id}`)).body.status, 'airs once Slike answers').toBe('live');
    const f = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot 2', advertiser_id: 'adv_1001',
      file: SPOT({ name: 'qa_spot_2.mp4' }) })).body;
    const failed = (await api.post(`/v2/creatives/${f.id}/encoded`, { version: 1, ok: false,
      error: 'Slike could not read the sound track' })).body;
    expect(failed.status, 'Slike could not').toBe('needs fix');
    const refused = await bookSpot(api, [{ creative_id: f.id }]);
    expect(refused.body.error, 'refused').toBe('CREATIVE_NOT_CLEARED');
    expect(refused.body.hint, 'says why').toContain('needs a fix');
  },
});

test({
  id: 'CV-15', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A corrected file goes on air the moment it is saved; the one it replaces is kept',
  given: 'The Arena banner (cr_1011), live on TOI FAST',
  when: 'A corrected file is saved and the player asks',
  then: 'The player is handed version 2 at once; version 1 is in the history, replaced by version 2',
  async run({ api, expect }) {
    const ask = { session_id: 's', property: 'toi', platform: 'web', country: 'India', content_type: 'live',
      ad_playing: false, content_id: 'toi24', at: `${new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}T15:00:00+05:30` };
    const v = await api.post('/v2/creatives/cr_1011/versions', { file: BANNER({ name: 'arena_banner_fixed.png', width: 1280, height: 214 }) });
    expect(v.status, 'taken').toBe(201);
    expect(v.body.version, 'version 2 is the one').toBe(2);
    expect(v.body.file.name, 'with the new file').toBe('arena_banner_fixed.png');
    expect(v.body.pending, 'nothing waiting').toBe(null);
    expect((await api.post('/v2/serve', ask)).body.creative.width, 'the player gets the new file').toBe(1280);
    expect(v.body.versions.map(x => `${x.version} ${x.retired}`), 'version 1 kept').toEqual(['1 replaced by version 2']);
    expect(v.body.history.map(h => h.changes.join(' ')).join(' | '), 'the history says so').toContain('Version 2 · New file — on air');
  },
});

test({
  id: 'CV-16', journey: J, surface: 'api',
  title: 'Only what a viewer meets makes a new version — and it airs at once',
  given: 'The live Arena banner (cr_1011)',
  when: 'Its name, labels, language and note change; then its website changes',
  then: 'The first edit stays version 1; the website is version 2, on air, with version 1 kept',
  async run({ api, expect }) {
    const quiet = await api.patch('/v2/creatives/cr_1011', { name: 'Arena banner', labels: ['Festive', 'festive', 'news'],
      language: ['hi', 'xx'], notes: 'for the news bulletins' });
    expect(quiet.body.status, 'still ready').toBe('ready');
    expect(quiet.body.version, 'no new version').toBe(1);
    expect(quiet.body.labels, 'labels cleaned').toEqual(['festive', 'news']);
    expect(quiet.body.language, 'unknown language dropped').toEqual(['hi']);
    const bad = await api.patch('/v2/creatives/cr_1011', { landing_url: 'marutisuzuki.example' });
    expect(bad.body.error, 'a website is a full https address').toBe('CREATIVE_DETAILS_INVALID');
    const site = await api.patch('/v2/creatives/cr_1011', { landing_url: 'https://marutisuzuki.example/arena' });
    expect(site.body.status, 'ready').toBe('ready');
    expect(site.body.version, 'version 2').toBe(2);
    expect(site.body.pending, 'nothing waiting').toBe(null);
    expect(site.body.landing_url, 'on air').toBe('https://marutisuzuki.example/arena');
    expect(site.body.versions.map(x => x.version), 'version 1 kept').toEqual([1]);
  },
});

test({
  id: 'CV-17', journey: J, surface: 'api',
  title: 'When the offer in a creative ends, it stops airing by itself',
  given: 'The live Arena banner (cr_1011), the only creative on a live campaign',
  when: 'Its offer-ends date is set to yesterday',
  then: 'It reads ended, its campaign has nothing to run, the player gets nothing from it, and it cannot be booked',
  async run({ api, expect }) {
    const y = new Date(Date.now() + 330 * 60000 - 864e5).toISOString().slice(0, 10);
    const r = await api.patch('/v2/creatives/cr_1011', { ends_on: y });
    expect(r.body.status, 'ended').toBe('ended');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.status, 'campaign').toBe('no creative');
    const ask = { session_id: 's', property: 'toi', platform: 'web', country: 'India', content_type: 'live',
      ad_playing: false, content_id: 'toi24', at: `${new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}T15:00:00+05:30` };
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
  title: 'A video spot is refused for what it is, with the number found beside the number needed; a codec Slike re-encodes is a note, not a refusal',
  given: 'A 1080p H.264 spot with sound',
  when: 'It is offered silent, at 34 seconds, in HEVC, in ProRes, in a codec nobody has named, at 640 × 480 and at 12 fps',
  then: 'Silent, long, small and odd-rate are refused on their own check; HEVC and ProRes pass with a note (Slike re-encodes) and the file saves; an unnamed codec is refused; loudness is shown as measured and never refused',
  async run({ api, expect }) {
    const failing = async (file, label) => (await api.post('/v2/creatives/preview', { format: 'spot', file }))
      .body.checks.find(c => c.label === label);
    expect((await failing(SPOT({ audio: false }), 'Sound')).detail, 'silent').toContain('no sound track');
    expect((await failing(SPOT({ loudness_lufs: -99 }), 'Sound')).detail, 'a silent track').toContain('silent');
    expect((await failing(SPOT({ duration_s: 34.2 }), 'Length')).detail, 'too long').toContain('34.2s — a spot runs 5 to 30 seconds');
    const hevc = await failing(SPOT({ codec: 'hvc1' }), 'Codec');
    expect([hevc.ok, hevc.warn, hevc.detail], 'HEVC is a note').toEqual([true, true, 'HEVC — Slike re-encodes it to H.264']);
    expect((await failing(SPOT({ codec: 'apch' }), 'Codec')).detail, 'ProRes is a note').toContain('ProRes — Slike re-encodes');
    const saved = await api.post('/v2/creatives', { format: 'spot', name: 'QA HEVC', advertiser_id: 'adv_1001', file: SPOT({ codec: 'hvc1' }) });
    expect(saved.status, 'and it saves').toBe(201);
    expect(saved.body.status, 'off to Slike').toBe('processing');
    expect((await failing(SPOT({ codec: 'xyz1' }), 'Codec')).ok, 'a codec nobody named is refused').toBe(false);
    expect((await failing(SPOT({ codec: '' }), 'Codec')).detail, 'unread is refused').toContain('could not read');
    expect((await failing(SPOT({ width: 640, height: 480 }), 'Size')).detail, 'shape').toContain('16:9');
    expect((await failing(SPOT({ fps: 12 }), 'Frame rate')).detail, 'frame rate').toContain('12 fps — we take');
    const loud = await failing(SPOT({ loudness_lufs: -9.5 }), 'Sound');
    expect(loud.ok, 'loud is fine — Slike evens it').toBe(true);
    expect(loud.detail, 'the number shown').toContain('-9.5 LUFS');
  },
});

test({
  id: 'CV-21', journey: J, surface: 'api',
  title: 'A spot is processing until Slike answers, then ready on its own',
  given: 'A spot that passes every check',
  when: 'It is saved, Slike answers without copies, then with them',
  then: 'processing → RENDITIONS_REQUIRED → ready, with the copies recorded and no second step',
  async run({ api, expect }) {
    const c = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001', file: SPOT() })).body;
    expect(c.status, 'processing').toBe('processing');
    const none = await api.post(`/v2/creatives/${c.id}/encoded`, { version: 1, renditions: [] });
    expect(none.body.error, 'Slike must say what it made').toBe('RENDITIONS_REQUIRED');
    const done = await api.post(`/v2/creatives/${c.id}/encoded`, { version: 1, renditions: [
      { width: 1920, height: 1080, kbps: 4000, url: 'https://cdn.example/1080.mp4' },
      { width: 640, height: 360, kbps: 400, url: 'https://cdn.example/360.mp4' }] });
    expect(done.body.status, 'ready').toBe('ready');
    expect(done.body.encoding.renditions.length, 'copies recorded').toBe(2);
  },
});

test({
  id: 'CV-22', journey: J, surface: 'api',
  title: 'A creative only ever goes on a campaign of its own ad type',
  given: 'The live Arena 20s spot (cr_1023)',
  when: 'It is put on a banner campaign',
  then: 'Refused CREATIVE_WRONG_FORMAT, naming what the campaign plays',
  async run({ api, expect }) {
    const r = await bookBanner(api, [{ creative_id: 'cr_1023' }]);
    expect(r.body.error, 'error').toBe('CREATIVE_WRONG_FORMAT');
    expect(r.body.hint, 'hint').toContain('banner creatives only');
  },
});

test({
  id: 'CV-23', journey: J, tags: ['smoke'],
  title: 'The library speaks five statuses, and a creative that needs a fix opens on the fix',
  given: 'The demo world: a Hindi cut of the Punch spot that Slike could not encode (cr_1026)',
  when: 'The status filter is read, narrowed to Needs a fix, and the spot is opened',
  then: 'Ready · Processing · Needs a fix · Ended · Archived and no review queue; the sheet says what Slike said and its one act is Replace file',
  async run({ ev, expect, wait }) {
    await openCreatives(ev, wait);
    expect(await ev(() => CR_STATUS.map(s => s.label)), 'five').toEqual(['Ready', 'Processing', 'Needs a fix', 'Ended', 'Archived']);
    expect(await ev(() => /review/i.test(document.querySelector('.page-head').textContent)), 'no queue').toBeFalsy();
    await ev(() => setFilter('creatives', 'status', 'needs fix'));
    await wait(400);
    const names = await ev(() => [...document.querySelectorAll('#list-creatives tbody tr b')].map(b => b.textContent));
    expect(names, 'the Slike failure is listed').toContain('Punch launch — 15s, Hindi');
    await ev(() => peekCreative('cr_1026'));
    await wait(1000);
    expect(await ev(() => document.querySelector('.cmhead .pill').textContent.trim()), 'pill').toBe('Needs a fix');
    expect(await ev(() => document.querySelector('.cmstate.no')?.textContent || ''), 'Slike’s words').toContain('sound track');
    expect(await ev(() => document.querySelector('#cmFoot').textContent.trim()), 'the act').toBe('Replace file');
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
    await ev(() => { setFormat('spot'); addNewCreative(); });
    await wait(500);
    await ev(DROP, { names: ['spot_tata_punch_15s.mp4', 'banner_image.png'], id: 'inline' });
    await wait(900);
    expect(await ev(() => document.querySelectorAll('.ul-row')[1].querySelector('.ul-problem')?.textContent || ''), 'named').toBe('This is a banner — this campaign plays video spots');
    expect(await ev(() => $('upfoot-inline').textContent), 'one offered').toContain('Add 1');
    expect(await ev(() => saveable(UPLOADERS.inline).length), 'only the spot').toBe(1);
    await ev(() => { closeSheet(); B.left = true; });
  },
});

test({
  id: 'CV-25', journey: J,
  title: 'A creative that needs a fix is fixed in its own sheet; the new file goes to Slike and airs when it is done',
  given: 'The Punch spot Slike could not encode (cr_1026)',
  when: 'Replace file is pressed in its sheet and a passing spot is dropped and saved',
  then: 'The sheet never closes; the creative is version 2 — processing, then ready once Slike answers',
  async run({ ev, expect, wait }) {
    await ev(() => peekCreative('cr_1026'));
    await wait(1000);
    await ev(() => startReplace());
    await wait(300);
    await ev(DROP, { names: ['spot_tata_punch_15s.mp4>punch_launch_15s_hindi_v2.mp4'], id: 'cmrep' });
    await wait(1500);
    await ev(() => upSave('cmrep'));
    await wait(1500);
    expect(await ev(() => document.querySelectorAll('.scrim:not([hidden])').length), 'still one sheet').toBe(1);
    expect(await ev(() => document.querySelector('.cmwho span').textContent), 'version 2').toContain('version 2');
    expect(await ev(() => document.querySelector('.cmhead .pill').textContent.trim()), 'with Slike').toBe('Processing');
    await wait(4500);
    expect(await ev(() => document.querySelector('.cmhead .pill').textContent.trim()), 'on air').toBe('Ready');
  },
});

/* ═════ Slike's side of it (decision 2, 1 Dec 2026). Saving is the approval, so the only thing that
   stands between a saved file and air is Slike, for a spot: a new version replaces the one on air
   once Slike answers — or, when Slike cannot encode it, waits beside it needing a fix. ═════ */

test({
  id: 'CV-26', journey: J, surface: 'api',
  title: 'When Slike cannot encode a new file, it needs a fix and says why — the version on air carries on',
  given: 'The live Arena 20s spot (cr_1023)',
  when: 'A new file is saved and Slike cannot encode it; then another file is saved and Slike makes its copies',
  then: 'Version 1 airs throughout; version 2 needs a fix in Slike’s words; version 3 replaces it and airs when Slike answers',
  async run({ api, expect }) {
    const v2 = (await api.post('/v2/creatives/cr_1023/versions', { file: SPOT({ name: 'arena_v2.mp4' }) })).body;
    expect(v2.pending?.status, 'version 2 with Slike').toBe('processing');
    const failed = (await api.post('/v2/creatives/cr_1023/encoded', { version: 2, ok: false,
      error: 'Slike could not read the sound track' })).body;
    expect(`${failed.version} ${failed.status}`, 'version 1 still airs').toBe('1 ready');
    expect(failed.pending?.status, 'version 2').toBe('needs fix');
    expect(failed.history.map(h => h.changes.join(' ')).join(' | '), 'in the history').toContain('Version 2 could not be encoded — Slike could not read the sound track');
    const v3 = (await api.post('/v2/creatives/cr_1023/versions', { file: SPOT({ name: 'arena_v3.mp4' }) })).body;
    expect(v3.pending?.version, 'version 3 waits').toBe(3);
    expect(v3.versions.map(x => x.version), 'version 2 kept').toContain(2);
    const done = (await api.post('/v2/creatives/cr_1023/encoded', { version: 3, ...COPIES })).body;
    expect(`${done.version} ${done.status}`, 'version 3 on air').toBe('3 ready');
    expect(done.pending, 'nothing waiting').toBe(null);
  },
});

test({
  id: 'CV-27', journey: J, surface: 'api',
  title: 'A new version goes on air at once; a spot’s waits for Slike while the old one airs',
  given: 'The live Arena banner (cr_1011) and the live Arena 20s spot (cr_1023)',
  when: 'Each gets a new file, and Slike reports the new spot',
  then: 'The banner is on version 2 with nothing waiting; the spot keeps version 1 on air until Slike answers, then version 2 airs',
  async run({ api, expect }) {
    const b = (await api.post('/v2/creatives/cr_1011/versions', { file: BANNER({ width: 1280, height: 214 }) })).body;
    expect(b.version, 'banner on air').toBe(2);
    expect(b.pending, 'nothing waiting').toBe(null);
    expect(b.status, 'banner').toBe('ready');
    const s = (await api.post('/v2/creatives/cr_1023/versions', { file: SPOT() })).body;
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
  title: 'Upload ends on the campaign: the advertiser comes from the file names, the bar fills every ticked file, Save approves',
  given: 'Two Freshfizz L-bands, named the way an agency sends them',
  when: 'They are dropped, every file ticked and Hindi set from the bar, they are saved and added to the cricket L-band',
  then: 'The Advertiser field reads Freshfizz on its own; both carry Hindi; the cricket campaign is offered, and its page opens rotating three creatives',
  async run({ api, ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(500);
    await ev(DROP, dropSamples(['spare_lband_image.png>freshfizz_diwali_lband.png', 'lband_gif.gif>freshfizz_diwali_lband_animated.gif']));
    await wait(1000);
    expect(await ev(() => UPLOADERS.page.advertiser_id), 'read from the names').toBe('adv_1003');
    expect(await ev(() => document.querySelector('#adv-page .pickbtn').textContent), 'in the field').toContain('Freshfizz');
    await ev(() => document.querySelector('.ul-hd .ckb').click());
    expect(await ev(() => document.querySelector('#bk-n')?.textContent), 'the bar takes the selection').toBe('2 selected');
    await ev(() => upBulkLang('page', 'hi'));
    expect(await ev(() => UPLOADERS.page.rows.every(r => r.details.language.includes('hi'))), 'for all').toBeTruthy();
    await ev(() => upSave('page'));
    await wait(1400);
    const camps = await ev(() => [...document.querySelectorAll('.ul-camp b')].map(b => b.textContent));
    expect(camps, 'its L-band campaigns').toContain('L-band through the cricket');
    await ev(() => [...document.querySelectorAll('.ul-camp')].find(r => /cricket/.test(r.textContent)).querySelector('.btn').click());
    await wait(1500);
    expect(await ev(() => location.hash), 'its page').toBe('#campaign/cmp_1005');
    expect(await ev(() => document.querySelectorAll('#campCreatives .cp-row').length), 'rotating three, on its Creatives card').toBe(3);
    expect((await api.get('/v2/campaigns/cmp_1005')).body.creatives.length, 'saved so').toBe(3);
  },
});

test({
  id: 'CV-29', journey: J, tags: ['smoke'],
  title: 'A creative uploaded under the wrong advertiser is moved from its own sheet, behind a confirm naming both — never once it has aired',
  given: 'Freshfizz’s spare L-band (never aired, on nothing) and Freshfizz’s cricket L-band (aired, then taken off its campaign)',
  when: 'The spare one’s advertiser is changed to Tata Motors; then the aired one is opened',
  then: 'Our dialog names both advertisers before anything moves, and the sheet then reads Tata Motors; the aired one offers neither Change nor Delete',
  async run({ api, ev, expect, wait }) {
    await api.patch('/v2/campaigns/cmp_1005', { creatives: [] });
    await ev(async () => { await refresh(); });
    await ev(() => peekCreative('cr_1014'));
    await wait(800);
    await ev(() => [...document.querySelectorAll('#cmBody .cmfact button')].find(b => /Change/.test(b.textContent)).click());
    await wait(300);
    await ev(() => pickOption('cmAdv', 'adv_1002'));
    await wait(300);
    const asked = await ev(() => document.querySelector('#askbox .askcard')?.innerText || '');
    expect(asked, 'names where it goes').toContain('Tata Motors');
    expect(asked, 'and where it came from').toContain('Freshfizz');
    await ev(() => askDone(true));
    await wait(1000);
    const adv = await ev(() => [...document.querySelectorAll('#cmBody .cmfact')].find(f => /Advertiser/.test(f.textContent))?.innerText || '');
    expect(adv, 'moved').toContain('Tata Motors');
    await ev(() => peekCreative('cr_1013'));
    await wait(800);
    const acts = await ev(() => document.getElementById('cmBody').innerText);
    expect(/\bChange\b/.test(acts), 'no Change').toBeFalsy();
    expect(/\bDelete\b/.test(acts), 'no Delete').toBeFalsy();
  },
});

test({
  id: 'CV-30', journey: J, tags: ['smoke'],
  title: 'A campaign chosen before saving takes the files of its type, and the page ends on its Creatives & rotation card',
  given: 'A Freshfizz L-band and a Freshfizz banner, dropped together',
  when: 'The cricket L-band is chosen under Add to campaign, then they are saved',
  then: 'The field says it takes 1 of 2; both are saved; the cricket campaign opens with the L-band added, and the receipt says the banner is in the library',
  async run({ api, ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(700);
    await ev(DROP, dropSamples(['spare_lband_image.png>freshfizz_diwali_lband.png', 'banner_image.png>freshfizz_diwali_banner.png']));
    await wait(1000);
    await ev(() => pickOption('upCamp', 'cmp_1005'));
    expect(await ev(() => $('upCampHint').textContent), 'what it takes').toBe('Takes 1 of 2 — L-bands only');
    const before = await ev(() => S.creatives.length);
    await ev(() => upSave('page'));
    await wait(1800);
    expect(await ev(() => S.creatives.length) - before, 'both saved').toBe(2);
    expect(await ev(() => location.hash), 'the campaign').toBe('#campaign/cmp_1005');
    expect(await ev(() => $('campCreatives').classList.contains('flash')), 'its Creatives & rotation card').toBeTruthy();
    expect(await ev(() => document.querySelector('.toast')?.textContent || ''), 'the receipt').toContain('1 added to L-band through the cricket · 1 more in the library');
    expect((await api.get('/v2/campaigns/cmp_1005')).body.creatives.length, 'beside the one it had').toBe(2);
  },
});

test({
  id: 'CV-31', journey: J,
  title: 'The bar fills only the ticked files that pass, and removes the ticked ones; a row opens in the side sheet, and what is set there shows on the row',
  given: 'Two passing files and a banner of the wrong size',
  when: 'All three are ticked and a bare address set from the bar; then the failing one is ticked alone and removed; then a row is opened and Hindi set in its sheet',
  then: 'Both passing files carry the full https:// address and the failing one nothing; it goes on Remove; the row’s Open opens it, and it reads Hindi once the sheet closes',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(600);
    await ev(DROP, dropSamples(['banner_image.png', 'spare_lband_image.png', 'canvas:1920:300']));
    await wait(1000);
    await ev(() => upTickAll('page'));
    await ev(() => { $('bk-url').value = 'freshfizz.example/diwali'; upBulkUrl('page'); });
    expect(await ev(() => UPLOADERS.page.rows.map(r => r.details.landing_url)), 'passing only, in full')
      .toEqual(['https://freshfizz.example/diwali', 'https://freshfizz.example/diwali', '']);
    await ev(() => upTickNone('page'));
    await ev(() => upTick('page', UPLOADERS.page.rows[2].key));
    await ev(() => [...document.querySelectorAll('.ul-bar .link.danger')].find(b => /Remove/.test(b.textContent)).click());
    await wait(300);
    expect(await ev(() => document.querySelectorAll('.ul-row').length), 'removed').toBe(2);
    expect(await ev(() => document.querySelector('.ul-bar').textContent), 'counted again').toContain('2 files');
    // the row says it opens: Open, in words, beside Remove
    expect(await ev(() => [...document.querySelector('.ul-row .ul-acts').querySelectorAll('.link')].map(b => b.textContent.trim())), 'its acts').toEqual(['Open', 'Remove']);
    await ev(() => document.querySelector('.ul-row .ul-acts .link').click());
    await wait(400);
    expect(await ev(() => !$('side').hidden && !!$('upSideBody')), 'the side sheet').toBeTruthy();
    await ev(() => upSideLang('page', UPLOADERS.page.rows[0].key, 'hi'));
    await ev(() => closeSheet());
    expect(await ev(() => document.querySelector('.ul-row .ul-c.unset, .ul-row [id^="lc-"]')?.textContent || ''), 'on the row').toContain('Hindi');
  },
});

test({
  id: 'CV-33', journey: J, tags: ['smoke'],
  title: 'Type a ticker: the console draws the line into a 120-px strip, checks it as a strip, keeps the words, and saves it like any other',
  given: 'The upload page, empty',
  when: 'Type a ticker is opened, a Hindi-and-English line typed, Add pressed, the advertiser chosen and Save pressed',
  then: 'Add is greyed until eight characters; the row arrives as a ticker strip that passes every check, 120 px tall and at least one frame wide, named by the line; the saved record carries the line beside the strip and is ready',
  async run({ ev, expect, wait, api }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(600);
    expect(await ev(() => !!document.querySelector('.ul-drop button') && document.querySelector('.ul-drop button').textContent), 'the way in').toBe('Type a ticker');
    await ev(() => upTypeTicker('page'));
    await wait(300);
    await ev(() => tkType('मारुति'));
    expect(await ev(() => $('tkAdd').disabled), 'too short').toBe(true);
    const line = 'मारुति Arena · 0% ब्याज 31 दिसंबर तक · Book at your nearest showroom';
    await ev(l => { $('tkText').value = l; tkType(l); }, line);
    await wait(500);
    expect(await ev(() => [$('tkAdd').disabled, !!document.querySelector('#tkStage .tick img'), /^\d+ × 120 · one pass [\d.]+ s$/.test($('tkFact').textContent)]), 'drawn in the player, with its facts')
      .toEqual([false, true, true]);
    await ev(() => tkAdd());
    await wait(1800);
    const row = await ev(() => { const r = UPLOADERS.page.rows[0]; return r && { state: r.state, format: r.format, name: r.name, text: r.meta.text,
      w: r.meta.width, h: r.meta.height, type: r.meta.type, ok: r.checks?.every(c => c.ok), labels: r.checks?.map(c => c.label) }; });
    expect(row.state, 'read and checked').toBe('checked');
    expect([row.format, row.type, row.h, row.w >= 1920, row.ok], 'a strip, as a strip').toEqual(['ticker', 'image/png', 120, true, true]);
    expect(row.labels, 'the strip checks').toEqual(['File type', 'File size', 'Height', 'Width', 'Colour']);
    expect([row.name, row.text], 'named by the line, which it keeps — the 60-character cut trimmed (9 Dec UAT F2)').toEqual([line.slice(0, 60).trim(), line]);
    await ev(() => upSetAdvertiser('page', 'adv_1001'));
    await ev(() => upSave('page'));
    await wait(2500);
    const saved = await ev(() => UPLOADERS.page.saved?.[0]?.id);
    expect(saved, 'saved').toBeTruthy();
    const rec = (await api.get(`/v2/creatives/${saved}`)).body;
    expect([rec.format, rec.status, rec.file.text, rec.file.height, rec.checks.every(c => c.ok)], 'the record').toEqual(['ticker', 'ready', line, 120, true]);
  },
});

test({
  id: 'CV-32', journey: J,
  title: 'Saving clears the ticks, and the Creatives room lists the newest first — what was just uploaded is at the top',
  given: 'Two passing files, both ticked',
  when: 'They are saved, then the Creatives room is opened',
  then: 'The selection is cleared as soon as saving starts; the room’s first rows are the two just saved, newest first',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(600);
    await ev(DROP, dropSamples(['banner_image.png>freshfizz_newest_a.png', 'spare_lband_image.png>freshfizz_newest_b.png']));
    await wait(1000);
    await ev(() => { upSetAdvertiser('page', 'adv_1003'); upTickAll('page'); });
    expect(await ev(() => UPLOADERS.page.ticked.size), 'ticked').toBe(2);
    const at = await ev(() => { upSave('page'); return { size: UPLOADERS.page.ticked.size, rows: document.querySelectorAll('.ul-row.ticked').length }; });
    expect(at, 'cleared when saving starts').toEqual({ size: 0, rows: 0 });
    await wait(1800);
    await ev(() => go('creatives'));
    await wait(800);
    const top = await ev(() => [...document.querySelectorAll('#list-creatives tbody tr b')].slice(0, 2).map(b => b.textContent));
    expect(top, 'newest first').toEqual(['freshfizz_newest_b', 'freshfizz_newest_a']);
  },
});
