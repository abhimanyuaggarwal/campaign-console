/* ═════ reports.spec.js — the report engine as ad-ops meets it. ═════ */

import { test } from '../harness.js';

const J = 'Reports';

const openReports = async (ev, wait) => { await ev(() => go('reporting')); await wait(1000); };

test({
  id: 'RP-01', journey: J, tags: ['smoke'],
  title: 'Saved reports open with delivery already on screen',
  given: 'The demo world',
  when: 'Reports is opened',
  then: 'The saved reports are listed, delivery by day among them',
  async run({ ev, expect, wait }) {
    await openReports(ev, wait);
    expect(await ev(() => document.body.innerText), 'saved reports').toContain('Delivery by day');
  },
});

test({
  id: 'RP-02', journey: J, tags: ['smoke'],
  title: 'Distribution partners are reportable; screens and countries are not',
  given: 'The reports screen',
  when: 'The available splits are read',
  then: 'Partner is offered, and platform, country and what-was-playing are absent',
  async run({ ev, expect, wait }) {
    await openReports(ev, wait);
    const dims = await ev(async () => (await fetch('/v2/reporting/schema').then(r => r.json())).dimensions.map(d => d.name));
    expect(dims.join(' | '), 'partner').toContain('Distribution partner');
    const text = dims.join(' ').toLowerCase();
    for (const gone of ['platform', 'country', 'playing', 'device']) {
      expect(text.includes(gone), `${gone} not offered`).toBeFalsy();
    }
  },
});

test({
  id: 'RP-03', journey: J,
  title: 'The date range lives on the report, not among the filters',
  given: 'The reports screen',
  when: 'The filter row is inspected',
  then: 'There is no second date control competing with the range at the top',
  async run({ ev, expect, wait }) {
    await openReports(ev, wait);
    expect(await ev(() => !!document.querySelector('#d-reports')), 'no date filter chip').toBeFalsy();
  },
});

test({
  id: 'RP-04', journey: J, scenario: 'empty',
  title: 'With nothing delivered, reporting says so rather than showing zeroes',
  given: 'Nothing sold yet',
  when: 'Reports is opened',
  then: 'An empty state appears instead of a grid of noughts',
  async run({ ev, expect, wait }) {
    await openReports(ev, wait);
    const zeros = await ev(() => (document.body.innerText.match(/\b0\b/g) || []).length);
    expect(await ev(() => !!document.querySelector('#main .empty, .rempty')), 'says it plainly').toBeTruthy();
    expect(zeros, 'not a wall of zeroes').toBeAtMost(6);
  },
});

test({
  id: 'RP-05', journey: J,
  title: 'Export carries the report you are looking at',
  given: 'A report on screen',
  when: 'The export link is built',
  then: 'It carries the same window and the same splits, through the one API layer',
  async run({ ev, expect, wait }) {
    await openReports(ev, wait);
    const url = await ev(() => API.reporting.exportUrl({ from: '2026-08-01', to: '2026-08-13', dimensions: 'partner' }));
    expect(url, 'endpoint').toContain('/v2/reporting/export');
    expect(url, 'window').toContain('from=2026-08-01');
    expect(url, 'split').toContain('dimensions=partner');
  },
});

/* ---------- Looker filters (9 Dec 2026, user call): a filter says `is` or `is not` ---------- */

test({
  id: 'RP-06', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A report filter can say "is not": the values named are left out, everything else stays',
  given: 'The demo world, a report by property over the last 30 days',
  when: 'It is run once whole, once for Times of India only, and once for everything but Times of India',
  then: 'The two filtered runs add back up to the whole — counted rows, nothing estimated — and the export carries the same "is not"',
  async run({ api, expect, base: url }) {
    const base = { from: '2026-11-10', to: '2026-12-09', dimensions: ['property'], metrics: ['imps'] };
    const all = (await api.post('/v2/reporting/run', base)).body;
    const only = (await api.post('/v2/reporting/run', { ...base, filters: { property: ['toi'] } })).body;
    const not = (await api.post('/v2/reporting/run', { ...base, filters: { property: { not: ['toi'] } } })).body;
    expect(only.rows.map(r => r.keys[0]), 'is').toEqual(['Times of India']);
    expect(not.rows.some(r => r.keys[0] === 'Times of India'), 'is not leaves it out').toBeFalsy();
    expect(not.rows.length, 'and keeps the rest').toBe(all.rows.length - 1);
    expect(only.totals[0] + not.totals[0], 'is + is not = the whole').toBe(all.totals[0]);
    const p = new URLSearchParams({ from: base.from, to: base.to, dimensions: 'property', metrics: 'imps', fx_property: 'toi' });
    const csv = await (await fetch(`${url}/v2/reporting/export?${p}`)).text();
    expect(csv.includes('Times of India'), 'the export leaves it out too').toBeFalsy();
    expect(csv, 'and keeps the rest').toContain('Economic Times');
  },
});

test({
  id: 'RP-07', journey: J, surface: 'api',
  title: 'A saved report keeps its "is not", and a filter that is neither a list nor { not: list } is refused',
  given: 'The saved reports',
  when: 'A report is saved with { not: [values] }, then with a filter that is a bare word, then with { not: "toi" }',
  then: 'The first saves as written; the others are REPORT_INVALID naming filters',
  async run({ api, expect }) {
    const cfg = { dimensions: ['property'], metrics: ['imps'], range: { preset: '30' } };
    const ok = await api.post('/v2/reports', { name: 'All but TOI', config: { ...cfg, filters: { property: { not: ['toi'] } } } });
    expect(ok.status, `saved (${ok.body.error || ''})`).toBe(200);
    expect(ok.body.config.filters, 'kept as written').toEqual({ property: { not: ['toi'] } });
    const word = await api.post('/v2/reports', { name: 'Broken', config: { ...cfg, filters: { property: 'toi' } } });
    expect([word.body.error, word.body.field], 'a bare word').toEqual(['REPORT_INVALID', 'filters']);
    const bad = await api.post('/v2/reports', { name: 'Broken', config: { ...cfg, filters: { property: { not: 'toi' } } } });
    expect([bad.body.error, bad.body.field], 'not a list').toEqual(['REPORT_INVALID', 'filters']);
  },
});
