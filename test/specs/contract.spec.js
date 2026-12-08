/* ═════ contract.spec.js — the rules, checked over HTTP. ═════

   No browser. These are the promises the platform makes regardless of what the console looks like:
   what may be sold, what must be refused, and which numbers are allowed to exist. If one of these
   goes red, something in the product changed — not the markup.                                     */

import { test } from '../harness.js';

const J = 'Contract — what the platform promises';

// The scenarios anchor every hold to a rolling window around today (RUN() in
// api/mock/scenarios.js: −11 to +16 days), so a booked flight has to roll with it —
// a fixed date drifts out of the hold as the calendar moves and the clash goes quiet.
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const FLIGHT = () => ({ starts: day(1), ends: day(12) });

/* ---------- what we have to sell ---------- */

test({
  id: 'INV-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Inventory is properties, viewing and time — never people',
  given: 'The demo world',
  when: 'The inventory is fetched',
  then: 'It offers properties, channels, events, loops and dayparts, and carries nothing about who is watching',
  async run({ api, expect }) {
    const r = await api.get('/v2/inventory');
    expect(r.ok, 'inventory reachable').toBeTruthy();
    for (const k of ['properties', 'channels', 'events', 'loops', 'streams', 'dayparts', 'partners']) {
      expect(!!r.body[k], `inventory.${k}`).toBeTruthy();
    }
    const words = JSON.stringify(r.body).toLowerCase();
    for (const banned of ['gender', 'age_group', 'income', 'ethnicit']) {
      expect(words.includes(banned), `no "${banned}" anywhere in inventory`).toBeFalsy();
    }
  },
});

test({
  id: 'INV-02', journey: J, surface: 'api',
  title: 'Screens are reported, never sold',
  given: 'The demo world',
  when: 'A format is asked what it reaches',
  then: 'Platforms come back as measurement, and no targeting field accepts them',
  async run({ api, expect }) {
    const r = await api.get('/v2/formats/band/reach');
    expect(r.body.platforms.length, 'platforms measured').toBeAtLeast(1);
    const av = await api.post('/v2/availability', {
      targeting: { properties: ['toi'], streams: ['fast'], platforms: ['ctv'] },
      flight: { starts: '2026-09-01', ends: '2026-09-10' }, deal_type: 'impressions', goal: 100000, placement: 'over',
    });
    expect(JSON.stringify(av.body.describes || ''), 'a platform never reaches the description').toContain('FAST');
    expect((av.body.describes || '').toLowerCase().includes('ctv'), 'ctv is not sold').toBeFalsy();
  },
});

/* ---------- deals ---------- */

test({
  id: 'DEAL-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A deal keeps the billing facts an insertion order carries',
  given: 'The demo world',
  when: 'A deal is created with agency, PO, terms and rate type',
  then: 'All four come back on the record',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements', {
      advertiser_id: 'adv_1001', name: 'QA — billing facts', starts: '2026-09-01', ends: '2026-09-10',
      value: 2500000, agency: 'Dentsu', po_number: 'PO-QA-1', payment_terms: 'Net 45', rate_type: 'cpm',
    });
    expect(r.status, 'created').toBe(201);
    expect(r.body.agency, 'agency').toBe('Dentsu');
    expect(r.body.po_number, 'po').toBe('PO-QA-1');
    expect(r.body.payment_terms, 'terms').toBe('Net 45');
    expect(r.body.value, 'value stored in full rupees').toBe(2500000);
  },
});

test({
  id: 'DEAL-02', journey: J, surface: 'api',
  title: 'A deal without an advertiser is refused in words',
  given: 'The demo world',
  when: 'A deal is posted with no advertiser',
  then: 'It is refused 422 with a machine-readable reason and a hint ad-ops can act on',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements', { name: 'nobody', starts: '2026-09-01', ends: '2026-09-10' });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('ADVERTISER_REQUIRED');
    expect(r.body.hint, 'hint').toBeTruthy();
  },
});

test({
  id: 'DEAL-03', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A flight stays inside its deal — booking past the deal’s end is refused with both dates',
  given: 'The demo world: Arena’s deal ends 16 days from today',
  when: 'A campaign is booked to run 20 days, then a live campaign is edited to end past the deal',
  then: 'Both are refused FLIGHT_OUTSIDE_DEAL, naming the deal’s dates next to the flight’s',
  async run({ api, expect }) {
    const ag = (await api.get('/v2/agreements/ag_1006')).body;
    const r = await api.post('/v2/agreements/ag_1006/campaigns', {
      name: 'QA — past the deal', format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['toi'], streams: ['fast'] },
      flight: { starts: day(1), ends: day(20) },
    });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('FLIGHT_OUTSIDE_DEAL');
    expect(r.body.deal.ends, 'the deal’s end is named').toBe(ag.ends);
    expect(r.body.flight.ends, 'the flight’s end is named').toBe(day(20));
    expect(r.body.hint.startsWith('The deal runs '), `hint (${r.body.hint})`).toBeTruthy();
    const e = await api.patch('/v2/campaigns/cmp_1007', { flight: { starts: ag.starts, ends: day(20) } });
    expect(e.status, 'an edit is refused the same way').toBe(422);
    expect(e.body.error, 'edit error').toBe('FLIGHT_OUTSIDE_DEAL');
  },
});

test({
  id: 'DEAL-04', journey: J, surface: 'api',
  title: 'A deal’s dates cannot be cut under a campaign already on it',
  given: 'The demo world: Arena’s campaigns run to the deal’s last day',
  when: 'The deal is edited to end a week sooner',
  then: 'It is refused DEAL_DATES_CUT_CAMPAIGNS, naming the campaign and its dates; the deal is unchanged',
  async run({ api, expect }) {
    const before = (await api.get('/v2/agreements/ag_1006')).body;
    const r = await api.patch('/v2/agreements/ag_1006', { ends: day(9) });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('DEAL_DATES_CUT_CAMPAIGNS');
    expect(r.body.campaigns.length >= 1, 'the campaigns in the way are listed').toBeTruthy();
    expect(r.body.hint.includes(r.body.campaigns[0].name), `hint names it (${r.body.hint})`).toBeTruthy();
    const after = (await api.get('/v2/agreements/ag_1006')).body;
    expect(after.ends, 'deal unchanged').toBe(before.ends);
  },
});

// a live player asking, at an Indian wall-clock time on a given day
const serveAt = (over = {}) => ({ session_id: 'qa', platform: 'web', country: 'India', content_type: 'live',
  ad_playing: false, ...over });
const L_BAND = over => ({ name: 'QA — L-band', format: 'lband', placement: 'around', deal_type: 'impressions',
  goal: 100000, targeting: { properties: ['et'], streams: ['loop'] }, flight: FLIGHT(), ...over });

test({
  id: 'DEAL-05', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Cancelling a deal stops everything on it and frees its zones — what it delivered stays',
  given: 'The demo world: Freshfizz’s deal holds Special Live on Cricbuzz exclusively, and carries a draft',
  when: 'The deal is cancelled',
  then: 'Its campaigns read cancelled and end today, serve stops answering them, the zone is free to another advertiser, delivery is unchanged, and nothing more can be booked or cancelled on it',
  async run({ api, expect }) {
    const probe = () => api.post('/v2/availability', { agreement_id: 'ag_1006', format: 'lband', placement: 'around',
      deal_type: 'exclusivity', targeting: { properties: ['cb'], streams: ['special'] }, flight: FLIGHT() });
    const cricket = serveAt({ property: 'cb', content_id: 'indaus', at: `${day(1)}T20:00:00+05:30` });
    expect((await probe()).body.verdict, 'held before').toBe('blocked');
    expect((await api.post('/v2/serve', cricket)).body.campaign_id, 'served before').toBe('cmp_1005');
    const before = (await api.get('/v2/campaigns/cmp_1005')).body.delivered;

    const r = await api.post('/v2/agreements/ag_1004/cancel', {});
    expect(r.status, 'status').toBe(200);
    expect(r.body.status, 'the deal').toBe('cancelled');
    expect(JSON.stringify(r.body.history || []), 'in its history').toContain('Cancelled');
    const c = (await api.get('/v2/campaigns/cmp_1005')).body;
    expect(c.status, 'the live campaign').toBe('cancelled');
    expect(c.flight.ends, 'ends today').toBe(day(0));
    expect(c.delivered, 'what it delivered stays').toBe(before);
    expect((await api.get('/v2/campaigns/cmp_1031')).body.status, 'the draft').toBe('cancelled');
    expect((await api.post('/v2/serve', cricket)).body.campaign_id === 'cmp_1005', 'no longer served').toBeFalsy();
    expect((await probe()).body.verdict, 'the zone is free').toBe('clear');

    const b = await api.post('/v2/agreements/ag_1004/campaigns', L_BAND());
    expect(b.status, 'booking refused').toBe(422);
    expect(b.body.error, 'error').toBe('DEAL_CLOSED');
    expect(b.body.hint, 'says why').toContain('cancelled');
    const act = await api.post('/v2/campaigns/cmp_1031/activate', {});
    expect(act.body.error, 'the draft cannot be activated').toBe('CAMPAIGN_STOPPED');
    expect((await api.post('/v2/agreements/ag_1004/cancel', {})).body.error, 'twice').toBe('DEAL_CLOSED');
  },
});

test({
  id: 'DEAL-06', journey: J, surface: 'api',
  title: 'A deal closes only once nothing on it can still run — then it takes no more bookings and never reopens',
  given: 'Freshfizz’s deal: a live L-band and a draft',
  when: 'It is closed; then the L-band is ended, the draft removed, and it is closed again',
  then: 'The first close is refused DEAL_STILL_RUNNING naming both; the second leaves it complete; a booking is refused DEAL_CLOSED and the status cannot be set back',
  async run({ api, expect }) {
    const r1 = await api.post('/v2/agreements/ag_1004/close', {});
    expect(r1.status, 'refused').toBe(422);
    expect(r1.body.error, 'error').toBe('DEAL_STILL_RUNNING');
    expect(r1.body.campaigns.length, 'both named').toBe(2);
    expect(r1.body.hint, `hint (${r1.body.hint})`).toContain('L-band through the cricket');
    expect((await api.post('/v2/campaigns/cmp_1005/end', {})).status, 'ended').toBe(200);
    expect((await api.del('/v2/campaigns/cmp_1031')).status, 'draft removed').toBe(200);
    const r2 = await api.post('/v2/agreements/ag_1004/close', {});
    expect(r2.status, 'closed').toBe(200);
    expect(r2.body.status, 'complete').toBe('complete');
    expect((await api.post('/v2/agreements/ag_1004/campaigns', L_BAND())).body.error, 'booking').toBe('DEAL_CLOSED');
    const back = await api.patch('/v2/agreements/ag_1004', { status: 'live' });
    expect(back.status, 'never reopens').toBe(422);
    expect(back.body.error, 'error').toBe('STATUS_NOT_EDITABLE');
  },
});

test({
  id: 'DEAL-07', journey: J, surface: 'api',
  title: 'A deal is edited in place, each change lands in its history, and bad values are refused by name',
  given: 'Arena’s live deal, and Tata’s draft deal cancelled',
  when: 'Arena’s PO is added and its end moved out; then a blank name, a bad email and a negative value are tried; then Tata’s dates and PO are edited',
  then: 'The edit saves with both changes in the history; each bad value is refused; a cancelled deal keeps its dates but takes a late PO',
  async run({ api, expect }) {
    const r = await api.patch('/v2/agreements/ag_1006', { po_number: 'PO-7781', ends: day(30) });
    expect(r.status, 'saved').toBe(200);
    expect(r.body.po_number, 'po').toBe('PO-7781');
    expect(r.body.ends, 'ends').toBe(day(30));
    const said = JSON.stringify((r.body.history || []).at(-1)?.changes || []);
    expect(said, 'the PO in the history').toContain('PO');
    expect(said, 'the end date in the history').toContain('Ends');
    expect((await api.patch('/v2/agreements/ag_1006', { name: '  ' })).body.error, 'blank name').toBe('NAME_REQUIRED');
    expect((await api.patch('/v2/agreements/ag_1006', { contact: 'not-an-email' })).body.error, 'bad email').toBe('CONTACT_INVALID');
    expect((await api.patch('/v2/agreements/ag_1006', { value: -5 })).body.error, 'negative value').toBe('VALUE_INVALID');
    expect((await api.post('/v2/agreements/ag_1008/cancel', {})).status, 'Tata cancelled').toBe(200);
    const dates = await api.patch('/v2/agreements/ag_1008', { ends: day(30) });
    expect(dates.body.error, 'dates on a cancelled deal').toBe('DEAL_CLOSED');
    expect((await api.patch('/v2/agreements/ag_1008', { po_number: 'PO-late' })).status, 'a late PO').toBe(200);
  },
});

/* ---------- availability ---------- */

test({
  id: 'AV-01', journey: J, surface: 'api', scenario: 'empty', tags: ['smoke'],
  title: 'An open zone answers clear, and says it has no history rather than guessing',
  given: 'Nothing sold yet',
  when: 'Availability is asked about FAST on Times of India',
  then: 'The verdict is clear and the capacity block reports zero counted days instead of a forecast',
  async run({ api, expect }) {
    const r = await api.post('/v2/availability', {
      targeting: { properties: ['toi'], streams: ['fast'] },
      flight: { starts: '2026-09-01', ends: '2026-09-14' }, deal_type: 'impressions', goal: 500000, placement: 'over',
    });
    expect(r.body.verdict, 'verdict').toBe('clear');
    expect(r.body.capacity.history_days, 'counted days').toBe(0);
    expect(r.body.capacity.per_day === undefined || r.body.capacity.per_day === null, 'no invented run rate').toBeTruthy();
  },
});

test({
  id: 'AV-02', journey: J, surface: 'api', scenario: 'exclusive-hold', tags: ['smoke'],
  title: 'A promised zone refuses another deal, and names who holds it until when',
  given: 'Freshfizz holds Special Live on Cricbuzz exclusively',
  when: 'A different deal books a banner into the same zone',
  then: 'It is refused 409 ZONE_ALREADY_PROMISED, naming the holder, the date it frees up, and what they own',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1006/campaigns', {
      name: 'QA — into the hold', format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['cb'], streams: ['special'] },
      flight: FLIGHT(),
    });
    expect(r.status, 'status').toBe(409);
    expect(r.body.error, 'error').toBe('ZONE_ALREADY_PROMISED');
    const a = r.body.availability;
    expect(a.blockers[0].advertiser, 'holder named').toBe('Freshfizz');
    expect(a.free_from, 'the date it frees up').toBeTruthy();
    expect(a.blockers[0].owns, 'what the holder owns, in words').toContain('Cricbuzz');
  },
});

test({
  id: 'AV-03', journey: J, surface: 'api', scenario: 'exclusive-hold',
  title: 'Exclusivity blocks every format, not only its own',
  given: 'The holder owns the zone with an L-band',
  when: 'A banner — a different format entirely — is booked into it',
  then: 'It is still refused: a holder owns the zone, not a slot in it',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1006/campaigns', {
      name: 'QA — other format', format: 'ticker', placement: 'crawl', deal_type: 'impressions', goal: 50000,
      targeting: { properties: ['cb'], streams: ['special'] },
      flight: FLIGHT(),
    });
    expect(r.status, 'status').toBe(409);
  },
});

test({
  id: 'AV-04', journey: J, surface: 'api', scenario: 'contended', tags: ['smoke'],
  title: 'Exclusivity cannot be promised over inventory already sold',
  given: 'Two non-exclusive campaigns already run on FAST across TOI and ET',
  when: 'A third campaign asks for exclusivity on the same zone',
  then: 'It is refused — the rule runs in both directions',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1004/campaigns', {
      name: 'QA — exclusive over sold', format: 'lband', placement: 'around', deal_type: 'exclusivity',
      targeting: { properties: ['toi'], streams: ['fast'] },
      flight: FLIGHT(),
    });
    expect(r.status, 'status').toBe(409);
    expect(r.body.error, 'error').toBe('ZONE_ALREADY_PROMISED');
  },
});

test({
  id: 'AV-05', journey: J, surface: 'api', scenario: 'exclusive-hold',
  title: 'A holder is not blocked by itself',
  given: 'Freshfizz holds the zone',
  when: 'Freshfizz books a second campaign into it from the same deal',
  then: 'It goes through — exclusivity is against other advertisers, not against yourself',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1004/campaigns', {
      name: 'QA — the holder again', format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['cb'], streams: ['special'] },
      flight: FLIGHT(),
    });
    expect(r.status, 'status').toBe(201);
  },
});

test({
  id: 'AV-06', journey: J, surface: 'api', scenario: 'contended',
  title: 'Non-exclusive campaigns share, each by what it is still owed',
  given: 'Two campaigns already share FAST on TOI and ET',
  when: 'A third asks for the same zone',
  then: 'The answer is clear, lists both incumbents, and gives each campaign — this one too — its share of a contested turn, adding up to 100%',
  async run({ api, expect }) {
    const r = await api.post('/v2/availability', {
      targeting: { properties: ['toi', 'et'], streams: ['fast'] },
      flight: FLIGHT(), deal_type: 'impressions', goal: 100000, placement: 'over',
    });
    expect(r.body.verdict, 'verdict').toBe('clear');
    expect(r.body.sharing.others.length, 'incumbents listed').toBe(2);
    const q = r.body.sharing.queue;
    expect(q.length, 'three share').toBe(3);
    expect(q.every(x => x.pct > 0), `everyone gets turns (${q.map(x => x.pct).join(' · ')})`).toBeTruthy();
    const sum = q.reduce((t, x) => t + x.pct, 0);
    expect(sum >= 99 && sum <= 101, `shares add up (${sum})`).toBeTruthy();
    expect(q.find(x => x.mine).pct < 50, 'a 1 lakh ask is the smaller part').toBeTruthy();
  },
});

test({
  id: 'AV-07', journey: J, surface: 'api', scenario: 'overbooked', tags: ['smoke'],
  title: 'A capacity shortfall warns — it never blocks the booking',
  given: 'The zone is already promised more than it can deliver',
  when: 'One more campaign is booked into it',
  then: 'The booking succeeds and the availability answer says plainly that it does not all fit',
  async run({ api, expect }) {
    const av = await api.post('/v2/availability', {
      targeting: { properties: ['toi', 'et'], streams: ['fast'] },
      flight: FLIGHT(), deal_type: 'impressions', goal: 5000000, placement: 'over',
    });
    expect(av.body.capacity.fit, 'fit').toBe('short');
    expect(av.body.capacity.short_by, 'the number it falls short by').toBeAtLeast(1);
    const r = await api.post('/v2/agreements/ag_1004/campaigns', {
      name: 'QA — booked anyway', format: 'band', placement: 'over', deal_type: 'impressions', goal: 5000000,
      targeting: { properties: ['toi', 'et'], streams: ['fast'] },
      flight: FLIGHT(),
    });
    expect(r.status, 'still booked').toBe(201);
  },
});

test({
  id: 'AV-08', journey: J, surface: 'api', scenario: 'exclusive-hold',
  title: 'A draft reserves nothing, so activation re-runs the clash check',
  given: 'A draft saved into a zone somebody else holds',
  when: 'The draft is activated',
  then: 'Activation is refused — a draft never held the zone in the first place',
  /* the creative is attached first, so the refusal we see is the clash and not the missing artwork */
  async run({ api, expect }) {
    const draft = await api.post('/v2/agreements/ag_1006/campaigns', {
      draft: true, name: 'QA — draft into the hold', format: 'band', placement: 'over',
      deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['cb'], streams: ['special'] },
      flight: FLIGHT(),
    });
    expect(draft.status, 'draft saved').toBe(201);
    const id = (draft.body.campaign || draft.body).id;
    await api.patch(`/v2/campaigns/${id}`, { creatives: [{ creative_id: 'cr_1011' }] });
    const on = await api.post(`/v2/campaigns/${id}/activate`);
    expect(on.status, 'activation refused').toBe(409);
    expect(on.body.error, 'error').toBe('ZONE_ALREADY_PROMISED');
  },
});

test({
  id: 'AV-09', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Nothing is bought by name — a request naming an event is refused, never trimmed',
  given: 'Live is bought by property and kind: events enter the catalogue minutes before they air',
  when: 'A campaign is booked on one named event',
  then: 'It is refused 422 NAMED_FEEDS_NOT_YET, naming what cannot be bought by name',
  async run({ api, expect }) {
    const r = await api.post('/v2/agreements/ag_1006/campaigns', {
      name: 'QA — by name', format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['cb'], streams: ['special'], special: { events: ['indaus'] } },
      flight: FLIGHT(),
    });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('NAMED_FEEDS_NOT_YET');
    expect(r.body.hint, 'names what was asked').toContain('Special Live');
  },
});

/* ---------- capacity and delivery ---------- */

test({
  id: 'CAP-01', journey: J, surface: 'api', scenario: 'contended',
  title: 'Capacity is arithmetic on counted days, and says how many it counted',
  given: 'A zone with delivery history',
  when: 'Availability is asked about it',
  then: 'Supply, committed and free are consistent, and the answer names the number of counted days behind them',
  async run({ api, expect }) {
    const r = await api.post('/v2/availability', {
      targeting: { properties: ['toi', 'et'], streams: ['fast'] },
      flight: FLIGHT(), deal_type: 'impressions', goal: 100000, placement: 'over',
    });
    const c = r.body.capacity;
    expect(c.history_days, 'counted days').toBeAtLeast(1);
    expect(c.per_day * c.window_days, 'supply is per-day × days').toBe(c.supply);
    expect(c.free, 'free is what is left').toBe(Math.max(0, c.supply - c.committed));
  },
});

test({
  id: 'CAP-02', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Free space comes from counted viewing in the asked hours, days and countries — not from what was already sold',
  given: 'The demo world, where campaigns already run on FAST and Live Streams',
  when: 'An L-band for Tata on FAST and Live Streams is asked about all day, then late night only, weekends only and UAE only; then a big banner is booked into the zone',
  then: '1 lakh fits; each narrower ask counts less viewing; weekends count only weekend days; the booking adds to what is promised and leaves the viewing untouched',
  async run({ api, expect }) {
    const ag = (await api.get('/v2/agreements/ag_1008')).body;
    const flight = { starts: ag.starts, ends: ag.ends };
    const asks = t => api.post('/v2/availability', { agreement_id: 'ag_1008', format: 'lband', placement: 'around',
      deal_type: 'impressions', goal: 100000, flight, targeting: { streams: ['fast', 'loop'], ...t } });
    const all = (await asks({})).body.capacity;
    expect(all.history_days, 'counted days').toBeAtLeast(7);
    expect(all.fit, `1 lakh fits (free ${all.free})`).toBe('comfortable');
    const night = (await asks({ daypart: 'night' })).body.capacity;
    expect(night.supply < all.supply, `late night counts less (${night.supply} < ${all.supply})`).toBeTruthy();
    const uae = (await asks({ countries: ['UAE'] })).body.capacity;
    expect(uae.supply * 10 < all.supply, `UAE counts far less (${uae.supply})`).toBeTruthy();
    const weekends = (await asks({ days: ['sat', 'sun'] })).body.capacity;
    expect(weekends.window_days < all.window_days, `weekend days only (${weekends.window_days})`).toBeTruthy();
    expect(weekends.per_day * weekends.window_days, 'still per-day × days').toBe(weekends.supply);

    const b = await api.post('/v2/agreements/ag_1006/campaigns', { name: 'QA — big banner', format: 'band', placement: 'over',
      deal_type: 'impressions', goal: 3000000, targeting: { properties: ['toi'], streams: ['fast'] }, flight,
      creatives: [{ creative_id: 'cr_1011' }] });
    expect(b.status, 'booked').toBe(201);
    const after = (await asks({})).body.capacity;
    expect(after.supply, 'the viewing is untouched').toBe(all.supply);
    expect(after.committed > all.committed, 'what is promised grew').toBeTruthy();
  },
});

test({
  id: 'DEL-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Counted delivery is deterministic — a reset never moves history',
  given: 'The demo world',
  when: 'The world is reset and the same campaign is read again',
  then: 'Its delivered figure is identical, so a fact from yesterday still reads the same today',
  async run({ api, expect }) {
    const first = (await api.get('/v2/campaigns/cmp_1007/delivery')).body;
    await api.post('/v2/mock/reset', { scenario: 'demo' });
    const again = (await api.get('/v2/campaigns/cmp_1007/delivery')).body;
    expect(again.delivered, 'delivered unchanged').toBe(first.delivered);
    expect(JSON.stringify(again.days || []), 'the daily series unchanged').toBe(JSON.stringify(first.days || []));
  },
});

test({
  id: 'DEL-02', journey: J, surface: 'api',
  title: 'Overbooking shows up as under-delivery, not as a rounder number',
  given: 'The same zone, once within capacity and once far past it',
  when: 'Each campaign is asked how it is pacing',
  then: 'The contended one is on track and the overbooked one is behind',
  scenario: 'contended',
  async run({ api, expect }) {
    const fine = (await api.get('/v2/campaigns/cmp_1005/delivery')).body;
    expect(fine.pace.state, 'contended state').toBe('on track');
    await api.post('/v2/mock/reset', { scenario: 'overbooked' });
    const bad = (await api.get('/v2/campaigns/cmp_1005/delivery')).body;
    expect(bad.pace.state, 'overbooked state').toBe('behind');
    expect(bad.pace.projected, 'and it is projected to land short').toBeAtMost(bad.goal ?? bad.pace.goal);
  },
});

/* ---------- creatives ---------- */

test({
  id: 'DEL-03', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Something booked today has delivered nothing — and booking never rewrites anyone’s past',
  given: 'The demo world, with Arena’s campaign counted on Times of India and ET',
  when: 'A second campaign is booked into the same zone from today, with a ready creative',
  then: 'It reads 0 delivered and `not started` (never `behind`), and the first campaign’s counted figure is unchanged',
  async run({ api, expect }) {
    const before = (await api.get('/v2/campaigns/cmp_1007')).body.delivered;
    const r = await api.post('/v2/agreements/ag_1006/campaigns', {
      name: 'QA — booked today', format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['toi', 'et'], streams: ['fast'] },
      flight: { starts: day(0), ends: day(10) }, creatives: [{ creative_id: 'cr_1011' }],
    });
    expect(r.status, 'booked').toBe(201);
    const d = (await api.get(`/v2/campaigns/${r.body.campaign.id}/delivery`)).body;
    expect(d.delivered, 'nothing delivered').toBe(0);
    expect(d.pace.state, 'pace').toBe('not started');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.delivered, 'the other campaign’s past').toBe(before);
  },
});

test({
  id: 'DEL-04', journey: J, surface: 'api', scenario: 'no-creative',
  title: 'A campaign with nothing that could air has delivered nothing, whatever its flight',
  given: 'A live campaign, days into its flight, with nothing attached',
  when: 'Its delivery is read',
  then: '0 delivered and every day in the series is 0',
  async run({ api, expect }) {
    const d = (await api.get('/v2/campaigns/cmp_1005/delivery')).body;
    expect(d.delivered, 'delivered').toBe(0);
    expect(d.series.every(x => x.imps === 0), 'every day empty').toBeTruthy();
  },
});

test({
  id: 'DEL-05', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Anything that has delivered is ended, never removed',
  given: 'The demo world: a banner that ended with 1.29L delivered, a live banner, a draft',
  when: 'Each is removed, and the live one is ended',
  then: 'Delivered ones are refused CAMPAIGN_HAS_DELIVERY and the deal’s total stands; the draft goes; End stops the live one today — no more serving, editing or resuming',
  async run({ api, expect }) {
    const deal = (await api.get('/v2/agreements/ag_1006')).body.delivered;
    const r = await api.del('/v2/campaigns/cmp_1030');
    expect(r.status, 'refused').toBe(422);
    expect(r.body.error, 'error').toBe('CAMPAIGN_HAS_DELIVERY');
    expect(r.body.hint, 'hint').toBeTruthy();
    expect((await api.get('/v2/campaigns/cmp_1030')).status, 'still on record').toBe(200);
    expect((await api.del('/v2/campaigns/cmp_1031')).status, 'the draft goes').toBe(200);

    const e = await api.post('/v2/campaigns/cmp_1007/end', {});
    expect(e.status, 'ended').toBe(200);
    expect(e.body.status, 'status').toBe('ended');
    expect(e.body.flight.ends, 'its flight ends today').toBe(day(0));
    expect(JSON.stringify(e.body.history.at(-1).changes), 'in its history').toContain('Ended');
    const s = await api.post('/v2/serve', serveAt({ property: 'toi', content_id: 'toi24', at: `${day(0)}T15:00:00+05:30` }));
    expect(s.body.campaign_id === 'cmp_1007', 'no longer served').toBeFalsy();
    expect((await api.patch('/v2/campaigns/cmp_1007', { goal: 3000000 })).body.error, 'no edits').toBe('CAMPAIGN_STOPPED');
    expect((await api.post('/v2/campaigns/cmp_1007/resume', {})).body.error, 'no resume').toBe('CAMPAIGN_STOPPED');
    expect((await api.post('/v2/campaigns/cmp_1007/end', {})).body.error, 'not twice').toBe('CAMPAIGN_STOPPED');
    expect((await api.del('/v2/campaigns/cmp_1007')).body.error, 'and never removed').toBe('CAMPAIGN_HAS_DELIVERY');
    expect((await api.get('/v2/agreements/ag_1006')).body.delivered, 'the deal’s total stands').toBe(deal);
  },
});

test({
  id: 'CR-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A file that cannot air is refused, and every failing check is named',
  given: 'The demo world',
  when: 'A 40-second, 86 MB, 640×360 video is offered as an L-band',
  then: 'The preview refuses it and each failure is listed separately, not summarised',
  async run({ api, expect }) {
    const r = await api.post('/v2/creatives/preview', {
      format: 'lband',
      file: { name: 'x.mp4', type: 'video/mp4', bytes: 90_000_000, width: 640, height: 360, duration_s: 40 },
    });
    const failed = r.body.checks.filter(c => !c.ok);
    expect(failed.length, 'failures named individually').toBeAtLeast(3);
    expect(failed.every(c => c.label && c.detail), 'each failure names the check and what was found').toBeTruthy();
    expect(failed.map(c => c.detail).join(' '), 'the number found sits next to the number required').toContain('the limit is');
  },
});

test({
  id: 'CR-02', journey: J, surface: 'api',
  title: 'Status follows the checks — never set by hand',
  given: 'The demo world',
  when: 'A conforming file and a failing file are both saved',
  then: 'The first is ready (saving is the approval) and the second is refused at the door',
  async run({ api, expect }) {
    const good = await api.post('/v2/creatives', { format: 'band', name: 'QA good', advertiser_id: 'adv_1001',
      file: { name: 'g.png', type: 'image/png', bytes: 120_000, width: 1920, height: 320 } });
    expect(good.body.status ?? good.body.creative?.status, 'good is ready').toBe('ready');
    const bad = await api.post('/v2/creatives', { format: 'band', name: 'QA bad', advertiser_id: 'adv_1001',
      file: { name: 'b.png', type: 'image/png', bytes: 120_000, width: 300, height: 50 } });
    const status = bad.body.status ?? bad.body.creative?.status ?? (bad.ok ? null : 'refused');
    expect(status, 'bad is refused').toBe('refused');
  },
});

test({
  id: 'CR-03', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A creative that is running somewhere cannot be deleted',
  given: 'cr_1011 is attached to a live campaign',
  when: 'Someone deletes it',
  then: 'It is refused with CREATIVE_IN_USE and told what to do first',
  async run({ api, expect }) {
    const r = await api.del('/v2/creatives/cr_1011');
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('CREATIVE_IN_USE');
    expect(r.body.hint, 'hint').toBeTruthy();
  },
});

test({
  id: 'CR-04', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A creative that has aired is archived, never deleted or handed to another advertiser — even once it is off every campaign',
  given: 'Freshfizz’s L-band (cr_1013) has aired on the cricket campaign; another Freshfizz L-band (cr_1014) never has',
  when: 'cr_1013 is taken off the campaign, then deleted, then moved to Tata; then archived; then cr_1014 is deleted',
  then: 'Delete and move are refused CREATIVE_HAS_DELIVERY; archiving works; the one that never aired can go',
  async run({ api, expect }) {
    expect((await api.patch('/v2/campaigns/cmp_1005', { creatives: [] })).status, 'taken off').toBe(200);
    const d = await api.del('/v2/creatives/cr_1013');
    expect(d.status, 'delete refused').toBe(422);
    expect(d.body.error, 'error').toBe('CREATIVE_HAS_DELIVERY');
    expect(d.body.hint, 'says what to do').toContain('archive');
    const m = await api.patch('/v2/creatives/cr_1013', { advertiser_id: 'adv_1002' });
    expect(m.body.error, 'move refused').toBe('CREATIVE_HAS_DELIVERY');
    expect((await api.post('/v2/creatives/cr_1013/archive', {})).status, 'archived').toBe(200);
    expect((await api.del('/v2/creatives/cr_1014')).status, 'never aired, so it can go').toBe(200);
  },
});

/* ---------- reporting ---------- */

test({
  id: 'REP-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Reporting splits by what we sell and by where it was measured',
  given: 'The demo world',
  when: 'The reporting schema is fetched',
  then: 'Partner is a dimension; platform, country and what-was-playing are not',
  async run({ api, expect }) {
    const dims = (await api.get('/v2/reporting/schema')).body.dimensions.map(d => d.id);
    expect(dims, 'partner is reportable').toContain('partner');
    for (const gone of ['platform', 'country', 'playing']) {
      expect(dims.includes(gone), `${gone} is not a dimension`).toBeFalsy();
    }
  },
});

test({
  id: 'REP-02', journey: J, surface: 'api',
  title: 'A split adds up to the unsplit total',
  given: 'The demo world',
  when: 'The same window is run once flat and once split by partner',
  then: 'The parts sum to the whole — reporting splits, it never blends',
  async run({ api, expect }) {
    const range = { from: '2026-07-20', to: '2026-08-13', metrics: ['imps'] };
    const flat = await api.post('/v2/reporting/run', { ...range, dimensions: [] });
    const split = await api.post('/v2/reporting/run', { ...range, dimensions: ['partner'] });
    const sum = split.body.rows.reduce((a, r) => a + r.values[0], 0);
    const total = flat.body.rows.reduce((a, r) => a + r.values[0], 0);
    expect(sum, 'partner split sums to the flat total').toBe(total);
  },
});

/* ---------- the mock layer itself ---------- */

test({
  id: 'MOCK-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Every scenario loads, and each one is a different world',
  given: 'A running server',
  when: 'Each named scenario is loaded in turn',
  then: 'All of them load, and their record counts differ as documented',
  async run({ api, expect }) {
    const list = (await api.get('/v2/mock/scenarios')).body.scenarios;
    expect(list.length, 'scenarios published').toBeAtLeast(5);
    const seen = new Set();
    for (const s of list) {
      const r = await api.post('/v2/mock/reset', { scenario: s.id });
      expect(r.ok, `${s.id} loads`).toBeTruthy();
      expect(r.body.scenario, `${s.id} is what loaded`).toBe(s.id);
      seen.add(JSON.stringify(r.body.counts));
    }
    expect(seen.size, 'the worlds are actually different').toBeAtLeast(4);
  },
});

test({
  id: 'MOCK-02', journey: J, surface: 'api',
  title: 'A reset re-issues the same ids, so a test can address a record by name',
  given: 'Any scenario',
  when: 'The demo world is loaded twice with bookings in between',
  then: 'cr_1011 is the Arena banner both times',
  async run({ api, expect }) {
    await api.post('/v2/mock/reset', { scenario: 'demo' });
    await api.post('/v2/agreements', { advertiser_id: 'adv_1001', name: 'QA noise', starts: '2026-09-01', ends: '2026-09-10', value: 1 });
    await api.post('/v2/mock/reset', { scenario: 'demo' });
    const c = await api.get('/v2/creatives/cr_1011');
    expect(c.body.name ?? c.body.creative?.name, 'cr_1011').toBe('arena_banner');
  },
});

test({
  id: 'MOCK-03', journey: J, surface: 'api',
  title: 'An unknown scenario is refused, and lists the ones that exist',
  given: 'A running server',
  when: 'A scenario nobody defined is requested',
  then: 'It is refused 422 and the hint names every real scenario',
  async run({ api, expect }) {
    const r = await api.post('/v2/mock/reset', { scenario: 'does-not-exist' });
    expect(r.status, 'status').toBe(422);
    expect(r.body.error, 'error').toBe('SCENARIO_UNKNOWN');
    expect(r.body.hint, 'hint lists the real ones').toContain('demo');
  },
});
