/* ═════ consistency.spec.js — one structure for every record. ═════

   8 Dec 2026, user review: History sat in the campaign page's right rail, at the foot of the deal
   page, and in a third grammar in the creative's sheet. A record ends on its history — one card, full
   width, the same rows — wherever it is opened.                                                     */

import { test } from '../harness.js';

const J = 'One structure for every record';

// where History sits on the page painted now: last on the page, as wide as the page's content
const historyPlace = () => {
  const main = document.querySelector('#main');
  const h = main.querySelector('.rec-hist');
  const inner = main.getBoundingClientRect().width - parseFloat(getComputedStyle(main).paddingLeft) - parseFloat(getComputedStyle(main).paddingRight);
  return { last: main.lastElementChild === h, wide: Math.round(h.getBoundingClientRect().width) === Math.round(inner),
    rows: h.querySelectorAll('.tl li').length, inRail: !!document.querySelector('.cside .rec-hist, .cside .tl') };
};

test({
  id: 'CON-01', journey: J, tags: ['smoke'],
  title: 'History is the last thing on every record — a full-width card on the deal and the campaign, the same rows at the foot of the creative’s sheet',
  given: 'The Arena deal, the Arena banner on it, and the Freshfizz L-band creative',
  when: 'Each is opened',
  then: 'On both pages History is the last card and spans the page, never in the right rail; the sheet ends on History in the same timeline rows',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(1200);
    expect(await ev(historyPlace), 'the deal').toEqual({ last: true, wide: true, rows: 1, inRail: false });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const camp = await ev(historyPlace);
    expect(camp.last && camp.wide && !camp.inRail, `the campaign: ${JSON.stringify(camp)}`).toBeTruthy();
    expect(camp.rows, 'its rows').toBeAtLeast(1);
    // the facts stay beside the delivery, so the two columns carry one another
    expect(await ev(() => [...document.querySelectorAll('.cside > .card .eyebrow')].map(e => e.textContent)), 'the rail')
      .toEqual(['Delivery', 'Terms']);
    await ev(() => { go('creatives'); });
    await wait(800);
    await ev(() => peekCreative('cr_1013'));
    await wait(1200);
    const sheet = await ev(() => {
      const secs = [...document.querySelectorAll('#cmScroll > .cmsec, #cmScroll > .cmmore')];
      const last = secs.at(-1);
      return { last: last?.querySelector('h4')?.textContent, rows: last?.querySelectorAll('.tl li').length };
    });
    await ev(() => closeSheet());
    expect(sheet.last, 'the sheet ends on').toBe('History');
    expect(sheet.rows, 'in the same rows').toBeAtLeast(1);
  },
});
