/* ═════ polish.spec.js — the 8 Dec 2026 UAT's "Polish" findings. ═════

   Copy and layout, held as rules: every refusal says what it found and what to do, a flight edited
   by half moves only that half, an ad type keeps its own spelling inside a sentence (an L-band, never
   an l-band), dates read as 27 Nov on every screen (ISO stays in the CSV), the reports room has one
   name, a page opens at its top, and the campaign page leads with its facts, not a big player.      */

import { test } from '../harness.js';

const J = 'Polish — the 8 Dec UAT';
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const words = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
// what a hint must never read as: the machine's own words for nothing
const UNSAID = /undefined|null|NaN|Invalid Date|\[object/;

test({
  id: 'POL-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Every refusal carries a hint — the bare codes the UAT found now say what was found and what to do',
  given: 'A deal sent without dates, an unknown rate, a blank advertiser, an unknown ad type, a check with no file, a creative archived twice and one restored that never was',
  when: 'Each is sent',
  then: 'Each is refused 422 with its code and a hint in plain words — none reads undefined or Invalid Date',
  async run({ api, expect }) {
    const adv = (await api.get('/v2/advertisers')).body.advertisers[0].id;
    const asks = [
      ['DATES_REQUIRED', () => api.post('/v2/agreements', { advertiser_id: adv, name: 'QA — no dates' }), 'start and the end'],
      ['DATES_REQUIRED', () => api.post('/v2/agreements', { advertiser_id: adv, name: 'QA — half', starts: day(1) }), 'the end'],
      ['RATE_TYPE_UNKNOWN', () => api.patch('/v2/agreements/ag_1006', { rate_type: 'barter' }), '“barter”'],
      ['NAME_REQUIRED', () => api.post('/v2/advertisers', { name: '  ' }), 'Name the advertiser'],
      ['FORMAT_UNKNOWN', () => api.get('/v2/formats/hoarding/reach'), '“hoarding”'],
      ['FORMAT_UNKNOWN', () => api.post('/v2/creatives/preview', { format: 'hoarding', file: { name: 'x.png' } }), '“hoarding”'],
      ['FILE_REQUIRED', () => api.post('/v2/creatives/preview', { format: 'band' }), 'file'],
    ];
    for (const [code, send, says] of asks) {
      const r = await send();
      expect(r.status, `${code} status`).toBe(422);
      expect(r.body.error, 'code').toBe(code);
      expect(r.body.hint, `${code} hint`).toContain(says);
      expect(UNSAID.test(r.body.hint), `${code} hint reads ${r.body.hint}`).toBeFalsy();
    }
    // archived twice, restored when it never was — Freshfizz's spare banner is on no campaign
    expect((await api.post('/v2/creatives/cr_1017/archive')).ok, 'archived once').toBeTruthy();
    const twice = await api.post('/v2/creatives/cr_1017/archive');
    expect(twice.body.error, 'twice').toBe('ALREADY_ARCHIVED');
    expect(twice.body.hint, 'says since when and the way back').toContain('Restore');
    expect((await api.post('/v2/creatives/cr_1017/restore')).ok, 'restored').toBeTruthy();
    const never = await api.post('/v2/creatives/cr_1017/restore');
    expect(never.body.error, 'never archived').toBe('NOT_ARCHIVED');
    expect(never.body.hint, 'says it is not').toContain('not archived');
  },
});

test({
  id: 'POL-02', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A flight edited by half moves only that half; an emptied date is named and found nothing',
  given: 'The Christmas week L-band, a draft flying 17–24 Dec on the Freshfizz deal',
  when: 'Only its start is moved, then its end is emptied, its start cleared, its end put before its start, and its end pushed past the deal',
  then: 'The move keeps the end; each refusal names the field and what it found in words (“found nothing”, “ends 15 Dec”) — never undefined or Invalid Date',
  async run({ api, expect }) {
    const before = (await api.get('/v2/campaigns/cmp_1031')).body.flight;
    const moved = await api.patch('/v2/campaigns/cmp_1031', { flight: { starts: '2026-12-18' } });
    expect(moved.status, `half a flight: ${JSON.stringify(moved.body)}`).toBe(200);
    expect(moved.body.campaign.flight, 'only the start moved').toEqual({ starts: '2026-12-18', ends: before.ends });

    const emptied = (await api.patch('/v2/campaigns/cmp_1031', { flight: { ends: null } })).body;
    expect(emptied.error, 'an empty end').toBe('DATE_INVALID');
    expect(emptied.hint, 'named, found nothing').toBe('The end must be a date like 2026-12-24 — found nothing');
    const cleared = (await api.patch('/v2/campaigns/cmp_1031', { flight: { starts: '' } })).body;
    expect(cleared.hint, 'a cleared start').toBe('The start must be a date like 2026-12-24 — found nothing');

    const backwards = (await api.patch('/v2/campaigns/cmp_1031', { flight: { ends: '2026-12-15' } })).body;
    expect(backwards.error, 'backwards').toBe('DATES_BACKWARDS');
    expect(backwards.hint, 'in words').toBe('The flight ends 15 Dec, before it starts 18 Dec');

    const past = (await api.patch('/v2/campaigns/cmp_1031', { flight: { ends: '2027-01-09' } })).body;
    expect(past.error, 'past the deal').toBe('FLIGHT_OUTSIDE_DEAL');
    const deal = (await api.get('/v2/agreements/ag_1004')).body; // the demo deal rolls with today
    expect(past.hint, 'both sides in words').toBe(`The deal runs ${words(deal.starts)} – ${words(deal.ends)} — this flight ends 9 Jan`);
    for (const h of [emptied.hint, cleared.hint, backwards.hint, past.hint]) expect(UNSAID.test(h), h).toBeFalsy();
    expect((await api.get('/v2/campaigns/cmp_1031')).body.flight, 'nothing refused was kept')
      .toEqual({ starts: '2026-12-18', ends: before.ends });
  },
});

test({
  id: 'POL-03', journey: J, surface: 'api',
  title: 'The CSV keeps its dates as ISO — the one place a machine reads them',
  given: 'A report by Date',
  when: 'It is exported',
  then: 'Every day row (after the header, before the Total) starts with a YYYY-MM-DD day',
  async run({ base, expect }) {
    const csv = await (await fetch(`${base}/v2/reporting/export?dimensions=day&metrics=imps`)).text();
    const rows = csv.trim().split('\n').slice(1, -1);
    expect(csv.trim().split('\n').at(-1), 'the total last').toContain('Total,');
    expect(rows.length, 'rows').toBeAtLeast(3);
    expect(rows.every(r => /^\d{4}-\d{2}-\d{2},/.test(r)), `rows: ${rows.slice(0, 2)}`).toBeTruthy();
  },
});

test({
  id: 'POL-04', journey: J,
  title: 'An ad type inside a sentence keeps its own spelling — an L-band, banners, video spots',
  given: 'The uploader’s last step for an advertiser with no campaign, a file of the wrong type, and the inline upload sheet',
  when: 'Each is painted for L-bands and banners',
  then: 'They read “L-bands or banners”, “an L-band”, “Upload L-bands”, “Drop L-band files” — never l-band',
  async run({ ev, expect, wait }) {
    const out = await ev(() => {
      const done = doneHtml({ id: 'qa', advertiser_id: 'adv_1002', saved: [{ format: 'lband' }, { format: 'band' }],
        rows: [], camps: [], attached: {} });
      const wrong = problemsOf({ lockFormat: 'band', mode: 'inline' },
        { state: 'checked', guess: 'lband', checks: [{ ok: false, label: 'Size', detail: 'Too big' }] }).line;
      const spot = problemsOf({ lockFormat: 'lband', mode: 'inline' },
        { state: 'checked', guess: 'spot', checks: [{ ok: false, label: 'Size', detail: 'Too big' }] }).line;
      return { done: document.createRange().createContextualFragment(done).textContent.replace(/\s+/g, ' '), wrong, spot,
        a: [anA('L-band'), anA('Banner'), anA('Video spot'), anA('Ticker')] };
    });
    expect(out.done, 'no campaign').toContain('No Tata Motors campaign plays L-bands or banners.');
    expect(out.wrong, 'the wrong type').toBe('This is an L-band — this campaign plays banners');
    expect(out.spot, 'the other way').toBe('This is a video spot — this campaign plays L-bands');
    expect(out.a, 'articles').toEqual(['an L-band', 'a banner', 'a video spot', 'a ticker']);
    await ev(() => uploadCreatives({ format: 'lband', advertiser_id: 'adv_1002', advertiser: 'Tata Motors', onSaved() {} }));
    await wait(400);
    const sheet = await ev(() => ({ h: document.querySelector('.sheet h2, .dlg h2, .sh h2')?.textContent,
      drop: document.querySelector('#up-inline')?.textContent.replace(/\s+/g, ' ') }));
    await ev(() => closeSheet());
    expect(sheet.h, 'the sheet').toBe('Upload L-bands for Tata Motors');
    expect(sheet.drop, 'the drop zone').toContain('Drop L-band files');
    expect(/l-band/.test(`${out.done}${out.wrong}${out.spot}${sheet.h}${sheet.drop}`), 'never l-band').toBeFalsy();
  },
});

test({
  id: 'POL-05', journey: J, tags: ['smoke'],
  title: 'A report by Date reads its days as 27 Nov, like every other screen',
  given: 'The Arena banner’s report, opened from its campaign page',
  when: 'It is run',
  then: 'The Date column reads “27 Nov”, not 2026-11-27 — the day the server sent, in the words every screen uses',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => document.querySelector('.cp-report').click());
    await wait(800);
    await ev(() => runReport());
    await wait(1500);
    const got = await ev(() => ({ sent: RP.result.rows.slice(0, 3).map(r => r.keys[0]),
      shown: [...document.querySelectorAll('.qresult tbody tr td:first-child')].slice(0, 3).map(td => td.textContent.trim()) }));
    expect(got.sent.length, 'rows').toBe(3);
    expect(got.sent.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)), `the server sends days: ${got.sent}`).toBeTruthy();
    expect(got.shown, 'shown in words').toEqual(got.sent.map(words));
  },
});

test({
  id: 'POL-06', journey: J,
  title: 'The reports room has one name — Reports in the band, New report from a deal and from a campaign',
  given: 'The Arena deal and the Arena banner',
  when: 'Each page is opened',
  then: 'The deal head and the delivery card both offer New report, and it opens the report builder called New report',
  async run({ ev, expect, wait }) {
    expect(await ev(() => document.querySelector('#nav a[data-view="reporting"]').textContent.replace(/[^A-Za-z ]/g, '').trim()), 'the band')
      .toBe('Reports');
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(1200);
    const deal = await ev(() => [...document.querySelectorAll('.ehead button')].map(b => b.textContent.trim()));
    expect(deal.includes('New report'), `deal head: ${deal}`).toBeTruthy();
    expect(deal.some(t => /Reporting/.test(t)), 'no Reporting').toBeFalsy();
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    expect(await ev(() => document.querySelector('.cp-report').textContent.trim()), 'the delivery card').toBe('New report');
    await ev(() => document.querySelector('.cp-report').click());
    await wait(800);
    expect(await ev(() => document.querySelector('.ehead h1').textContent), 'where it goes').toBe('New report');
  },
});

test({
  id: 'POL-07', journey: J,
  title: 'A page opens at its top — leaving the editor for the campaign does not keep the editor’s scroll',
  given: 'The Arena banner open in the editor, scrolled to the bottom',
  when: 'The editor is painted again, then hands over to the campaign page, as it does after booking or saving',
  then: 'Painted again, the editor keeps where you were; the campaign page opens at its top',
  async run({ ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await wait(200);
    const y = await ev(() => window.scrollY);
    expect(y, 'the editor scrolled').toBeAtLeast(200);
    await ev(() => render());
    await wait(1000);
    expect(await ev(() => window.scrollY), 'the same page painted again stays put').toBe(y);
    await ev(() => { B.left = true; go('campaign', { id: 'cmp_1007' }); });
    await wait(1500);
    expect(await ev(() => window.scrollY), 'the campaign page at its top').toBe(0);
  },
});

test({
  id: 'POL-08', journey: J, tags: ['smoke'],
  title: 'The campaign page leads with its facts — the player is half the column and Terms sits above the fold',
  given: 'The Freshfizz L-band through the cricket',
  when: 'Its page is opened at 1440 × 900',
  then: 'The player is at most half its card wide and the Terms card’s facts start inside the first screen',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1005'));
    await wait(1500);
    const m = await ev(() => {
      const card = document.querySelector('#dStage').closest('.card').getBoundingClientRect();
      const stage = document.querySelector('#dStage .stage').getBoundingClientRect();
      const terms = [...document.querySelectorAll('.cpage .card')].find(c => /Terms/.test(c.querySelector('.eyebrow')?.textContent));
      const facts = terms.querySelectorAll('.downs .dk');
      return { card: card.width, stage: stage.width, termsTop: terms.getBoundingClientRect().top,
        lastFact: facts.length ? facts[Math.min(3, facts.length - 1)].getBoundingClientRect().bottom : null };
    });
    expect(m.stage, `player ${Math.round(m.stage)} of ${Math.round(m.card)}`).toBeAtMost(m.card / 2);
    expect(m.termsTop, 'Terms starts on the first screen').toBeAtMost(560);
    expect(m.lastFact, 'its first four facts are visible').toBeAtMost(900);
  },
});

test({
  id: 'POL-09', journey: J,
  title: 'An overlay’s preview draws no player controls over it — the band’s base line stays readable',
  given: 'The Freshfizz L-band, the Arena banner, and a ticker',
  when: 'Each is previewed on the stage',
  then: 'No play bar is drawn over the L-band, the banner or the ticker; the spot’s placeholder and a pause still show the player',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1005'));
    await wait(1500);
    expect(await ev(() => !!document.querySelector('#dStage .stage')), 'a stage').toBeTruthy();
    expect(await ev(() => !!document.querySelector('#dStage .chrome')), 'L-band: no controls').toBeFalsy();
    const kinds = await ev(() => {
      const box = document.createElement('div');
      document.body.appendChild(box);
      const has = f => { renderStage(box, f, null, null, {}); return !!box.querySelector('.chrome'); };
      const out = { band: has('band'), ticker: has('ticker'), lband: has('lband'), spot: has('spot') };
      box.remove();
      return out;
    });
    expect(kinds, 'controls only where the player shows them').toEqual({ band: false, ticker: false, lband: false, spot: true });
  },
});
