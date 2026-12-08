/* ═════ deals.spec.js — the deal list and the deal itself. ═════ */

import { test } from '../harness.js';

const J = 'Deals';

test({
  id: 'DL-01', journey: J, tags: ['smoke'],
  title: 'The list shows every deal with its dates and its state',
  given: 'The demo world',
  when: 'Deals is opened',
  then: 'Three deals are listed, and the columns carry the dates ad-ops sorts by',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'rows').toBe(3);
    const cols = await ev(() => [...document.querySelectorAll('#list-deals th')].map(t => t.textContent.trim()));
    expect(cols.join(' '), 'a date column').toContain('Dates');
  },
});

test({
  id: 'DL-02', journey: J,
  title: 'Typing narrows the list without losing the caret',
  given: 'The demo world',
  when: 'An agency name is typed into the search box',
  then: 'The list narrows to one and the box still has focus',
  async run({ page, ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(400);
    await page.type('#q-deals', 'groupm');
    await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'rows').toBe(1);
    expect(await ev(() => document.activeElement.id), 'focus stays in the box').toBe('q-deals');
  },
});

test({
  id: 'DL-03', journey: J,
  title: 'The date filter answers "what is running now"',
  given: 'The demo world',
  when: 'The running-now preset is chosen',
  then: 'Only the deals live today remain, the chip lights up, and Clear appears',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(400);
    await ev(() => setDatePreset('deals', 'now'));
    await wait(400);
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'rows').toBe(2);
    expect(await ev(() => document.querySelector('#d-deals').closest('.fchip').classList.contains('on')), 'chip lit').toBeTruthy();
    expect(await ev(() => !document.getElementById('clear-deals').hidden), 'clear offered').toBeTruthy();
  },
});

test({
  id: 'DL-04', journey: J, scenario: 'empty',
  title: 'With nothing sold, the list says so instead of showing an empty grid',
  given: 'Nothing sold yet',
  when: 'The console opens',
  then: 'An empty state is shown rather than a table with no rows',
  async run({ ev, expect }) {
    expect(await ev(() => !!document.querySelector('#main .empty')), 'empty state').toBeTruthy();
    expect(await ev(() => document.querySelectorAll('#list-deals tbody tr').length), 'no rows').toBe(0);
  },
});

test({
  id: 'DL-05', journey: J, tags: ['smoke'],
  title: 'New deal uses our own controls throughout',
  given: 'The demo world',
  when: 'The new-deal sheet is opened',
  then: 'There is not a single native select in it, and the value field is a number with a unit beside it',
  async run({ ev, expect, wait }) {
    await ev(() => newAgreement());
    await wait(500);
    expect(await ev(() => document.querySelectorAll('.sb select').length), 'native selects').toBe(0);
    expect(await ev(() => !!document.getElementById('u-agValue')), 'value carries a unit picker').toBeTruthy();
  },
});

test({
  id: 'DL-06', journey: J,
  title: 'A value is entered as a number and a unit, and read back in full',
  given: 'The new-deal sheet',
  when: '25 is typed with Lakh chosen',
  then: 'The exact figure is spelled out, and the deal stores 25,00,000 rather than the string',
  async run({ ev, expect, wait }) {
    await ev(() => newAgreement());
    await wait(500);
    await ev(() => {
      pickOption('agAdv', 'adv_1002', true); pickOption('agAgency', 'Dentsu', true);
      document.getElementById('agName').value = 'QA — value in words';
      const el = document.getElementById('agValue'); el.value = '25'; numEcho('agValue');
    });
    expect(await ev(() => document.getElementById('w-agValue').textContent), 'spelled out').toContain('25,00,000');
    await ev(() => saveAgreement());
    await wait(1000);
    const made = await ev(async () => (await fetch('/v2/agreements').then(r => r.json()))
      .agreements.find(a => /QA — value in words/.test(a.name)));
    expect(made?.value, 'stored').toBe(2500000);
    expect(made?.agency, 'agency stored').toBe('Dentsu');
  },
});

test({
  id: 'DL-07', journey: J,
  title: 'Dates come from the one range calendar, not a second date control',
  given: 'The new-deal sheet',
  when: 'The date picker is opened and a tentpole is chosen',
  then: 'The shared range calendar opens and sets both ends of the flight',
  async run({ ev, expect, wait }) {
    await ev(() => newAgreement());
    await wait(500);
    await ev(() => document.querySelector('#pkDeal .pickbtn').click());
    await wait(400);
    expect(await ev(() => !!document.querySelector('#pkDeal .calgrid')), 'the shared calendar').toBeTruthy();
    await ev(() => rangeJump('deal', 'diwali'));
    await wait(300);
    expect(await ev(() => AGD.range.starts), 'start set').toBe('2026-11-06');
    expect(await ev(() => AGD.range.ends), 'end set').toBeTruthy();
  },
});

test({
  id: 'DL-08', journey: J,
  title: 'The deal dossier states the commercial facts, not the schema',
  given: 'The demo world',
  when: 'A deal is peeked at',
  then: 'It says who it is bought through and how each campaign is sold, in ad-ops words',
  async run({ ev, expect, wait }) {
    await ev(() => peekDeal('ag_1006'));
    await wait(800);
    const facts = await ev(() => [...document.querySelectorAll('.pfact > span')].map(s => s.textContent));
    expect(facts.join(' | '), 'buying through').toContain('Buying through');
    const camp = await ev(() => [...document.querySelectorAll('.pcamp .cfact > span')].map(s => s.textContent));
    expect(camp.join(' | '), 'sold as').toContain('Sold as');
    // a deal glanced at from elsewhere opens in the side sheet (2 Dec 2026)
    expect(await ev(() => !document.getElementById('side').hidden), 'in the side sheet').toBe(true);
  },
});

test({
  id: 'DL-09', journey: J,
  title: 'A campaign is a page under its deal, with its acts in the sticky head',
  given: 'A booked campaign',
  when: 'It is opened from the deal\'s list',
  then: 'The page carries its name, its state, Edit · Pause (Remove campaign behind ⋯), what airs and how it is going — no drawer',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(700);
    expect(await ev(() => !!CAMPS[0]?.id), 'a campaign to open').toBe(true);
    await ev(() => openCampaign(CAMPS[0].id));
    await wait(900);
    expect(await ev(() => S.view), 'the view').toBe('campaign');
    expect(await ev(() => !!document.querySelector('.ehead h1')), 'name in the head').toBe(true);
    const acts = await ev(() => [...document.querySelectorAll('.ehead .btn')].map(b => b.textContent.trim()));
    expect(acts.join(' | '), 'the acts').toContain('Edit');
    expect(await ev(() => !!document.querySelector('.ehead #cpMore')), 'Remove campaign behind ⋯').toBe(true);
    expect(await ev(() => !!document.getElementById('delivBox')), 'delivery on the page').toBe(true);
    expect(await ev(() => !!document.querySelector('.drawer, #cdrawer')), 'no drawer').toBe(false);
    await ev(() => document.querySelector('.ehead .eh-back').click());
    await wait(600);
    expect(await ev(() => S.view), 'back to the deal').toBe('agreement');
  },
});

test({
  id: 'DL-10', journey: J, scenario: 'not-placed',
  title: 'A campaign nothing in the Player Console asks for reads “Not placed”, and says where it is missing',
  given: 'A live banner on MensXP, whose live players carry no Campaign Console line',
  when: 'Its page is opened',
  then: 'The status is Not placed, the record says so over HTTP, and the page names the gap',
  async run({ api, ev, expect, wait }) {
    const r = await api.get('/v2/campaigns/cmp_1005');
    expect(r.body.status, 'status').toBe('not placed');
    expect(r.body.surfaces.on.length, 'no wired surface').toBe(0);
    await ev(() => go('campaign', { id: 'cmp_1005' }));
    await wait(900);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'pill').toBe('Not placed');
    expect(await ev(() => document.body.innerText), 'the gap named').toContain('Nowhere — no overlay line on MensXP');
  },
});
