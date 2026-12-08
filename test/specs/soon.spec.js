/* ═════ soon.spec.js — the 8 Dec 2026 UAT's "Soon" findings, as rules over HTTP. ═════

   No browser. Each case is one finding (S1–S16 in docs/UAT-2026-12-08.md) held as a rule: what a
   spot's delivery says beyond impressions, which numbers are counted and which are worked out from
   them, when the counts were taken, what the Campaigns room flags, which no-op moves are refused, and
   what the edge refuses instead of quietly cutting.                                                 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from '../harness.js';

const J = 'Soon — the 8 Dec UAT';
const here = path.dirname(fileURLToPath(import.meta.url));

// days on the business clock: Indian time, like the server's today()
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const dayAt = ms => new Date(ms + 330 * 60000).toISOString().slice(0, 10);
const BANNER = (over = {}) => ({ name: 'QA — banner', format: 'band', placement: 'over', deal_type: 'impressions',
  goal: 100000, targeting: { properties: ['toi'], streams: ['fast'] }, flight: { starts: day(1), ends: day(6) },
  creatives: [{ creative_id: 'cr_1011' }], ...over });
const row = async (api, id) => (await api.get('/v2/campaigns')).body.campaigns.find(c => c.id === id);

test({
  id: 'SOON-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A spot’s delivery carries how many were watched to the end, counted beside the impressions',
  given: 'The Arena spot before the news, part-way through its flight',
  when: 'Its delivery is read',
  then: 'It names its seat (pre-roll) and carries completed views — fewer than its impressions, more than none',
  async run({ api, expect }) {
    const d = (await api.get('/v2/campaigns/cmp_1024/delivery')).body;
    expect(d.slot, 'a spot').toBe('preroll');
    expect(d.completes, 'watched to the end').toBeAtLeast(1);
    expect(d.completes, 'never more than were shown').toBeAtMost(d.delivered - 1);
  },
});

test({
  id: 'SOON-02', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Reports say Completed, not Views, and every rate is worked out from two counts and labelled so',
  given: 'The reporting schema, and a report by campaign with every column',
  when: 'The schema is read and the report is run',
  then: 'Impressions, Completed and Taps are counted; Completion rate and CTR are derived percentages that match the counts in the same row',
  async run({ api, expect }) {
    const s = (await api.get('/v2/reporting/schema')).body.metrics;
    expect(s.map(m => [m.id, m.name, m.kind]), 'the columns').toEqual([
      ['imps', 'Impressions', 'counted'], ['completes', 'Completed', 'counted'],
      ['completion_rate', 'Completion rate', 'derived'], ['taps', 'Taps', 'counted'], ['ctr', 'CTR', 'derived']]);
    expect(s.filter(m => m.kind === 'derived').every(m => m.unit === '%'), 'rates are percentages').toBeTruthy();
    const r = (await api.post('/v2/reporting/run', { dimensions: ['campaign'],
      metrics: ['imps', 'completes', 'completion_rate', 'taps', 'ctr'] })).body;
    expect(r.rows.length, 'rows').toBeAtLeast(3);
    for (const x of r.rows) {
      const [imps, completes, rate, taps, ctr] = x.values;
      expect(rate, `${x.keys[0]} completion rate`).toBe(Math.round((completes / imps) * 1000) / 10);
      // nothing that could be tapped reads blank, never 0.00% (in the demo a campaign runs one creative)
      expect(ctr, `${x.keys[0]} CTR`).toBe(taps == null ? null : Math.round((taps / imps) * 10000) / 100);
    }
    const [ti, tc, tr] = r.totals;
    expect(tr, 'the total rate is worked out from the totals, never averaged').toBe(Math.round((tc / ti) * 1000) / 10);
  },
});

test({
  id: 'SOON-03', journey: J, surface: 'api',
  title: 'Taps are counted only where a tap opens something',
  given: 'The Arena banner (its creative opens a website) and the Freshfizz L-band (none of its creatives does)',
  when: 'Their deliveries are read',
  then: 'The banner has taps, fewer than its impressions; the L-band’s are blank, not zero — nothing could be tapped',
  async run({ api, expect }) {
    const cr = (await api.get('/v2/creatives/cr_1011')).body;
    expect(!!cr.landing_url, 'the banner opens a website').toBeTruthy();
    const banner = (await api.get('/v2/campaigns/cmp_1007/delivery')).body;
    expect(banner.taps, 'tapped').toBeAtLeast(1);
    expect(banner.taps, 'a small share of what was shown').toBeAtMost(banner.delivered / 20);
    const lband = (await api.get('/v2/campaigns/cmp_1005/delivery')).body;
    expect(lband.taps, 'nothing to tap').toBe(null);
    const r = (await api.post('/v2/reporting/run', { dimensions: ['campaign'], metrics: ['taps', 'ctr'],
      filters: { campaign: ['cmp_1005'] } })).body;
    expect(r.rows[0].values, 'blank in a report').toEqual([null, null]);
  },
});

test({
  id: 'SOON-04', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Behind says what it needs a day from here, next to what it has been doing',
  given: 'The Arena banner on NBT Live, behind',
  when: 'Its delivery is read',
  then: 'Its pace carries the impressions it needs a day for the days left, and its average over the complete days counted',
  async run({ api, expect }) {
    const d = (await api.get('/v2/campaigns/cmp_1027/delivery')).body;
    expect(d.pace.state, 'behind').toBe('behind');
    const left = d.pace.goal - d.delivered;
    expect(d.pace.need_per_day, 'what it needs a day').toBe(Math.ceil(left / Math.max(1, d.pace.days_left)));
    const done = d.series.filter(s => !s.so_far);
    const counted = done.filter(s => s.day >= done.find(x => x.imps)?.day);
    expect(d.pace.per_day, 'what it has been doing, over whole days')
      .toBe(Math.round(counted.reduce((a, s) => a + s.imps, 0) / counted.length));
    expect(d.pace.need_per_day, 'more than it has been doing').toBeAtLeast(d.pace.per_day + 1);
  },
});

test({
  id: 'SOON-05', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Counts say when they were taken, and today’s are marked as so far',
  given: 'A campaign mid-flight and a report over the last 14 days',
  when: 'Its delivery and the report are read',
  then: 'Both carry the moment the counts were taken (today, not in the future); only today’s day in the series is marked so far',
  async run({ api, expect }) {
    const d = (await api.get('/v2/campaigns/cmp_1007/delivery')).body;
    expect(d.counted_to, 'a moment').toBeAtLeast(Date.now() - 864e5);
    expect(d.counted_to, 'never ahead of now').toBeAtMost(Date.now());
    expect(dayAt(d.counted_to), 'taken today').toBe(day(0));
    expect(d.series.filter(s => s.so_far).map(s => s.day), 'today alone is so far').toEqual([day(0)]);
    const r = (await api.post('/v2/reporting/run', { dimensions: ['day'] })).body;
    expect(r.counted_to, 'the report says it too').toBe(d.counted_to);
  },
});

test({
  id: 'SOON-06', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A paused campaign that still owes impressions stays in Needs attention, with the day it was paused',
  given: 'The Arena banner on NBT Live, behind',
  when: 'It is paused, then resumed',
  then: 'Paused, it is flagged paused with what it owes and when; resumed, it is flagged behind again',
  async run({ api, expect }) {
    expect((await api.post('/v2/campaigns/cmp_1027/pause')).status, 'paused').toBe(200);
    const r = await row(api, 'cmp_1027');
    expect(r.attention?.kind, 'still needs attention').toBe('paused');
    expect(r.attention.owed, 'what it owes').toBe(r.goal - r.delivered);
    expect(dayAt(r.attention.paused_at), 'since when').toBe(day(0));
    await api.post('/v2/campaigns/cmp_1027/resume');
    expect((await row(api, 'cmp_1027')).attention?.kind, 'back to behind').toBe('behind');
  },
});

test({
  id: 'SOON-07', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A zone booked past what its viewing offers is flagged Oversold in the room',
  given: 'A banner booked into FAST on TOI for next week with a goal far beyond what that viewing offers',
  when: 'The Campaigns room is read',
  then: 'It is flagged oversold with what it is owed beside the ≈ free room the counted viewing leaves; a small booking elsewhere is not',
  async run({ api, expect }) {
    const big = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ name: 'QA — too big', goal: 5000000 }));
    expect(big.status, `booked (${big.body.error || ''}) — a shortfall warns, never blocks`).toBe(201);
    const small = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ name: 'QA — small', goal: 1000,
      targeting: { properties: ['et'], streams: ['loop'] } }));
    expect(small.status, 'booked').toBe(201);
    const a = (await row(api, big.body.campaign.id)).attention;
    expect(a?.kind, 'oversold').toBe('oversold');
    expect(a.owed, 'what it is owed').toBe(5000000);
    expect(a.free, 'the room left, under what it is owed').toBeAtMost(a.owed - 1);
    expect((await row(api, small.body.campaign.id)).attention, 'the small one is fine').toBe(null);
  },
});

test({
  id: 'SOON-08', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Pause and resume refuse moves that change nothing',
  given: 'A live campaign, a paused one, and one whose flight is over',
  when: 'The paused one is paused again, the live one is resumed, and the ended one is paused',
  then: 'ALREADY_PAUSED, NOT_PAUSED and FLIGHT_OVER — no history line for any of them, and the ended one stays ended',
  async run({ api, expect }) {
    await api.post('/v2/campaigns/cmp_1027/pause');
    const again = await api.post('/v2/campaigns/cmp_1027/pause');
    expect([again.status, again.body.error], 'paused twice').toEqual([422, 'ALREADY_PAUSED']);
    const h = (await api.get('/v2/campaigns/cmp_1027')).body.history.filter(x => x.changes.includes('Paused'));
    expect(h.length, 'one line').toBe(1);
    const resume = await api.post('/v2/campaigns/cmp_1007/resume');
    expect(resume.body.error, 'resuming what isn’t paused').toBe('NOT_PAUSED');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.history.some(x => x.changes.includes('Resumed')), 'no line').toBeFalsy();
    const ended = await api.post('/v2/campaigns/cmp_1030/pause');
    expect(ended.body.error, 'pausing what has ended').toBe('FLIGHT_OVER');
    expect((await row(api, 'cmp_1030')).phase, 'still in Ended').toBe('ended');
  },
});

test({
  id: 'SOON-09', journey: J, surface: 'api',
  title: 'The CSV tells two campaigns apart and never hands a spreadsheet a formula',
  given: 'Two campaigns renamed to the same name, one starting with “=”',
  when: 'A report by campaign is exported',
  then: 'Each row carries its campaign id; the name is written with a leading quote so a spreadsheet shows it as text',
  async run({ api, expect, base }) {
    await api.patch('/v2/campaigns/cmp_1007', { name: '=HYPERLINK("x")' });
    await api.patch('/v2/campaigns/cmp_1027', { name: '=HYPERLINK("x")' });
    const csv = await (await fetch(`${base}/v2/reporting/export?dimensions=campaign&metrics=imps`)).text();
    const lines = csv.split('\n');
    expect(lines[0], 'the header').toBe('Campaign,Campaign id,Impressions');
    const named = lines.filter(l => l.includes('HYPERLINK'));
    expect(named.length, 'two rows, apart').toBe(2);
    expect(named.every(l => l.startsWith('"\'=HYPERLINK(""x"")"')), `quoted as text: ${named[0]}`).toBeTruthy();
    expect(named.map(l => l.split(',')[1]).sort(), 'their ids').toEqual(['cmp_1007', 'cmp_1027']);
  },
});

test({
  id: 'SOON-10', journey: J, surface: 'api',
  title: 'A reset leaves nothing of the old world behind: no late answer from the stand-in Slike, and files kept per server',
  given: 'A spot whose bytes have just gone to the stand-in Slike',
  when: 'The world is reset before Slike answers, and a new spot takes the same id',
  then: 'The new spot is still processing after the old answer was due; the bytes landed in this server’s own uploads folder',
  async run({ api, expect, base, wait }) {
    const SPOT = { name: 'qa_spot.mp4', type: 'video/mp4', kind: 'video', bytes: 9_400_000, width: 1920, height: 1080,
      duration_s: 15, codec: 'avc1', fps: 25, fps_constant: true, audio: true, audio_codec: 'mp4a', loudness_lufs: -16.7 };
    const s = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot', advertiser_id: 'adv_1001', file: SPOT })).body;
    const put = await fetch(`${base}/v2/creatives/${s.id}/file`, { method: 'PUT', body: Buffer.from('not really a video'),
      headers: { 'content-type': 'application/octet-stream' } });
    const { url } = await put.json();
    const port = new URL(base).port;
    expect(fs.existsSync(path.join(here, '..', '..', 'uploads', port, path.basename(url))), 'kept per server').toBeTruthy();
    await api.post('/v2/mock/reset', { scenario: 'demo' });
    const again = (await api.post('/v2/creatives', { format: 'spot', name: 'QA spot again', advertiser_id: 'adv_1001', file: SPOT })).body;
    expect(again.id, 'the same id, re-issued').toBe(s.id);
    await wait(3000);
    expect((await api.get(`/v2/creatives/${again.id}`)).body.status, 'the old answer never landed').toBe('processing');
  },
});

test({
  id: 'SOON-11', journey: J, surface: 'api',
  title: 'A name that is too long is refused by the numbers, never cut quietly',
  given: 'A campaign, a creative and a deal',
  when: 'Each is given a name one character over its limit, then one at the limit',
  then: 'TEXT_TOO_LONG naming the field, the length found and the most allowed; at the limit the name is kept whole',
  async run({ api, expect }) {
    const over = n => 'x'.repeat(n);
    const c = await api.patch('/v2/campaigns/cmp_1007', { name: over(81) });
    expect([c.body.error, c.body.field, c.body.found, c.body.max], 'campaign').toEqual(['TEXT_TOO_LONG', 'name', 81, 80]);
    expect((await api.patch('/v2/campaigns/cmp_1007', { name: over(80) })).body.campaign.name.length, 'kept whole').toBe(80);
    const cr = await api.patch('/v2/creatives/cr_1011', { name: over(61) });
    expect([cr.body.error, cr.body.max], 'creative').toEqual(['TEXT_TOO_LONG', 60]);
    const ag = await api.patch('/v2/agreements/ag_1006', { name: over(121) });
    expect([ag.body.error, ag.body.max], 'deal').toEqual(['TEXT_TOO_LONG', 120]);
    const po = await api.patch('/v2/agreements/ag_1006', { po_number: over(81) });
    expect([po.body.error, po.body.field], 'the PO too').toEqual(['TEXT_TOO_LONG', 'po_number']);
    const booked = await api.post('/v2/agreements/ag_1006/campaigns', BANNER({ name: over(81) }));
    expect(booked.body.error, 'booking').toBe('TEXT_TOO_LONG');
  },
});

test({
  id: 'SOON-12', journey: J, surface: 'api',
  title: 'A saved report must be one that can run',
  given: 'The saved reports',
  when: 'A report is saved with no setup, with a row that does not exist, with no columns, then a good one',
  then: 'REPORT_INVALID naming what is wrong each time; the good one saves and the list still reads',
  async run({ api, expect }) {
    const none = await api.post('/v2/reports', { name: 'Broken' });
    expect([none.status, none.body.error], 'no setup').toEqual([422, 'REPORT_INVALID']);
    const dim = await api.post('/v2/reports', { name: 'Broken', config: { dimensions: ['planet'], metrics: ['imps'] } });
    expect([dim.body.error, dim.body.field], 'unknown row').toEqual(['REPORT_INVALID', 'dimensions']);
    const met = await api.post('/v2/reports', { name: 'Broken', config: { dimensions: ['day'], metrics: [] } });
    expect([met.body.error, met.body.field], 'no columns').toEqual(['REPORT_INVALID', 'metrics']);
    const ok = await api.post('/v2/reports', { name: 'Fine', config: { dimensions: ['day'], metrics: ['imps', 'ctr'],
      range: { preset: '7' }, filters: { campaign: ['cmp_1007'] } } });
    expect(ok.status, `saved (${ok.body.error || ''})`).toBe(200);
    const list = (await api.get('/v2/reports')).body.reports;
    expect(list.every(r => r.config?.dimensions?.length && r.config?.metrics?.length), 'every saved report can run').toBeTruthy();
  },
});
