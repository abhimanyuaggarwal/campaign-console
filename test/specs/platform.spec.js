/* ═════ platform.spec.js — the rules that hold on every screen. ═════

   These are the ones easiest to break by accident: a native dialog slipping back in, a second date
   control, a raw fetch bypassing the API layer. They are cheap to check and they catch drift.      */

import { test } from '../harness.js';

const J = 'Across the console';

test({
  id: 'PL-01', journey: J, tags: ['smoke'],
  title: 'Every screen paints without a console error',
  given: 'The demo world',
  when: 'Deals, a deal, creatives and reports are each opened',
  then: 'Nothing is logged as an error and nothing throws',
  async run({ ev, expect, wait, errors }) {
    for (const step of [() => go('agreements'), () => go('agreement', { id: 'ag_1006' }),
      () => go('creatives'), () => go('reporting')]) {
      await ev(step);
      await wait(900);
    }
    expect(errors().join(' | '), 'console clean').toBe('');
  },
});

test({
  id: 'PL-02', journey: J, tags: ['smoke'],
  title: 'The console never uses a browser dialog',
  given: 'The demo world',
  when: 'A destructive action is started from a listing',
  then: 'Our own dialog appears and the browser is never asked to confirm',
  async run({ ev, expect, wait, nativeDialog }) {
    await ev(() => go('creatives'));
    await wait(700);
    // started, not awaited — deleteCreative waits on our dialog, which is the thing being checked
    await ev(() => { deleteCreative('cr_1012'); });
    await wait(600);
    expect(nativeDialog(), 'no native confirm').toBeFalsy();
    expect(await ev(() => !document.getElementById('askbox')?.hidden), 'ours instead').toBeTruthy();
    await ev(() => askDone(false));
    await wait(300);
  },
});

test({
  id: 'PL-03', journey: J, tags: ['smoke'],
  title: 'Every date range in the product goes through the one calendar',
  given: 'The demo world',
  when: 'A date range is opened in the deal sheet and again in a listing filter',
  then: 'Both are the same control, and no native date input exists anywhere',
  async run({ ev, expect, wait }) {
    expect(await ev(() => document.querySelectorAll('input[type=date]').length), 'no native date inputs').toBe(0);
    await ev(() => newAgreement());
    await wait(500);
    await ev(() => document.querySelector('#pkDeal .pickbtn').click());
    await wait(400);
    expect(await ev(() => !!document.querySelector('#pkDeal .calgrid')), 'the shared calendar in the sheet').toBeTruthy();
    await ev(() => { closeSheet(); go('agreements'); });
    await wait(600);
    await ev(() => document.querySelector('#d-deals').click());
    await wait(400);
    expect(await ev(() => !!document.querySelector('.calgrid')), 'the same one in the filter').toBeTruthy();
    expect(await ev(() => typeof rangeCalHtml === 'function'), 'one function builds them both').toBeTruthy();
  },
});

test({
  id: 'PL-04', journey: J, tags: ['smoke'],
  title: 'Screens speak to the backend only through the API layer',
  given: 'The demo world',
  when: 'The transport is stood in front of and the console is driven',
  then: 'Every request passes through it — no screen reaches for a URL of its own',
  async run({ ev, expect, wait }) {
    await ev(() => {
      window.__seen = [];
      const real = API.transport;
      API.transport = (method, path, body, headers) => { window.__seen.push(method + ' ' + path); return real(method, path, body, headers); };
    });
    await ev(() => go('creatives')); await wait(800);
    await ev(() => peekCreative('cr_1011')); await wait(900);
    await ev(() => { closeSheet(); go('reporting'); }); await wait(1000);
    const seen = await ev(() => window.__seen);
    expect(seen.length, 'requests observed at the seam').toBeAtLeast(2);
    expect(seen.join(' | '), 'including the creative fetch').toContain('GET /v2/creatives/cr_1011');
  },
});

test({
  id: 'PL-05', journey: J,
  title: 'Big numbers are said the way a seller says them, with the exact figure on hover',
  given: 'The demo world',
  when: 'A deal value is read from the list',
  then: 'It is shown in lakh or crore shorthand and carries the exact number in its title',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(900);
    const found = await ev(() => {
      const el = [...document.querySelectorAll('#main [title]')].find(x => /^[\d.,]+\s*(L|Cr|k)\b/i.test(x.textContent.trim()));
      return el ? { text: el.textContent.trim(), title: el.getAttribute('title') } : null;
    });
    expect(found, 'a shortened figure is shown').toBeTruthy();
    expect(/[\d,]{5,}/.test(found.title), 'the exact number is on hover').toBeTruthy();
  },
});

test({
  id: 'PL-06', journey: J,
  title: 'A scenario swap changes the console without a restart',
  given: 'The demo world on screen',
  when: 'The world is reset to the empty scenario and the page reloaded',
  then: 'The console reflects the new world immediately',
  async run({ api, page, ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'demo rows').toBe(3);
    await api.post('/v2/mock/reset', { scenario: 'empty' });
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(1000);
    await ev(() => go('agreements')); await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'empty rows').toBe(0);
  },
});
