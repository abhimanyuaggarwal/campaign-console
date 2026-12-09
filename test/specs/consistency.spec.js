/* ═════ consistency.spec.js — one structure for every record. ═════

   8 Dec 2026, user review: History sat in the campaign page's right rail, at the foot of the deal
   page, and in a third grammar in the creative's sheet. One card, one row grammar, in one place.
   9 Dec 2026, user call: that place is the RIGHT RAIL — the last card under the record's facts, as the
   Player Console's record pages carry theirs — on the deal page and the campaign page alike; the
   creative's sheet still ends on the same rows.                                                     */

import { test } from '../harness.js';

const J = 'One structure for every record';

// where History sits on the page painted now: the last card of the right rail, beside the main column
const historyPlace = () => {
  const rail = document.querySelector('.cside');
  const h = document.querySelector('.rec-hist');
  const main = document.querySelector('.cp-main');
  return { inRail: !!rail && rail.contains(h), lastInRail: !!rail && rail.lastElementChild === h,
    beside: !!main && Math.round(h.getBoundingClientRect().left) > Math.round(main.getBoundingClientRect().right),
    rows: h.querySelectorAll('.tl li').length, railCards: [...document.querySelectorAll('.cside > .card .eyebrow')].map(e => e.textContent) };
};

test({
  id: 'CON-01', journey: J, tags: ['smoke'],
  title: 'History is the last card of the right rail on every record — under the deal’s terms, under the campaign’s delivery and terms — and the same rows end the creative’s sheet',
  given: 'The Arena deal, the Arena banner on it, and the Freshfizz L-band creative',
  when: 'Each is opened',
  then: 'On both pages History is the rail’s last card, beside the main column, never a band under the page; the sheet ends on History in the same timeline rows',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(1200);
    expect(await ev(historyPlace), 'the deal').toEqual({ inRail: true, lastInRail: true, beside: true, rows: 1, railCards: ['Terms', 'History'] });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const camp = await ev(historyPlace);
    expect(camp.inRail && camp.lastInRail && camp.beside, `the campaign: ${JSON.stringify(camp)}`).toBeTruthy();
    expect(camp.rows, 'its rows').toBeAtLeast(1);
    // the facts stay beside the delivery, so the two columns carry one another; history closes the rail
    expect(camp.railCards, 'the rail').toEqual(['Delivery', 'Terms', 'History']);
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
