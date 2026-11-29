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

test({
  id: 'CV-03', journey: J, tags: ['smoke'],
  title: 'Upload asks what kind of file it is before asking for the file',
  given: 'The upload page',
  when: 'An L-band is chosen',
  then: 'Image, GIF and Video are offered and no drop zone appears until one is picked',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(700);
    await ev(() => upFormat('page', 'lband'));
    await wait(600);
    expect(await ev(() => [...document.querySelectorAll('.kindtile b')].map(x => x.textContent)), 'kinds').toEqual(['Image', 'GIF', 'Video']);
    expect(await ev(() => !document.querySelector('.drop')), 'no drop zone yet').toBeTruthy();
  },
});

test({
  id: 'CV-04', journey: J, tags: ['smoke'],
  title: 'Each kind brings only its own rules and accepts only its own files',
  given: 'An L-band being uploaded',
  when: 'Video is chosen, then Image',
  then: 'The file picker and the printed rules change with the kind',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(700);
    await ev(() => upFormat('page', 'lband'));
    await wait(600);
    await ev(() => upKind('page', 'video'));
    await wait(600);
    expect(await ev(() => document.querySelector('input[type=file]').accept), 'video accept').toBe('video/mp4');
    expect(await ev(() => [...document.querySelectorAll('.drules li')].map(x => x.textContent).join(' | ')), 'video rules').toContain('Up to 15 seconds');
    await ev(() => upKind('page', 'image'));
    await wait(500);
    expect(await ev(() => document.querySelector('input[type=file]').accept), 'image accept').toBe('image/png,image/jpeg');
  },
});

test({
  id: 'CV-05', journey: J,
  title: 'A format with only one kind does not ask the question',
  given: 'The upload page',
  when: 'A ticker is chosen',
  then: 'The kind step is skipped and the drop zone appears straight away',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(700);
    await ev(() => upFormat('page', 'ticker'));
    await wait(600);
    expect(await ev(() => document.querySelectorAll('.kindtile').length), 'no kind step').toBe(0);
    expect(await ev(() => !!document.querySelector('.drop')), 'straight to the file').toBeTruthy();
  },
});

test({
  id: 'CV-06', journey: J,
  title: 'A passing sample can be downloaded from the page that rejects the wrong file',
  given: 'An L-band video being uploaded',
  when: 'The rules are shown',
  then: 'A sample that clears every check is offered for download',
  async run({ ev, expect, wait }) {
    await ev(() => { go('creatives'); uploadCreative(); });
    await wait(700);
    await ev(() => upFormat('page', 'lband'));
    await wait(600);
    await ev(() => upKind('page', 'video'));
    await wait(600);
    const link = await ev(() => { const a = [...document.querySelectorAll('a')].find(x => /sample/i.test(x.textContent)); return a ? a.getAttribute('href') : null; });
    expect(link, 'a sample is offered').toBeTruthy();
    expect(link, 'and it points at a real file').toContain('/samples/');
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
