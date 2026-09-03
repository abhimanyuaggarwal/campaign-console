/* ═════ reports.spec.js — the report engine as a seller meets it. ═════ */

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
