/* ═════ pilot.spec.js — the rules the 8 Dec 2026 UAT asked for before a pilot. ═════

   No browser. Each case is one "Before pilot" finding in docs/UAT-2026-12-08.md (P1–P12), held as
   a rule over HTTP: what an edit may not quietly break, what the edge refuses and in which words,
   how contested turns are shared, and what a VAST answer must carry.                              */

import { test } from '../harness.js';

const J = 'Before pilot — the 8 Dec UAT';

// days on the business clock: Indian time, like the server's today()
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const at = hour => `${day(0)}T${String(hour).padStart(2, '0')}:00:00+05:30`;
const BANNER = (over = {}) => ({ name: 'QA — banner', format: 'band', placement: 'over', deal_type: 'impressions',
  goal: 100000, targeting: { properties: ['toi'], streams: ['fast'] }, flight: { starts: day(1), ends: day(6) },
  creatives: [{ creative_id: 'cr_1011' }], ...over });

test({
  id: 'PIL-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A creative that has ended never blocks the edit that replaces it',
  given: 'The Freshfizz L-band’s only creative, whose offer ended yesterday',
  when: 'Its replacement is added, then — with both ended — the campaign is renamed; then an ended creative is added',
  then: 'Adding the replacement and renaming both save; only adding an ended creative is refused',
  async run({ api, expect }) {
    await api.patch('/v2/creatives/cr_1013', { ends_on: day(-1) });
    const c = (await api.get('/v2/campaigns/cmp_1005')).body;
    expect(c.status, 'nothing left to air').toBe('no creative');
    const add = await api.patch('/v2/campaigns/cmp_1005', { creatives: [{ creative_id: 'cr_1013' }, { creative_id: 'cr_1014' }] });
    expect(add.status, `replacement added (${add.body.error || ''})`).toBe(200);
    expect(add.body.campaign.status, 'airs again').toBe('live');
    await api.patch('/v2/creatives/cr_1014', { ends_on: day(-1) });
    const rename = await api.patch('/v2/campaigns/cmp_1005', { name: 'L-band through the cricket — renamed' });
    expect(rename.status, `renamed with two ended creatives on it (${rename.body.error || ''})`).toBe(200);
    const off = await api.patch('/v2/campaigns/cmp_1005', { creatives: [{ creative_id: 'cr_1013' }] });
    expect(off.status, 'one taken off').toBe(200);
    const back = await api.patch('/v2/campaigns/cmp_1005', { creatives: [{ creative_id: 'cr_1013' }, { creative_id: 'cr_1014' }] });
    expect(back.body.error, 'an ended creative is not added').toBe('CREATIVE_NOT_CLEARED');
  },
});

test({
  id: 'PIL-02', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Contested turns are shared in proportion to what each campaign is still owed',
  given: 'Two campaigns sharing FAST on TOI and ET',
  when: '400 different sessions ask on the same day',
  then: 'Both campaigns get turns, each close to its share of what is owed per day left, and one session always meets the same one',
  scenario: 'contended',
  async run({ api, expect }) {
    const book = (await api.get('/v2/campaigns')).body.campaigns;
    const owed = {};
    for (const c of book) {
      const full = (await api.get(`/v2/campaigns/${c.id}`)).body;
      owed[c.id] = Math.max(0, full.goal - full.delivered);
    }
    const total = Object.values(owed).reduce((a, b) => a + b, 0);
    const got = {};
    for (let i = 0; i < 400; i++) {
      const r = await api.post('/v2/serve', { session_id: `sess-${i}`, property: 'toi', platform: 'web', country: 'India',
        content_type: 'live', ad_playing: false, content_id: 'toi24', at: at(15) });
      got[r.body.campaign_id] = (got[r.body.campaign_id] || 0) + 1;
    }
    expect(Object.keys(got).length, `both get turns (${JSON.stringify(got)})`).toBe(2);
    for (const id of Object.keys(owed)) {
      const share = got[id] / 400, due = owed[id] / total;
      expect(Math.abs(share - due) < 0.1, `${id}: ${(share * 100).toFixed(0)}% of turns vs ${(due * 100).toFixed(0)}% of what is owed`).toBeTruthy();
    }
    const again = await api.post('/v2/serve', { session_id: 'sess-7', property: 'toi', platform: 'web', country: 'India',
      content_type: 'live', ad_playing: false, content_id: 'toi24', at: at(16) });
    const first = await api.post('/v2/serve', { session_id: 'sess-7', property: 'toi', platform: 'web', country: 'India',
      content_type: 'live', ad_playing: false, content_id: 'toi24', at: at(15) });
    expect(again.body.campaign_id, 'a session keeps its campaign through the day').toBe(first.body.campaign_id);
  },
});

test({
  id: 'PIL-03', journey: J, surface: 'api',
  title: 'An exclusive takes no goal',
  given: 'The Freshfizz exclusive, live',
  when: 'An edit sets a goal of 1,000 on it, and a new exclusive is booked with a goal',
  then: 'Both are refused with GOAL_NOT_FOR_EXCLUSIVE, and the exclusive stays live',
  async run({ api, expect }) {
    const r = await api.patch('/v2/campaigns/cmp_1005', { goal: 1000 });
    expect(r.body.error, 'edit refused').toBe('GOAL_NOT_FOR_EXCLUSIVE');
    expect((await api.get('/v2/campaigns/cmp_1005')).body.status, 'still live').toBe('live');
    const b = await api.post('/v2/agreements/ag_1004/campaigns', BANNER({ deal_type: 'exclusivity', goal: 5000,
      targeting: { properties: ['st'], streams: ['loop'] }, creatives: [{ creative_id: 'cr_1017' }] }));
    expect(b.body.error, 'booking refused').toBe('GOAL_NOT_FOR_EXCLUSIVE');
  },
});

test({
  id: 'PIL-04', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A flight can’t be moved off a day that has counted delivery',
  given: 'The Arena banner on news and business, delivering since its first day',
  when: 'Its start is moved three days before today, and then its end to before yesterday',
  then: 'Both are refused with FLIGHT_CUTS_DELIVERY, naming the first or last counted day; moving the end later is fine',
  async run({ api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    const late = await api.patch('/v2/campaigns/cmp_1007', { flight: { starts: day(-3), ends: c.flight.ends } });
    expect(late.body.error, 'start refused').toBe('FLIGHT_CUTS_DELIVERY');
    expect(late.body.first_counted, 'names the first counted day').toBe(c.flight.starts);
    const early = await api.patch('/v2/campaigns/cmp_1007', { flight: { starts: c.flight.starts, ends: day(-2) } });
    expect(early.body.error, 'end refused').toBe('FLIGHT_CUTS_DELIVERY');
    const ok = await api.patch('/v2/campaigns/cmp_1007', { flight: { starts: c.flight.starts, ends: day(14) } });
    expect(ok.status, `end moved inside the deal (${ok.body.error || ''})`).toBe(200);
  },
});

test({
  id: 'PIL-05', journey: J, surface: 'api',
  title: 'A creative’s own restrictions are checked — none can be one that never matches',
  given: 'The Arena banner on TOI and ET',
  when: 'Its creative is limited to a platform called fridge, a property called mars, Cricbuzz, dates that run backwards, or dates outside the flight',
  then: 'Each is refused with ATTACHMENT_INVALID, naming what it found',
  async run({ api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    const tryWith = a => api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', ...a }] });
    for (const [what, a] of [
      ['fridge', { platforms: ['fridge'] }], ['mars', { properties: ['mars'] }], ['Cricbuzz', { properties: ['cb'] }],
      ['backwards', { starts: day(5), ends: day(2) }], ['outside the flight', { starts: day(40), ends: day(45) }],
      ['not a date', { starts: 'soon' }],
    ]) {
      const r = await tryWith(a);
      expect(r.body.error, what).toBe('ATTACHMENT_INVALID');
    }
    const fine = await tryWith({ platforms: ['android', 'ios'], properties: ['toi'], starts: c.flight.starts, ends: day(5) });
    expect(fine.status, `a real restriction saves (${fine.body.error || ''})`).toBe(200);
    expect(fine.body.campaign.status, 'and it still airs').toBe('live');
  },
});

test({
  id: 'PIL-06', journey: J, surface: 'api',
  title: 'A flight that has already ended can’t be booked or activated',
  given: 'The Arena deal, which started eleven days ago',
  when: 'A banner is booked for last week; then saved as a draft and activated',
  then: 'Booking and activation are refused with FLIGHT_OVER; the draft saves',
  async run({ api, expect }) {
    const flight = { starts: day(-6), ends: day(-1) };
    const r = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ flight }));
    expect(r.body.error, 'booking refused').toBe('FLIGHT_OVER');
    const d = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ flight, draft: true }));
    expect(d.status, 'draft saved').toBe(201);
    const a = await api.post(`/v2/campaigns/${d.body.campaign.id}/activate`, {});
    expect(a.body.error, 'activation refused').toBe('FLIGHT_OVER');
  },
});

test({
  id: 'PIL-07', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A date that isn’t a real day is refused at the door — and one bad write can’t take a room down',
  given: 'The demo world',
  when: 'A banner is booked to start 2026-12-01x; deals are made with banana, 30 Feb and a number as dates',
  then: 'Each is refused with DATE_INVALID naming what it found, and the Campaigns room still answers',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ flight: { starts: `${day(1)}x`, ends: day(6) } }));
    expect(r.body.error, 'campaign date').toBe('DATE_INVALID');
    expect(r.body.found, 'names what it found').toBe(`${day(1)}x`);
    for (const starts of ['banana', '2026-02-30', 20261201]) {
      const d = await api.post('/v2/agreements', { advertiser_id: 'adv_1001', name: 'QA dates', starts, ends: '2026-12-31', value: 1 });
      expect(d.body.error, String(starts)).toBe('DATE_INVALID');
    }
    const e = await api.patch('/v2/agreements/ag_1006', { ends: '31-12-2026' });
    expect(e.body.error, 'deal edit').toBe('DATE_INVALID');
    expect((await api.get('/v2/campaigns')).status, 'the room still answers').toBe(200);
  },
});

test({
  id: 'PIL-08', journey: J, surface: 'api',
  title: 'A goal is a whole number of impressions under 100 crore',
  given: 'The Arena deal',
  when: 'Banners are booked with goals of 1.5, true, "lots", 1e400 and 2,000 crore',
  then: 'Each is refused — GOAL_INVALID or GOAL_TOO_LARGE — and nothing is stored as Infinity',
  async run({ api, expect, base }) {
    for (const goal of [1.5, true, 'lots', -5]) {
      const r = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ goal }));
      expect(r.body.error, JSON.stringify(goal)).toBe('GOAL_INVALID');
    }
    const big = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ goal: 20_000_000_000 }));
    expect(big.body.error, '2,000 crore').toBe('GOAL_TOO_LARGE');
    // 1e400 can only be sent as raw JSON text — it parses to Infinity
    const raw = JSON.stringify(BANNER()).replace('"goal":100000', '"goal":1e400');
    const inf = await fetch(`${base}/v2/agreements/ag_1006/campaigns`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw });
    expect((await inf.json()).error, '1e400').toBe('GOAL_TOO_LARGE');
    const t = await api.patch('/v2/campaigns/cmp_1007', { goal: '30L' });
    expect(t.body.error, 'an edit too').toBe('GOAL_INVALID');
  },
});

test({
  id: 'PIL-09', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Targeting only takes what we sell — never quietly widened',
  given: 'The Arena deal',
  when: 'Banners are booked on no streams, on-demand, a property called mars, a country called Atlantis, a day called funday, a brunch daypart, and Special Live in the evening',
  then: 'Each is refused by name — STREAM_REQUIRED, STREAM_UNKNOWN, PROPERTY_UNKNOWN, COUNTRY_UNKNOWN, DAY_UNKNOWN, DAYPART_UNKNOWN, DAYPART_NOT_ON_SPECIAL',
  async run({ api, expect }) {
    for (const [code, t] of [
      ['STREAM_REQUIRED', { streams: [] }], ['STREAM_UNKNOWN', { streams: ['vod'] }],
      ['PROPERTY_UNKNOWN', { properties: ['mars'] }], ['COUNTRY_UNKNOWN', { countries: ['Atlantis'] }],
      ['DAY_UNKNOWN', { days: ['funday'] }], ['DAYPART_UNKNOWN', { daypart: 'brunch' }],
      ['DAYPART_NOT_ON_SPECIAL', { streams: ['special'], daypart: 'prime' }],
      ['DAYPART_NOT_ON_SPECIAL', { streams: ['fast', 'special'], daypart_by: { special: 'night' } }],
    ]) {
      const r = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ targeting: { properties: ['toi'], streams: ['fast'], ...t } }));
      expect(r.body.error, JSON.stringify(t)).toBe(code);
    }
    const fine = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ targeting: { properties: ['et'], streams: ['fast', 'special'], daypart_by: { fast: 'prime' } } }));
    expect(fine.status, `an evening on FAST beside Special Live all day books (${fine.body.error || ''})`).toBe(201);
  },
});

test({
  id: 'PIL-10', journey: J, surface: 'api',
  title: 'Everything else at the edge: offer dates, deal values, Slike’s URLs, and nothing answers in HTML',
  given: 'The demo world',
  when: 'An offer date is sent as 24/12/2026; a deal is valued "lots"; Slike answers with a javascript: copy; a body is not JSON; a route does not exist',
  then: 'Each is refused in JSON with its rule, and the offer date is left as it was',
  async run({ api, expect, base }) {
    const before = (await api.get('/v2/creatives/cr_1013')).body.ends_on;
    const o = await api.patch('/v2/creatives/cr_1013', { ends_on: '24/12/2026' });
    expect(o.body.error, 'offer date').toBe('DATE_INVALID');
    expect((await api.get('/v2/creatives/cr_1013')).body.ends_on, 'offer untouched').toBe(before);
    const v = await api.post('/v2/agreements', { advertiser_id: 'adv_1001', name: 'QA value', starts: day(1), ends: day(9), value: 'lots' });
    expect(v.body.error, 'deal value').toBe('VALUE_INVALID');
    const n = await api.patch('/v2/agreements/ag_1006', { name: '   ' });
    expect(n.body.error, 'blank name').toBe('NAME_REQUIRED');
    const spot = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001',
      file: { name: 'qa_spot.mp4', type: 'video/mp4', kind: 'video', bytes: 9_400_000, width: 1920, height: 1080, duration_s: 15,
        codec: 'avc1', fps: 25, fps_constant: true, audio: true, audio_codec: 'mp4a', loudness_lufs: -16.7 } })).body;
    const js = await api.post(`/v2/creatives/${spot.id}/encoded`, { version: 1,
      renditions: [{ width: 1920, height: 1080, kbps: 4000, url: 'javascript:alert(1)' }] });
    expect(js.body.error, 'javascript: copy').toBe('RENDITION_URL_INVALID');
    const bodyless = await fetch(`${base}/v2/agreements`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name": ' });
    expect(bodyless.status, 'not JSON').toBe(400);
    expect((await bodyless.json()).error, 'said in JSON').toBe('BODY_NOT_JSON');
    const t = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ targeting: 'everything' }));
    expect(t.body.error, 'targeting of the wrong type').toBe('TARGETING_INVALID');
    const nowhere = await fetch(`${base}/v2/nowhere`);
    expect(nowhere.headers.get('content-type') || '', 'a missing route answers JSON').toContain('application/json');
  },
});

test({
  id: 'PIL-11', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A deal’s totals compare like with like',
  given: 'Freshfizz: a live exclusive and a 4 lakh draft. Arena: booked impressions campaigns',
  when: 'The deals are fetched',
  then: 'Freshfizz has no impressions goal and its exclusive’s delivery stands on its own; Arena’s goal is the sum of its booked goals',
  async run({ api, expect }) {
    const f = (await api.get('/v2/agreements/ag_1004')).body;
    expect(f.goal, 'a draft promises nothing').toBe(0);
    expect(f.delivered, 'no impressions delivery blended in').toBe(0);
    expect(f.exclusive_delivered > 0, `the exclusive’s own number (${f.exclusive_delivered})`).toBeTruthy();
    expect(f.exclusives, 'one exclusive').toBe(1);
    const a = (await api.get('/v2/agreements/ag_1006')).body;
    const booked = a.campaign_list.filter(c => c.status !== 'draft' && c.deal_type === 'impressions');
    expect(a.goal, 'booked goals').toBe(booked.reduce((t, c) => t + c.goal, 0));
    expect(a.delivered, 'their delivery').toBe(booked.reduce((t, c) => t + c.delivered, 0));
    const t = (await api.get('/v2/agreements/ag_1008')).body;
    expect(t.first_starts, 'a deal knows when its first booking starts').toBe(null);
  },
});

test({
  id: 'PIL-12', journey: J, surface: 'api', tags: ['smoke'],
  title: 'The VAST answer carries an Impression and an AdServingId, always',
  given: 'The Arena 20s spot on TOI pre-roll, whose creative carries no agency impression pixel',
  when: 'The pre-roll line asks twice',
  then: 'Each answer has our own Impression (which answers 204 and counts nothing) and its own AdServingId',
  async run({ expect, base }) {
    const q = new URLSearchParams({ session_id: 'sess-1', property: 'toi', platform: 'web', country: 'India',
      content_type: 'live', content_id: 'toi24', at: at(15) });
    const a = await (await fetch(`${base}/v2/serve/preroll?${q}`)).text();
    const b = await (await fetch(`${base}/v2/serve/preroll?${q}`)).text();
    const id = x => (x.match(/<AdServingId>([^<]+)<\/AdServingId>/) || [])[1];
    expect(!!id(a), 'serving id').toBeTruthy();
    expect(id(a) !== id(b), 'one per answer').toBeTruthy();
    const imp = (a.match(/<Impression id="console"><!\[CDATA\[([^\]]+)\]\]><\/Impression>/) || [])[1];
    expect(imp || '', 'our impression').toContain('/v2/serve/seen?sid=');
    expect((await fetch(imp)).status, 'answers, counts nothing').toBe(204);
  },
});

test({
  id: 'PIL-13', journey: J, surface: 'api', tags: ['smoke'],
  title: 'The same booking sent twice within seconds is one booking',
  given: 'The demo world',
  when: 'A deal is created twice with the same body, and a banner is booked twice the same way',
  then: 'The second of each gets the first answer back (marked replayed); one deal and one campaign exist',
  async run({ api, expect, base }) {
    const deal = { advertiser_id: 'adv_1001', name: 'QA — double click', starts: day(1), ends: day(9), value: 100000 };
    const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const [d1, d2] = await Promise.all([post('/v2/agreements', deal), post('/v2/agreements', deal)]);
    const [j1, j2] = [await d1.json(), await d2.json()];
    expect(j2.id, 'same deal').toBe(j1.id);
    expect(d1.headers.get('x-replayed') || d2.headers.get('x-replayed'), 'one was replayed').toBe('1');
    const deals = (await api.get('/v2/agreements')).body.agreements.filter(a => a.name === 'QA — double click');
    expect(deals.length, 'one deal').toBe(1);
    const b1 = await post('/v2/agreements/ag_1006/campaigns', BANNER({ name: 'QA — twice' }));
    const b2 = await post('/v2/agreements/ag_1006/campaigns', BANNER({ name: 'QA — twice' }));
    expect((await b2.json()).campaign.id, 'same campaign').toBe((await b1.json()).campaign.id);
    const book = (await api.get('/v2/campaigns')).body.campaigns.filter(c => c.name === 'QA — twice');
    expect(book.length, 'one campaign').toBe(1);
  },
});

test({
  id: 'PIL-14', journey: J, surface: 'api',
  title: 'One clock: the console’s day is the Indian day',
  given: 'Any moment',
  when: 'The Campaigns room is asked what day it is',
  then: 'It answers the date in India — the same day serving uses',
  async run({ api, expect }) {
    expect((await api.get('/v2/campaigns')).body.today, 'today').toBe(day(0));
  },
});
