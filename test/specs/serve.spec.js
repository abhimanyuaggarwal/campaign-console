/* ═════ serve.spec.js — what a live player gets when it asks. ═════

   No browser. The answering service is the seam the Player Console's Special line points at, and it
   has to fail closed: an ad on screen, a surface nobody wired, a request missing a fact — each is a
   named "none", never a guess.                                                                    */

import { test } from '../harness.js';

const J = 'Serving a live stream';

// today, at an Indian wall-clock hour — the demo flights roll around today, so any day near it is in
const at = hour => `${new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00+05:30`;
const ask = (over = {}) => ({ session_id: 'sess-1', property: 'toi', platform: 'web', country: 'India',
  content_type: 'live', ad_playing: false, content_id: 'toi24', at: at(15), ...over });

test({
  id: 'SV-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A wired live surface gets one creative, with its schedule and how long the answer took',
  given: 'The demo world — the Arena banner runs on TOI FAST, all day',
  when: 'A TOI web viewer on the headlines channel asks at 3 pm',
  then: 'The answer is that banner, first at 30 s, not exclusive, in well under the player’s wait',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask());
    expect(r.status, 'status').toBe(200);
    expect(r.body.answer, 'answer').toBe('overlay');
    expect(r.body.campaign_id, 'campaign').toBe('cmp_1007');
    expect(r.body.creative.id, 'creative').toBe('cr_1011');
    expect(r.body.exposure.first_at_s, 'first showing').toBe(30);
    expect(r.body.exclusive_session, 'not exclusive').toBe(false);
    expect(r.body.layout?.id, 'the player’s layout').toBe('player_bottom');
    expect(r.body.answered_in_ms < 50, 'answered fast').toBeTruthy();
  },
});

test({
  id: 'SV-02', journey: J, surface: 'api',
  title: 'Nothing goes over an ad that is playing',
  given: 'The same viewer',
  when: 'The player says an ad is on screen',
  then: 'The answer is none, and says why',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask({ ad_playing: true }));
    expect(r.body.answer, 'answer').toBe('none');
    expect(r.body.reason, 'reason').toBe('AD_PLAYING');
  },
});

test({
  id: 'SV-03', journey: J, surface: 'api',
  title: 'On-demand viewing is answered none by name, not matched to a live campaign',
  given: 'The same viewer',
  when: 'The content type is vod',
  then: 'The answer is none with CONTENT_TYPE_NOT_SOLD',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask({ content_type: 'vod' }));
    expect(r.body.answer, 'answer').toBe('none');
    expect(r.body.reason, 'reason').toBe('CONTENT_TYPE_NOT_SOLD');
  },
});

test({
  id: 'SV-04', journey: J, surface: 'api',
  title: 'A surface nobody wired in the Player Console gets nothing',
  given: 'MensXP has no live player carrying the console’s line',
  when: 'A MensXP viewer asks',
  then: 'The answer is none with SURFACE_NOT_WIRED, naming the surface',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask({ property: 'mx', content_id: undefined }));
    expect(r.body.answer, 'answer').toBe('none');
    expect(r.body.reason, 'reason').toBe('SURFACE_NOT_WIRED');
    expect(r.body.property, 'names the property').toBe('mx');
  },
});

test({
  id: 'SV-05', journey: J, surface: 'api',
  title: 'An exclusivity campaign answers first and asks the player to hold the session',
  given: 'Freshfizz holds Special Live evenings on Cricbuzz',
  when: 'A Cricbuzz Android viewer on that series asks at 8 pm',
  then: 'The L-band is served with exclusive_session set',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask({ property: 'cb', platform: 'android', content_id: 'indaus', at: at(20) }));
    expect(r.body.answer, 'answer').toBe('overlay');
    expect(r.body.campaign_id, 'campaign').toBe('cmp_1005');
    expect(r.body.format, 'format').toBe('lband');
    expect(r.body.exclusive_session, 'session held').toBe(true);
    expect(r.body.layout?.id, 'layout').toBe('l_50');
  },
});

test({
  id: 'SV-06', journey: J, surface: 'api',
  title: 'Outside its daypart a campaign is not served — and Special Live has none',
  given: 'The Arena banner on TOI FAST, moved to evenings; the Freshfizz hold on Cricbuzz Special Live',
  when: 'A TOI viewer asks at 10 am and at 8 pm; a Cricbuzz Special Live viewer asks at 10 am',
  then: 'The banner answers only in the evening; the Special Live hold answers at any hour, because an event airs when it airs',
  async run({ api, expect }) {
    const t = (await api.get('/v2/campaigns/cmp_1007')).body.targeting;
    const p = await api.patch('/v2/campaigns/cmp_1007', { targeting: { ...t, daypart: 'prime' } });
    expect(p.status, 'moved to evenings').toBe(200);
    expect((await api.post('/v2/serve', ask({ at: at(10) }))).body.reason, '10 am').toBe('NOTHING_BOOKED');
    expect((await api.post('/v2/serve', ask({ at: at(20) }))).body.campaign_id, '8 pm').toBe('cmp_1007');
    const cb = await api.post('/v2/serve', ask({ property: 'cb', platform: 'android', content_id: 'indaus', at: at(10) }));
    expect(cb.body.campaign_id, 'Special Live at 10 am').toBe('cmp_1005');
  },
});

test({
  id: 'SV-07', journey: J, surface: 'api',
  title: 'Without the kind of live, a campaign bought on one kind is skipped and said so — never guessed',
  given: 'Freshfizz bought Special Live only, on Cricbuzz evenings',
  when: 'The player asks without a content id or a live kind, then again saying the kind',
  then: 'First: none, with the campaign and the missing fact in the skipped list. Then: the L-band',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', ask({ property: 'cb', platform: 'android', content_id: undefined, at: at(20) }));
    expect(r.body.answer, 'answer').toBe('none');
    expect(r.body.skipped.map(s => `${s.campaign_id}:${s.reason}`), 'skipped').toEqual(['cmp_1005:NEEDS_LIVE_KIND']);
    const k = await api.post('/v2/serve', ask({ property: 'cb', platform: 'android', content_id: undefined, live_kind: 'special', at: at(20) }));
    expect(k.body.answer, 'with the kind').toBe('overlay');
    expect(k.body.campaign_id, 'campaign').toBe('cmp_1005');
  },
});

test({
  id: 'SV-08', journey: J, surface: 'api',
  title: 'A request missing a fact is refused with the fields named',
  given: 'Nothing',
  when: 'An empty request is sent',
  then: '422 REQUEST_INCOMPLETE lists all six facts the player has to send',
  async run({ api, expect }) {
    const r = await api.post('/v2/serve', {});
    expect(r.status, 'status').toBe(422);
    expect(r.body.reason, 'reason').toBe('REQUEST_INCOMPLETE');
    expect(r.body.missing, 'fields').toEqual(['session_id', 'property', 'platform', 'country', 'content_type', 'ad_playing']);
  },
});

/* ---------- 30 Nov 2026: the pre-roll break asks too ---------- */

const pre = (over = {}, brk = 'preroll') => {
  const q = { session_id: 'sess-1', property: 'toi', platform: 'web', country: 'India',
    content_type: 'live', content_id: 'toi24', at: at(15), ...over };
  return `/v2/serve/${brk}?` + new URLSearchParams(q).toString();
};

test({
  id: 'SV-09', journey: J, surface: 'api', tags: ['smoke'],
  title: 'The pre-roll break gets the video spot in the player’s own language, with every copy Slike made',
  given: 'The demo world — the Arena 20s spot runs before FAST and loop lives on TOI, ET and NBT',
  when: 'A TOI web viewer starts the headlines channel and the pre-roll line asks',
  then: 'A VAST 4.2 inline linear ad: 20 s, four progressive MP4s, the website as click-through; the overlay line still gets an overlay',
  async run({ base, api, expect }) {
    const r = await fetch(base + pre());
    expect(r.status, 'status').toBe(200);
    expect(r.headers.get('content-type'), 'xml').toContain('application/xml');
    expect(r.headers.get('x-console-answer'), 'decision header').toContain('spot; campaign=cmp_1024');
    const x = await r.text();
    expect(x, 'VAST').toContain('<VAST version="4.2">');
    expect(x, 'length').toContain('<Duration>00:00:20.000</Duration>');
    expect((x.match(/<MediaFile /g) || []).length, 'copies').toBe(4);
    expect(x, 'absolute media URL').toContain(`${base}/samples/spot_arena_20s.mp4`);
    expect(x, 'website').toContain('https://marutisuzuki.example/arena');
    expect(x, 'who it is, for counting').toContain('<UniversalAdId idRegistry="campaign-console">cr_1023</UniversalAdId>');
    const overlay = await api.post('/v2/serve', ask());
    expect(overlay.body.answer, 'the out-stream line never gets a spot').toBe('overlay');
  },
});

test({
  id: 'SV-10', journey: J, surface: 'api',
  title: 'A pre-roll line nobody wired gets an empty answer, and a spot bought there reads not placed',
  given: 'Maharashtra Times carries the overlay line but not the pre-roll line',
  when: 'Its pre-roll asks, and a spot campaign is booked on it',
  then: 'Empty VAST with SURFACE_NOT_WIRED in the header; the campaign is "not placed"; JSON callers get the same',
  async run({ base, api, expect }) {
    const r = await fetch(base + pre({ property: 'mt', content_id: '' }));
    expect(r.headers.get('x-console-answer'), 'reason').toContain('SURFACE_NOT_WIRED');
    expect(await r.text(), 'empty').toContain('<VAST version="4.2"/>');
    const j = await api.post('/v2/serve', { ...ask({ property: 'mt', content_id: undefined }), slot: 'preroll' });
    expect(j.body.reason, 'json').toBe('SURFACE_NOT_WIRED');
    const b = await api.post('/v2/agreements/ag_1006/campaigns', { format: 'spot', deal_type: 'impressions', goal: 10000,
      placement: 'preroll', targeting: { properties: ['mt'], streams: ['loop'] }, creatives: [{ creative_id: 'cr_1023' }] });
    expect(b.body.campaign?.status, 'not placed').toBe('not placed');
  },
});

/* ---------- 9 Dec 2026 (user call): the stream's own breaks, and the skip ---------- */

test({
  id: 'SV-13', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A spot plays in the breaks its campaign took — mid-roll on the stream’s own marker, never a post-roll it did not take — and carries its skip',
  given: 'The Arena spot took mid-roll and is skippable after 5 s; the Maharashtra Times spot took nothing and is not skippable',
  when: 'TOI’s mid-roll line asks on a marker, its post-roll line asks, and its pre-roll line asks; then the MT spot is moved to TOI and the mid-roll asks again',
  then: 'The mid-roll gets the Arena spot with skipoffset 00:00:05 (the JSON says break, breaks and skip_after_s); the post-roll is empty NOTHING_BOOKED; the pre-roll VAST carries the same skipoffset; a spot that took no mid-roll is never answered there, and its VAST has no skipoffset',
  async run({ base, api, expect }) {
    const mid = await fetch(base + pre({}, 'midroll'));
    expect(mid.headers.get('x-console-answer'), 'the mid-roll line').toContain('spot; campaign=cmp_1024');
    const x = await mid.text();
    expect(x, 'skippable in the player’s own words').toContain('<Linear skipoffset="00:00:05.000">');
    const j = await api.post('/v2/serve', { ...ask({ ad_playing: undefined }), slot: 'midroll' });
    expect([j.body.answer, j.body.break, j.body.breaks, j.body.skip_after_s], 'the JSON').toEqual(['spot', 'midroll', ['preroll', 'midroll'], 5]);
    const post = await fetch(base + pre({}, 'postroll'));
    expect(post.headers.get('x-console-answer'), 'no post-roll was taken').toContain('none; reason=NOTHING_BOOKED');
    expect(await (await fetch(base + pre())).text(), 'the pre-roll says the same skip').toContain('skipoffset="00:00:05.000"');
    // the MT spot (no mid-roll, not skippable) moved onto ET's Special Live, where the Arena spot does not run (TOI's is Freshfizz's)
    const moved = await api.patch('/v2/campaigns/cmp_1028', { targeting: { properties: ['et'], streams: ['special'] } });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    const loop = { content_id: '', live_kind: 'special' };
    const preMt = await fetch(base + pre({ ...loop, property: 'et' }));
    expect(preMt.headers.get('x-console-answer'), 'its pre-roll').toContain('campaign=cmp_1028');
    expect((await preMt.text()).includes('skipoffset'), 'not skippable: no skipoffset').toBe(false);
    const midMt = await fetch(base + pre({ ...loop, property: 'et' }, 'midroll'));
    expect(midMt.headers.get('x-console-answer'), 'never in a break it did not take').toContain('none; reason=NOTHING_BOOKED');
  },
});

test({
  id: 'SV-14', journey: J, surface: 'api',
  title: 'A break nobody wired is said on the campaign, and a post-roll needs a stream that ends',
  given: 'NBT carries the pre-roll line but not the mid-roll line; a campaign bought on FAST only',
  when: 'The Arena spot (TOI, ET, NBT; mid-roll on) is read; NBT’s mid-roll asks; a spot is booked on ET FAST with post-roll; then on ET’s Special Live with post-roll',
  then: 'The campaign is live with NBT named under its mid-roll surfaces; NBT’s mid-roll is SURFACE_NOT_WIRED; the FAST booking is refused BREAK_NOT_POSSIBLE by name; the Special Live one books and its description says when the event ends',
  async run({ base, api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1024')).body;
    expect(c.status, 'live — the pre-roll line is wired').toBe('live');
    expect(c.surfaces.slot, 'its own slot').toBe('preroll');
    expect([...new Set(c.surfaces.also.midroll.off.map(s => s.property))], 'the mid-roll line NBT lacks').toEqual(['nbt']);
    const r = await fetch(base + pre({ property: 'nbt', content_id: '' }, 'midroll'));
    expect(r.headers.get('x-console-answer'), 'NBT’s mid-roll').toContain('SURFACE_NOT_WIRED');
    const book = targeting => api.post('/v2/agreements/ag_1006/campaigns', { format: 'spot', deal_type: 'impressions', goal: 10000,
      placement: 'preroll', targeting, exposure: { postroll: true }, creatives: [{ creative_id: 'cr_1023' }] });
    const no = await book({ properties: ['et'], streams: ['fast'] });
    expect([no.status, no.body.error], 'refused by name').toEqual([422, 'BREAK_NOT_POSSIBLE']);
    expect(no.body.hint, 'with the rule').toContain('only Special Live ends');
    const yes = await book({ properties: ['et'], streams: ['special'] });
    expect(yes.status, JSON.stringify(yes.body)).toBe(201);
    expect(yes.body.campaign.exposure, 'what it took').toEqual({ midroll: false, postroll: true, skip_after_s: 0 });
    expect(yes.body.campaign.owns, 'said as it is').toContain('before the stream and when the event ends');
  },
});

test({
  id: 'SV-11', journey: J, surface: 'api',
  title: 'An overlay carries the advertiser’s website when it has one',
  given: 'The Arena banner, with a website saved on it',
  when: 'The out-stream line asks',
  then: 'The creative in the answer carries it as click_url',
  async run({ api, expect }) {
    await api.patch('/v2/creatives/cr_1011', { landing_url: 'https://marutisuzuki.example/arena' });
    const r = await api.post('/v2/serve', ask());
    expect(r.body.creative.click_url, 'click_url').toBe('https://marutisuzuki.example/arena');
  },
});

// days on the business clock — Indian time, like the server's today() (UAT P2)
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);

test({
  id: 'SV-12', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Each daypart is answered in its own hours — late night runs 11 pm to 6 am',
  given: 'Freshfizz holds Speaking Tree loops exclusively at late night; Arena runs a banner there in the afternoon',
  when: 'The loop asks at 23:30, 02:30, 05:59, 06:00 and 14:00',
  then: 'Freshfizz answers all night, Arena in the afternoon, and nobody at 6 am',
  async run({ api, expect }) {
    const zone = daypart => ({ properties: ['st'], streams: ['loop'], daypart });
    const flight = { starts: day(0), ends: day(3) };
    const night = await api.post('/v2/agreements/ag_1004/campaigns', { name: 'QA — late night', format: 'band',
      placement: 'over', deal_type: 'exclusivity', targeting: zone('night'), flight, creatives: [{ creative_id: 'cr_1017' }] });
    expect(night.status, 'late night booked').toBe(201);
    const noon = await api.post('/v2/agreements/ag_1006/campaigns', { name: 'QA — afternoons', format: 'band',
      placement: 'over', deal_type: 'impressions', goal: 100000, targeting: zone('afternoon'), flight,
      creatives: [{ creative_id: 'cr_1011' }] });
    expect(noon.status, 'afternoons booked beside it').toBe(201);
    const who = async hhmm => (await api.post('/v2/serve', ask({ property: 'st', content_id: 'staarti',
      at: `${day(1)}T${hhmm}:00+05:30` }))).body.campaign_id || null;
    for (const t of ['23:30', '02:30', '05:59']) expect(await who(t), t).toBe(night.body.campaign.id);
    expect(await who('06:00'), '06:00').toBe(null);
    expect(await who('14:00'), '14:00').toBe(noon.body.campaign.id);
  },
});
