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
    expect(lband.deal, 'deal named').toBe('Freshfizz — live cricket');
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
  then: 'Campaigns is the lit room, Needs attention is the tab, the four flagged on purpose are listed (and anything pacing has put behind today), the one that cannot air first',
  async run({ ev, expect, wait }) {
    await wait(600);
    expect(await ev(() => document.querySelector('#nav a.on')?.dataset.view), 'room').toBe('campaigns');
    expect(await ev(() => document.querySelector('.rtab.on')?.id), 'tab').toBe('rtab-attention');
    // pace is arithmetic on today's date, so the main banner may or may not be behind on a given day
    const due = await ev(() => BOOK.rows.filter(BOOK_TABS[0].has).length);
    expect(due, 'at least the four').toBeAtLeast(4);
    expect(await ev(() => document.querySelectorAll('#list-book tbody tr').length), 'rows').toBe(due);
    const names = await ev(() => [...document.querySelectorAll('#list-book tbody tr td:first-child > .rowlink > b')].map(b => b.textContent).join(' | '));
    for (const n of ['Arena banner — Times Now weekend', 'Arena spot — Maharashtra Times', 'Arena banner — NBT Live', 'L-band through the cricket']) {
      expect(names, n).toContain(n);
    }
    expect(await ev(() => document.querySelector('#list-book tbody tr .attk')?.textContent.trim()), 'first').toBe('No creative');
    expect(await ev(() => $('rc-attention').textContent.trim()), 'tab count').toBe(String(due));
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
    const shown = await ev(() => [...document.querySelectorAll('#list-book tbody tr td:first-child > .rowlink > b')].map(b => b.textContent));
    const [liveArena, dueArena] = await ev(() => [BOOK.rows.filter(c => BOOK_TABS[1].has(c) && /arena/i.test(c.name)).length,
      BOOK.rows.filter(c => BOOK_TABS[0].has(c) && /arena/i.test(c.name)).length]);
    expect(shown.length, 'the live Arena campaigns').toBe(liveArena);
    expect(shown.every(n => /Arena/.test(n)), 'only Arena campaigns').toBeTruthy();
    expect(await ev(() => $('rc-attention').textContent.trim()), 'attention count follows the search').toBe(String(dueArena));
  },
});

test({
  id: 'CP-09', journey: J,
  title: '“Add creative” opens that campaign with the library — not the editor',
  given: 'The weekend banner, booked with nothing to play',
  when: 'Its Add creative is pressed in Needs attention',
  then: 'The campaign page opens with the library sheet over it, offering this advertiser’s banners',
  async run({ ev, expect, wait }) {
    await wait(500);
    await ev(() => document.querySelector('#list-book tbody tr .attact')?.click());
    await wait(1400);
    expect(await ev(() => S.view), 'the campaign page').toBe('campaign');
    expect(await ev(() => S.params.id), 'that campaign').toBe('cmp_1029');
    expect(await ev(() => !$('side').hidden && !!document.querySelector('#side #pickGrid .pcard')), 'the library is open').toBeTruthy();
    expect(await ev(() => !!document.querySelector('#pickGrid .pcard:not(.off)')), 'something it can take').toBeTruthy();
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

/* ═════ The campaign page (30 Nov 2026): what airs is managed where it is shown. ═════
   Adding, swapping and removing a creative is routine ad-ops work (festive refreshes, a new cut), so
   it happens on the campaign page in place — one sheet, one save, no editor. The server's rules are
   the editor's own (only this ad type, this advertiser, something that can still air), and the
   history names what moved. Remove campaign is behind ⋯, never one slip away from Pause. */

const JP = 'Campaign page';
const rowsOf = ev => ev(() => [...document.querySelectorAll('#campCreatives .cp-row .cp-name')].map(x => x.textContent.trim()));

test({
  id: 'CP-12', journey: JP, surface: 'api',
  title: 'Swapping a creative names both in the history, and a creative that runs to the end clears the flag',
  given: 'The cricket L-band, whose only creative ends three days in, and Freshfizz’s other L-band, open-ended',
  when: 'The campaign’s creative is swapped for the other one',
  then: 'It stays live, the history says which went out and which came in, and the room stops flagging it',
  async run({ api, expect }) {
    const r = await api.patch('/v2/campaigns/cmp_1005', { creatives: [{ creative_id: 'cr_1014' }] });
    expect(r.status, 'saved').toBe(200);
    expect(r.body.campaign.status, 'still live').toBe('live');
    expect(r.body.changes, 'history names both').toContain('Creative freshfizz_lband → Freshfizz L-band');
    const row = (await api.get('/v2/campaigns')).body.campaigns.find(c => c.id === 'cmp_1005');
    expect(row.attention, 'nothing left to flag').toBe(null);
  },
});

test({
  id: 'CP-13', journey: JP, surface: 'api',
  title: 'Removing the only creative of a live campaign takes it off air, and both the history and the room say so',
  given: 'A live banner with one creative',
  when: 'That creative is removed',
  then: 'The campaign reads no creative, the history names the creative removed, and the room flags it',
  async run({ api, expect }) {
    const r = await api.patch('/v2/campaigns/cmp_1007', { creatives: [] });
    expect(r.body.campaign.status, 'off air').toBe('no creative');
    expect(r.body.changes, 'named').toContain('Creative removed: arena_banner');
    const row = (await api.get('/v2/campaigns')).body.campaigns.find(c => c.id === 'cmp_1007');
    expect(row.attention?.kind, 'flagged').toBe('no_creative');
  },
});

test({
  id: 'CP-14', journey: JP, tags: ['smoke'],
  title: 'A campaign page lists what airs, each with Open · Limits · Swap · Remove, and keeps End campaign behind ⋯',
  given: 'A live banner with one creative, delivering',
  when: 'Its page is opened',
  then: 'The creative is listed by name with its four acts; the head carries Edit and Pause, and End campaign sits in the ⋯ menu',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007', 'book'));
    await wait(1000);
    expect(await rowsOf(ev), 'listed even when it is the only one').toEqual(['arena_banner']);
    const acts = await ev(() => [...document.querySelectorAll('#campCreatives .cp-row .cp-act button')].map(b => b.textContent.trim()));
    expect(acts, 'row acts').toEqual(['Open', 'Limits', 'Swap', 'Remove']);
    const head = await ev(() => [...document.querySelectorAll('.ehead .btn')].map(b => b.textContent.trim()));
    expect(head.includes('Edit') && head.includes('Pause'), 'Edit and Pause in the head').toBeTruthy();
    expect(head.includes('Remove'), 'no Remove beside Pause').toBeFalsy();
    await ev(() => togglePicker('cpMore'));
    await wait(200);
    expect(await ev(() => [...document.querySelectorAll('#cpMore .opt')].map(o => o.textContent.trim())), 'the ⋯ menu').toContain('End campaign');
  },
});

test({
  id: 'CP-15', journey: JP,
  title: '“Add creative” in the room opens the campaign with the library, and one pick puts it on air',
  given: 'The weekend banner, booked with nothing attached, flagged first in Needs attention',
  when: 'Its Add creative is pressed and Maruti’s spare banner is picked',
  then: 'The campaign page shows it attached and booked to start on its first day (not Live — nothing is on air yet), and back in the room the flag is gone',
  async run({ ev, expect, wait }) {
    await wait(500);
    await ev(() => document.querySelector('#list-book tbody tr .attact').click());
    await wait(1400);
    expect(await ev(() => S.view), 'the campaign page').toBe('campaign');
    expect(await ev(() => !!document.querySelector('#pickGrid')), 'the library is open').toBeTruthy();
    await ev(() => togglePick('cr_1018'));
    await ev(() => document.querySelector('#pickFoot .btn:not(.ghost)').click());
    await wait(1400);
    expect(await rowsOf(ev), 'attached').toEqual(['Arena banner (animated)']);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'status')
      .toBe(await ev(() => `Booked · starts ${fmtDate(CAMP.flight.starts)}`));
    await ev(() => document.querySelector('.ehead .eh-back').click());
    await wait(1000);
    const flagged = await ev(() => [...document.querySelectorAll('#list-book tbody tr td:first-child > .rowlink > b')].map(b => b.textContent));
    expect(flagged.some(n => /weekend/.test(n)), 'no longer needs attention').toBeFalsy();
  },
});

test({
  id: 'CP-16', journey: JP,
  title: 'Swap puts another creative in the same place without opening the editor',
  given: 'The cricket L-band, whose only creative ends before its flight',
  when: 'Swap is pressed on that creative and Freshfizz’s other L-band chosen',
  then: 'The page stays put, lists the new creative in its place, and the history names the swap',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1005'));
    await wait(1000);
    const ends = await ev(() => fmtDate(CAMP.creatives[0].file.ends_on));   // three days out, whatever today is
    expect(await ev(() => document.querySelector('#campCreatives .cp-row .cp-warn')?.textContent || ''), 'the early end is named on the row').toContain(`Ends ${ends}`);
    await ev(() => [...document.querySelectorAll('#campCreatives .cp-row .cp-act button')].find(b => b.textContent.trim() === 'Swap').click());
    await wait(500);
    expect(await ev(() => document.querySelector('#sideSheet h2')?.textContent || ''), 'sheet').toContain('Swap');
    await ev(() => togglePick('cr_1014'));
    await ev(() => document.querySelector('#pickFoot .btn:not(.ghost)').click());
    await wait(1400);
    expect(await ev(() => S.view), 'still the campaign page').toBe('campaign');
    expect(await rowsOf(ev), 'in its place').toEqual(['Freshfizz L-band']);
    expect(await ev(() => document.querySelector('.tl')?.textContent || ''), 'history').toContain('freshfizz_lband → Freshfizz L-band');
  },
});

test({
  id: 'CP-17', journey: JP,
  title: 'Removing the last ready creative asks first; the campaign then reads No creative, with Add creative where it was',
  given: 'A live banner with one creative',
  when: 'Remove is pressed on that creative, and confirmed',
  then: 'A danger dialog asks first; after it, the status is No creative and the empty card offers Add creative',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(1000);
    await ev(() => [...document.querySelectorAll('#campCreatives .cp-row .cp-act button')].find(b => b.textContent.trim() === 'Remove').click());
    await wait(300);
    expect(await ev(() => !$('askbox')?.hidden && !!document.querySelector('#askbox .btn.danger')), 'asked first').toBeTruthy();
    await ev(() => document.querySelector('#askbox .btn.danger').click());
    await wait(1400);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'status').toBe('No creative');
    expect(await rowsOf(ev), 'nothing listed').toEqual([]);
    expect(await ev(() => document.querySelector('#campAdd')?.textContent.trim()), 'the way back').toBe('Add creative');
  },
});

test({
  id: 'CP-18', journey: JP,
  title: 'Delivery reads in lakh with the exact figure on hover, marked where it should be by today',
  given: 'A live banner with counted delivery',
  when: 'Its page is opened',
  then: 'The delivered figure is lakh shorthand with the exact count in its title, the bar carries the due-by-today mark, and the trend’s dates read as days, not ISO strings',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(1400);
    const big = await ev(() => { const b = document.querySelector('#delivBox .big'); return { t: b?.textContent.trim(), title: b?.title }; });
    expect(/L$/.test(big.t || ''), `lakh shorthand (${big.t})`).toBeTruthy();
    expect(/^[\d,]+ delivered/.test(big.title || ''), `exact on hover (${big.title})`).toBeTruthy();
    expect(await ev(() => !!document.querySelector('#delivBox .pbar i')), 'due-by-today mark').toBeTruthy();
    expect(/\d{4}-\d{2}-\d{2}/.test(await ev(() => document.querySelector('#delivBox').textContent)), 'no ISO dates').toBeFalsy();
  },
});

test({
  id: 'CP-19', journey: JP, surface: 'api', tags: ['smoke'],
  title: 'An edit cannot put another advertiser’s creative on a campaign',
  given: 'Arena’s NBT banner, and Freshfizz’s banner in the library',
  when: 'The campaign is edited to carry Freshfizz’s banner',
  then: 'It is refused CREATIVE_WRONG_ADVERTISER naming both advertisers; the campaign keeps its own creative and serve still answers with it',
  async run({ api, expect }) {
    const r = await api.patch('/v2/campaigns/cmp_1027', { creatives: [{ creative_id: 'cr_1017' }] });
    expect(r.status, 'refused').toBe(422);
    expect(r.body.error, 'error').toBe('CREATIVE_WRONG_ADVERTISER');
    expect(r.body.hint, `names Freshfizz (${r.body.hint})`).toContain('Freshfizz');
    expect(r.body.hint, 'and Maruti').toContain('Maruti');
    const c = (await api.get('/v2/campaigns/cmp_1027')).body;
    expect(c.creatives.map(a => a.creative_id).join(), 'unchanged').toBe('cr_1011');
  },
});

test({
  id: 'CP-20', journey: JP, tags: ['smoke'],
  title: 'A campaign that has delivered is ended from ⋯, never removed; one that never delivered is removed',
  given: 'The live Arena banner (delivering), the Times Now banner that ended last week, and the Christmas-week draft',
  when: 'Each page’s ⋯ is opened, then the live banner is ended through our dialog',
  then: 'Live offers End campaign and no Remove; the ended one offers neither; the draft offers Remove. Once ended, the pill reads Ended, Edit and Pause are gone and the history says so',
  async run({ ev, expect, wait, nativeDialog }) {
    const menu = async id => {
      await ev(x => openCampaign(x), id);
      await wait(1000);
      await ev(() => togglePicker('cpMore'));
      await wait(200);
      return ev(() => [...document.querySelectorAll('#cpMore .opt')].map(o => o.textContent.trim()));
    };
    const live = await menu('cmp_1007');
    expect(live.includes('End campaign'), 'live: End campaign').toBeTruthy();
    expect(live.includes('Remove campaign'), 'live: no Remove').toBeFalsy();
    const ended = await menu('cmp_1030');
    expect(ended.some(t => /End campaign|Remove campaign/.test(t)), `ended: neither (${ended.join(', ')})`).toBeFalsy();
    expect((await menu('cmp_1031')).includes('Remove campaign'), 'draft: Remove').toBeTruthy();
    await menu('cmp_1007');
    await ev(() => [...document.querySelectorAll('#cpMore .opt')].find(o => /End campaign/.test(o.textContent)).click());
    await wait(300);
    expect(await ev(() => !document.getElementById('askbox')?.hidden), 'our dialog').toBeTruthy();
    expect(nativeDialog(), 'never the browser one').toBeFalsy();
    await ev(() => askDone(true));
    await wait(1200);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'pill').toBe('Ended');
    const head = await ev(() => [...document.querySelectorAll('.ehead .btn')].map(b => b.textContent.trim()));
    expect(head.includes('Edit') || head.includes('Pause'), `no Edit or Pause (${head.join(', ')})`).toBeFalsy();
    expect(await ev(() => document.querySelector('.rec-hist .tl')?.innerText || ''), 'the history').toContain('Ended early');
  },
});
