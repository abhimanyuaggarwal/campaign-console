/* ═════ campaigns.spec.js — the Campaigns room: every campaign on every deal, and what needs ad-ops. ═════

   The demo world carries one campaign for each thing the room flags (30 Nov 2026): a banner whose goal
   its only feed can never carry (always behind), a spot on a property whose players have no pre-roll
   line (not placed), a banner booked to start in two days with nothing attached (no creative), the
   cricket L-band whose only creative's offer ends three days in (runs out), a banner that ended on a
   goal larger than its feed's whole capacity (ended short), and a draft. Each attention line is a
   count or arithmetic on counts — the cases check the arithmetic, not a rounder story. */

import { test } from '../harness.js';

const J = 'Campaigns room';
const byName = (list, re) => list.find(c => re.test(c.name));
const book = async api => (await api.get('/v2/campaigns')).body.campaigns;

test({
  id: 'CP-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Every campaign on every deal is in one list, each saying where it stands',
  given: 'The demo world — three deals, eight campaigns',
  when: 'The book is read',
  then: 'All eight come back with their deal and advertiser named, and each sits in exactly one phase',
  async run({ api, expect }) {
    const list = await book(api);
    expect(list.length, 'campaigns').toBe(8);
    const lband = list.find(c => c.id === 'cmp_1005');
    expect(lband.deal, 'deal named').toBe('Freshfizz — cricket evenings');
    expect(lband.advertiser, 'advertiser named').toBe('Freshfizz');
    const phases = list.map(c => c.phase);
    for (const p of phases) expect(['live', 'upcoming', 'paused', 'draft', 'ended'].includes(p), `known phase ${p}`).toBeTruthy();
    expect(phases.includes('draft') && phases.includes('upcoming') && phases.includes('ended'), 'draft, upcoming and ended all present').toBeTruthy();
  },
});

test({
  id: 'CP-02', journey: J, surface: 'api',
  title: '“Behind” is arithmetic on counted delivery, the same arithmetic as the campaign page',
  given: 'A banner whose goal is far past what its only feed carries',
  when: 'The book is read and the campaign’s own delivery is read',
  then: 'It is flagged behind, with the delivered and due-by-today figures the campaign page counts',
  async run({ api, expect }) {
    const c = byName(await book(api), /NBT Live/);
    expect(c.attention?.kind, 'flagged').toBe('behind');
    const d = (await api.get(`/v2/campaigns/${c.id}/delivery`)).body;
    expect(c.delivered, 'delivered is the counted figure').toBe(d.delivered);
    expect(c.expected, 'due by today is the pace arithmetic').toBe(d.pace.expected);
    expect(c.delivered / c.expected <= 0.95, 'at or under 95% of what is due').toBeTruthy();
    expect(c.attention.delivered_pct, 'percent delivered').toBe(Math.round((c.delivered / c.goal) * 100));
  },
});

test({
  id: 'CP-03', journey: J, surface: 'api',
  title: '“Not placed” names the property whose players lack the line',
  given: 'A spot booked on Maharashtra Times, whose players carry no pre-roll line',
  when: 'The book is read',
  then: 'It is flagged not placed, naming Maharashtra Times and the pre-roll slot',
  async run({ api, expect }) {
    const c = byName(await book(api), /Maharashtra Times/);
    expect(c.status, 'status').toBe('not placed');
    expect(c.attention?.kind, 'flagged').toBe('not_placed');
    expect(c.attention.properties, 'property named').toContain('Maharashtra Times');
    expect(c.attention.slot, 'slot').toBe('preroll');
  },
});

test({
  id: 'CP-04', journey: J, surface: 'api',
  title: 'A booked campaign with nothing to play is flagged before its first day',
  given: 'A banner booked to start in two days with no creative attached',
  when: 'The book is read',
  then: 'It is upcoming, flagged no creative, and the flag carries the day it starts',
  async run({ api, expect }) {
    const c = byName(await book(api), /weekend/);
    expect(c.phase, 'phase').toBe('upcoming');
    expect(c.attention?.kind, 'flagged').toBe('no_creative');
    expect(c.attention.starts, 'its first day').toBe(c.flight.starts);
    expect(c.starts_in, 'starts in').toBe(2);
  },
});

test({
  id: 'CP-05', journey: J, surface: 'api',
  title: 'A creative that ends before its flight does is flagged, and moving its date clears the flag',
  given: 'The cricket L-band, whose only creative’s offer ends three days in',
  when: 'The book is read, then the creative’s last day is moved past the flight',
  then: 'First it is flagged with both dates; after the move it says nothing',
  async run({ api, expect }) {
    let c = (await book(api)).find(x => x.id === 'cmp_1005');
    expect(c.attention?.kind, 'flagged').toBe('runs_out');
    expect(c.attention.flight_ends, 'flight end').toBe(c.flight.ends);
    const cr = (await api.get('/v2/creatives/cr_1013')).body;
    expect(c.attention.creative_ends, 'creative end').toBe(cr.ends_on);
    await api.patch('/v2/creatives/cr_1013', { ends_on: c.flight.ends });
    c = (await book(api)).find(x => x.id === 'cmp_1005');
    expect(c.attention, 'quiet once it runs to the end').toBe(null);
  },
});

test({
  id: 'CP-06', journey: J, surface: 'api',
  title: 'An ended campaign counts what is owed; a draft says nothing',
  given: 'A banner that ended on a goal larger than its feed’s whole capacity, and a draft',
  when: 'The book is read',
  then: 'The ended one owes exactly goal minus delivered; the draft carries no flag',
  async run({ api, expect }) {
    const list = await book(api);
    const ended = byName(list, /Times Now evenings/);
    expect(ended.phase, 'phase').toBe('ended');
    expect(ended.attention?.kind, 'outcome').toBe('ended_short');
    expect(ended.attention.owed, 'owed').toBe(ended.goal - ended.delivered);
    const draft = list.find(c => c.phase === 'draft');
    expect(draft.attention, 'a draft holds nothing, so nothing is wrong with it yet').toBe(null);
  },
});

test({
  id: 'CP-07', journey: J, tags: ['smoke'],
  title: 'The console opens on Campaigns, on what needs attention, worst first',
  given: 'The demo world',
  when: 'The console opens',
  then: 'Campaigns is the lit room, Needs attention is the tab, its four campaigns are listed with the one that cannot air first',
  async run({ ev, expect, wait }) {
    await wait(600);
    expect(await ev(() => document.querySelector('#nav a.on')?.dataset.view), 'room').toBe('campaigns');
    expect(await ev(() => document.querySelector('.rtab.on')?.id), 'tab').toBe('rtab-attention');
    expect(await ev(() => document.querySelectorAll('#list-book tbody tr').length), 'rows').toBe(4);
    expect(await ev(() => document.querySelector('#list-book tbody tr .attk')?.textContent.trim()), 'first').toBe('No creative');
    expect(await ev(() => $('rc-attention').textContent.trim()), 'tab count').toBe('4');
  },
});

test({
  id: 'CP-08', journey: J,
  title: 'Tabs sort the book, and typing narrows every tab’s count without losing the caret',
  given: 'The demo world, on the Campaigns room',
  when: 'Live is chosen, then “arena” is typed',
  then: 'Live lists what is in flight; the counts follow the search and the box keeps focus',
  async run({ page, ev, expect, wait }) {
    await ev(() => bookTab('live'));
    await wait(300);
    expect(await ev(() => document.querySelector('.rtab.on')?.id), 'tab').toBe('rtab-live');
    const live = await ev(() => document.querySelectorAll('#list-book tbody tr').length);
    expect(live >= 4, 'in flight').toBeTruthy();
    await page.type('#q-book', 'arena');
    await wait(400);
    expect(await ev(() => document.activeElement.id), 'focus stays').toBe('q-book');
    const shown = await ev(() => [...document.querySelectorAll('#list-book tbody tr td:first-child > b')].map(b => b.textContent));
    expect(shown.length, 'some rows').toBe(4);
    expect(shown.every(n => /Arena/.test(n)), 'only Arena campaigns').toBeTruthy();
    expect(await ev(() => $('rc-attention').textContent.trim()), 'attention count follows the search').toBe('3');
  },
});

test({
  id: 'CP-09', journey: J,
  title: '“Add creative” lands on that campaign’s creative step',
  given: 'The weekend banner, booked with nothing to play',
  when: 'Its Add creative is pressed in Needs attention',
  then: 'The campaign opens for editing at How it runs, where the creative is chosen',
  async run({ ev, expect, wait }) {
    await wait(500);
    await ev(() => document.querySelector('#list-book tbody tr .attact')?.click());
    await wait(1500);
    expect(await ev(() => S.view), 'builder').toBe('build');
    expect(await ev(() => B.step), 'creative step').toBe(3);
    expect(await ev(() => !!B.editing), 'editing that campaign').toBeTruthy();
  },
});

test({
  id: 'CP-10', journey: J,
  title: 'A row opens its campaign, and the way back is the room it came from',
  given: 'The demo world, on the Campaigns room',
  when: 'A campaign is opened from Live and its back arrow pressed',
  then: 'The campaign page shows it; back returns to Campaigns on the same tab',
  async run({ ev, expect, wait }) {
    await ev(() => bookTab('live'));
    await wait(300);
    await ev(() => document.querySelector('#list-book tbody tr.click')?.click());
    await wait(1200);
    expect(await ev(() => S.view), 'campaign page').toBe('campaign');
    await ev(() => document.querySelector('.ehead .eh-back').click());
    await wait(900);
    expect(await ev(() => S.view), 'back in the room').toBe('campaigns');
    expect(await ev(() => document.querySelector('.rtab.on')?.id), 'same tab').toBe('rtab-live');
  },
});

test({
  id: 'CP-11', journey: J,
  title: 'New campaign asks which deal first',
  given: 'The demo world, on the Campaigns room',
  when: 'New campaign is opened and the Tata Punch deal chosen',
  then: 'The builder opens on that deal',
  async run({ ev, expect, wait }) {
    await ev(() => togglePicker('newcamp'));
    await wait(200);
    const deals = await ev(() => [...document.querySelectorAll('#newcamp .opt .nm')].map(x => x.textContent));
    expect(deals.length, 'every open deal').toBe(3);
    await ev(() => [...document.querySelectorAll('#newcamp .opt')].find(b => /Tata Punch/.test(b.textContent)).click());
    await wait(1200);
    expect(await ev(() => S.view), 'builder').toBe('build');
    expect(await ev(() => B.agreement?.id), 'on that deal').toBe('ag_1008');
  },
});
