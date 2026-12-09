/* ═════ builder.spec.js — booking a campaign on the one-page editor, including the moments it must refuse. ═════ */

import { test } from '../harness.js';

const J = 'Booking a campaign';

/* the default targeting on ag_1008 lands on the zone Freshfizz holds, which is the point */
const openBuilder = async (ev, wait, dealId = 'ag_1008') => {
  await ev(async id => { await buildCampaign(id); }, dealId);
  await wait(700);
};
// Live Streams on Speaking Tree — a zone nobody holds
const clearZone = async (ev, wait) => {
  await ev(() => { B.t.streams = ['loop']; B.t.properties = ['st']; B.propMode = 'pick'; afterTargeting(); });
  await wait(2400);
};
const setGoal = (ev, n, unit) => ev(([n, unit]) => { const el = document.getElementById('bGoal'); el.value = n; pickOption('u-bGoal', unit, true); numEcho('bGoal'); }, [n, unit]);
const bookOff = ev => ev(() => !!document.querySelector('.ehead #bookBtn')?.disabled);

test({
  id: 'BK-01', journey: J, tags: ['smoke'],
  title: 'A goal is a number and a unit, never a typed shorthand',
  given: 'A new campaign on a draft deal',
  when: 'The goal is set to 50 Lakh',
  then: 'The stored goal is 50,00,000 and the units offered are Actual, Thousand, Lakh and Crore — the words every other screen reads back in',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    expect(await ev(() => !!document.querySelector('#u-bGoal')), 'unit picker').toBeTruthy();
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '50'; pickOption('u-bGoal', '100000', true); numEcho('bGoal'); });
    await wait(300);
    expect(await ev(() => B.goal), 'goal').toBe(5000000);
    expect(await ev(() => [...document.querySelectorAll('#u-bGoal .opt .nm')].map(o => o.textContent)), 'units').toEqual(['Actual', 'Thousand', 'Lakh', 'Crore']);
  },
});

test({
  id: 'BK-02', journey: J, tags: ['smoke'],
  title: 'One page: every section open, the act in the head, targeting is properties then viewing',
  given: 'A new campaign on a deal',
  when: 'An ad type is chosen',
  then: 'Campaign · Targeting · Creatives & schedule are all on the page, there is no step rail, Book sits in the head, and Targeting has exactly Properties and Streams',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    expect(await ev(() => [...document.querySelectorAll('.bsec h2')].map(h => h.textContent)), 'before: one question').toEqual(['Ad type']);
    await ev(() => setFormat('band'));
    await wait(2400);
    expect(await ev(() => [...document.querySelectorAll('.bsec h2')].map(h => h.textContent)), 'sections')
      .toEqual(['Campaign', 'Targeting', 'Creatives & schedule']);
    expect(await ev(() => !!document.querySelector('.steprail, .actbar')), 'no wizard').toBeFalsy();
    expect(await ev(() => document.querySelector('.ehead #bookBtn')?.textContent), 'the act').toBe('Book campaign');
    expect(await ev(() => [...document.querySelectorAll('#secWhere .rule > label')].map(x => x.textContent)), 'targeting').toEqual(['Properties', 'Streams']);
  },
});

test({
  id: 'BK-03', journey: J, tags: ['smoke'],
  title: 'The availability answer sits in view, not below the fold',
  given: 'A campaign targeting a zone somebody else holds',
  when: 'The check comes back blocked',
  then: 'The verdict card is on screen without scrolling',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(2400);
    expect(await ev(() => B.avail?.verdict), 'verdict').toBe('blocked');
    const seen = await ev(() => { const r = document.querySelector('#railAvail .availcard').getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
    expect(seen, 'card in view').toBeTruthy();
  },
});

test({
  id: 'BK-04', journey: J,
  title: 'A kind of viewing the platform would refuse greys out where it sits, with the reason',
  given: 'A campaign narrowed to Cricbuzz, where Freshfizz holds Special Live',
  when: 'The viewing cards are read',
  then: 'Special Live is disabled in place wearing who holds it — never offered and then refused',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(2400);
    await ev(() => { toggleStream('special'); toggleProp('cb'); });
    await wait(1600);
    const card = await ev(() => {
      const c = [...document.querySelectorAll('.vacc')].find(x => /Special/.test(x.textContent));
      const b = c?.querySelector('.vh');
      return b ? { shut: c.classList.contains('dis'), disabled: b.disabled, why: b.title || '' } : null;
    });
    expect(card?.shut, 'greyed').toBeTruthy();
    expect(card?.disabled, 'not clickable').toBeTruthy();
    expect(card?.why, 'wears the holder').toContain('Freshfizz');
  },
});

test({
  id: 'BK-05', journey: J, tags: ['smoke'],
  title: 'No availability answer, or a zone already promised, means no Book — and the reason sits beside it',
  given: 'A campaign whose zone is already promised',
  when: 'Book is examined',
  then: 'It is disabled and the reason is named next to it rather than left to be guessed',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await setGoal(ev, '50', '100000');
    await wait(2400);
    expect(await bookOff(ev), 'book blocked').toBeTruthy();
    expect(await ev(() => $('gateCtx').textContent), 'said beside it').toBe('Already promised');
  },
});

test({
  id: 'BK-06', journey: J, tags: ['smoke'],
  title: 'A clear zone books end to end from the head',
  given: 'A campaign narrowed to a zone nobody holds',
  when: 'Book campaign is pressed',
  then: 'The campaign page opens on the new campaign, and the deal carries one campaign',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await setGoal(ev, '50', '100000');
    await clearZone(ev, wait);
    expect(await ev(() => B.avail?.verdict), 'verdict').toBe('clear');
    expect(await bookOff(ev), 'book enabled').toBeFalsy();
    await ev(() => document.querySelector('#bookBtn').click());
    await wait(1500);
    expect(await ev(() => S.view), 'the campaign page').toBe('campaign');
    const n = await ev(async () => (await fetch('/v2/agreements').then(r => r.json())).agreements.find(a => /Tata Punch/.test(a.name)).campaigns);
    expect(n, 'campaigns on the deal').toBe(1);
  },
});

test({
  id: 'BK-07', journey: J, scenario: 'contended',
  title: 'Sharing a zone is allowed, and the split is stated rather than configured',
  given: 'Two campaigns already share FAST on TOI and ET',
  when: 'A third campaign asks for the same zone',
  then: 'The answer is clear, the incumbents are named, and there is no share control to set',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait, 'ag_1004');
    await ev(() => setFormat('band'));
    await setGoal(ev, '100', '1000');
    await ev(() => { B.t.streams = ['fast']; B.t.properties = ['toi', 'et']; B.propMode = 'pick'; afterTargeting(); });
    await wait(2600);
    expect(await ev(() => B.avail?.verdict), 'verdict').toBe('clear');
    expect(await ev(() => B.avail?.sharing?.others?.length), 'incumbents named').toBe(2);
    expect(await ev(() => document.body.innerHTML.match(/set the split|share %|percentage split/i)), 'no share knob offered').toBeFalsy();
  },
});

test({
  id: 'BK-08', journey: J, scenario: 'overbooked',
  title: 'A shortfall says what does not fit and offers levers, without blocking',
  given: 'A zone promised more than it can deliver',
  when: 'Another campaign asks for a large goal on it',
  then: 'The fit card says it does not all fit, offers no lever that would not help (nothing is free), and Book stays available',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait, 'ag_1004');
    await ev(() => setFormat('band'));
    await setGoal(ev, '50', '100000');
    await ev(() => { B.t.streams = ['fast']; B.t.properties = ['toi', 'et']; B.propMode = 'pick'; afterTargeting(); });
    await wait(2600);
    expect(await ev(() => B.avail?.capacity?.fit), 'fit').toBe('short');
    expect(await ev(() => document.querySelector('#railAvail').innerText), 'said in words').toContain('Doesn’t all fit');
    expect(await bookOff(ev), 'still bookable').toBeFalsy();
    expect(await ev(() => B.avail.capacity.free), 'nothing free').toBeAtMost(999);
    expect(await ev(() => /Trim/.test(document.querySelector('#railAvail').innerText)), 'no empty lever').toBeFalsy();
  },
});

test({
  id: 'BK-14', journey: J,
  title: 'Trim the goal puts what fits into the Goal field, and the card says Fits',
  given: 'The live Arena banner (cmp_1007), whose 20L doesn’t all fit',
  when: 'It is edited and Trim the goal is pressed',
  then: 'The Goal field reads the number the lever named — what is free, down to the ten thousand — the rail lists the goal change, and it fits',
  async run({ ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(2200);
    expect(await ev(() => B.avail?.capacity?.fit), 'short').toBe('short');
    const free = await ev(() => B.avail.capacity.free);
    await ev(() => [...document.querySelectorAll('#railAvail .way')].find(b => /Trim/.test(b.textContent)).click());
    await wait(1800);
    expect(await ev(() => bigNumValue('bGoal')), 'the field reads what was trimmed to').toBe(Math.floor(free / 10000) * 10000);
    expect(await ev(() => Number(B.goal)), 'and the campaign holds the same').toBe(Math.floor(free / 10000) * 10000);
    expect(await ev(() => document.querySelector('#railDiff').innerText), 'listed').toContain('Goal');
    expect(await ev(() => B.avail?.capacity?.fit), 'fits now').toBeTruthy();
    expect(await ev(() => B.avail.capacity.fit === 'short'), 'not short').toBeFalsy();
  },
});

test({
  id: 'BK-17', journey: J, tags: ['smoke'],
  title: 'The library shows only this advertiser’s creatives and counts the rest — nothing moves from here',
  given: 'A new L-band on Tata’s deal; the library holds Freshfizz’s and Maruti’s L-bands too',
  when: 'Choose an L-band is opened',
  then: 'Only Tata’s L-bands are in the grid, one line counts the others, and nothing offers to move one',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait, 'ag_1008');
    await ev(() => setFormat('lband'));
    await wait(400);
    await ev(() => chooseCreative());
    await wait(700);
    const names = await ev(() => [...document.querySelectorAll('#pickGrid .pcard .pn')].map(x => x.textContent.trim()).sort());
    expect(names.join(' | '), 'Tata’s only').toBe('Punch teaser L-band | Tata Punch L-band (motion)');
    expect(await ev(() => document.getElementById('pickNote').textContent), 'the rest counted').toBe('3 L-bands belong to other advertisers');
    expect(await ev(() => /Move/.test(document.getElementById('pickGrid').innerText)), 'no Move').toBeFalsy();
  },
});

test({
  id: 'BK-09', journey: J,
  title: 'Leaving a half-built campaign asks in our own dialog',
  given: 'A campaign part-way through',
  when: 'Ad-ops navigates away',
  then: 'Our own confirmation appears — never the browser one',
  async run({ ev, expect, wait, nativeDialog }) {
    await openBuilder(ev, wait, 'ag_1006');
    await ev(() => setFormat('band'));
    await wait(300);
    await ev(() => go('agreements'));
    await wait(400);
    expect(await ev(() => !document.getElementById('askbox')?.hidden), 'our dialog').toBeTruthy();
    expect(await ev(() => !!document.querySelector('.askcard h3')), 'with a heading').toBeTruthy();
    expect(nativeDialog(), 'no native dialog').toBeFalsy();
    await ev(() => askDone(true));
    await wait(400);
  },
});

test({
  id: 'BK-10', journey: J,
  title: 'The first showing is a dial ad-ops sets, and leads the Schedule',
  given: 'A banner campaign',
  when: 'The Schedule step is read',
  then: 'It is the Schedule step of Creatives & schedule (the campaign page’s words); First at is the first control, starts at 30 s, and the 30-minute view counts from it',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(900);
    expect(await ev(() => [...document.querySelectorAll('#secCreatives .run > .fk .eyebrow')].map(k => k.textContent)), 'the page’s words').toContain('Schedule');
    const labels = await ev(() => [...document.querySelectorAll('#secCreatives .os-dial > .k')].map(l => l.textContent.trim()));
    expect(labels.slice(0, 3), 'the controls, in the page’s order').toEqual(['First at', 'On screen', 'Repeats every']);
    expect(await ev(() => B.exposure.first_at_s), 'default').toBe(30);
    expect(await ev(() => document.querySelector('#os-first_at_s .pickbtn')?.textContent.trim()), 'in the controls’ units').toContain('30 s');
    const foot = () => ev(() => document.querySelector('#secCreatives .tl-foot')?.textContent || '');
    expect(await foot(), 'derived').toContain('6 showings in a 30-minute view');
    await ev(() => setDial('gap_s', 600));
    await wait(300);
    expect(await foot(), 'follows the dial').toContain('3 showings');
    expect(await ev(() => document.querySelector('#os-gap_s .pickbtn')?.textContent.trim()), 'minutes said as minutes').toContain('10 min');
  },
});

test({
  id: 'BK-11', journey: J,
  title: 'Where it sits is the player’s layout — a fact, never a dial, shown in the rail’s player',
  given: 'An L-band campaign',
  when: 'The In the player step and the rail are read',
  then: 'A Position fact names L-band 50 in the In the player step, no corner or size dial is offered, and the rail’s player draws it',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('lband'));
    await wait(900);
    const dials = await ev(() => [...document.querySelectorAll('#secCreatives .os-dial')].map(d => d.textContent.replace(/\s+/g, ' ').trim()));
    const pos = await ev(() => [...document.querySelectorAll('#secCreatives .fv.last .downs > span')].map(x => x.textContent.trim()));
    expect(pos, 'a fact, with the player').toEqual(['Position', 'L-band 50']);
    expect(await ev(() => !!document.querySelector('#secCreatives .fv.last .picker')), 'not a dial').toBeFalsy();
    expect(dials.some(l => /programme sits|Width it keeps|Sits along/.test(l)), 'no geometry dial').toBeFalsy();
    expect(await ev(() => !!document.querySelector('#railPrev #heroPrev .stage')), 'drawn in the rail').toBeTruthy();
    expect(await ev(() => Object.keys(B.exposure).some(k => ['corner', 'content_w', 'content_h', 'edge'].includes(k))), 'no geometry stored').toBeFalsy();
  },
});

/* ═════ Duplicate and edit (decision 4, 2 Dec 2026) ═════ */

test({
  id: 'BK-12', journey: J, tags: ['smoke'],
  title: 'Duplicate makes a new campaign from an old one — same everything, a flight from today',
  given: 'The live Arena banner — news and business (cmp_1007), which started on 21 Nov',
  when: 'Duplicate is chosen from its ⋯, narrowed to a clear zone and booked',
  then: 'The editor opens as a duplicate named “(copy)”, ad type locked, its creative carried, the flight starting today; booking makes a second campaign and leaves the first as it was',
  async run({ api, ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(900);
    await ev(() => [...document.querySelectorAll('#cpMore .opt')].find(b => /Duplicate/.test(b.textContent)).click());
    await wait(1800);
    expect(await ev(() => document.querySelector('.ehead h1').textContent), 'title').toBe('Duplicate campaign');
    expect(await ev(() => $('bName').value), 'name').toBe('Arena banner — news and business (copy)');
    expect(await ev(() => !!document.querySelector('#secCampaign .link')), 'ad type locked').toBeFalsy();
    expect(await ev(() => B.creatives.map(a => a.creative_id)), 'creative carried').toEqual(['cr_1011']);
    expect(await ev(() => B.flight.starts === today()), 'from today').toBeTruthy();
    await setGoal(ev, '10', '100000');
    await clearZone(ev, wait);
    await ev(() => document.querySelector('#bookBtn').click());
    await wait(1500);
    const book = (await api.get('/v2/campaigns')).body.campaigns;
    expect(book.some(c => c.name === 'Arena banner — news and business (copy)'), 'booked').toBeTruthy();
    const src = (await api.get('/v2/campaigns/cmp_1007')).body;
    expect(src.name, 'the original keeps its name').toBe('Arena banner — news and business');
    expect(src.goal, 'and its goal').toBe(2000000);
  },
});

test({
  id: 'BK-13', journey: J,
  title: 'Editing keeps the campaign’s name and lists the changes in the rail before Save',
  given: 'The live Arena banner (cmp_1007)',
  when: 'It is edited — the goal moved and Weekdays chosen — and saved',
  then: 'The rail lists “Goal 20L → 25L” and “Days Every day → Weekdays”; after Save the name is unchanged and the history keeps the same two lines',
  async run({ api, ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    expect(await ev(() => $('bName').value), 'its name').toBe('Arena banner — news and business');
    await setGoal(ev, '25', '100000');
    await ev(() => setDays('weekdays'));
    await wait(600);
    const listed = await ev(() => document.querySelector('#railDiff').innerText);
    expect(listed, 'goal').toContain('Goal 20L → 25L');
    expect(listed, 'days').toContain('Days Every day → Weekdays');
    await wait(1800);   // the zone check answers before Save is live
    await ev(() => document.querySelector('#bookBtn').click());
    await wait(1500);
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    expect(c.name, 'name unchanged').toBe('Arena banner — news and business');
    expect(c.history.at(-1).changes, 'history').toEqual(['Goal 20L → 25L', 'Days Every day → Weekdays']);
  },
});

const dayN = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);

test({
  id: 'BK-15', journey: J,
  title: 'The flight calendar stops at the deal’s last day',
  given: 'Arena’s deal (ag_1006), which ends 16 days from today',
  when: 'A new campaign is started on it and the flight calendar is open at the deal’s last month',
  then: 'The deal’s last day can be picked; the day after it is greyed',
  async run({ ev, expect, wait }) {
    await ev(() => buildCampaign('ag_1006'));
    await wait(900);
    await ev(() => setFormat('band'));
    await wait(500);
    const ends = await ev(() => B.agreement.ends);
    await ev(e => { B.cal = { month: e.slice(0, 7), pick: null }; repaintRange('flight'); }, ends);
    const state = await ev(e => {
      const cells = [...document.querySelectorAll('#pkFlight .calgrid button')];
      const day = d => cells.find(b => b.getAttribute('onclick')?.includes(`'${d}'`));
      const next = new Date(Date.parse(e + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
      return { last: day(e)?.disabled, after: day(next) ? day(next).disabled : 'next month' };
    }, ends);
    expect(state.last, 'the deal’s last day').toBe(false);
    expect(state.after === true || state.after === 'next month', `the day after (${state.after})`).toBeTruthy();
    expect(await ev(() => RANGE_CTX.flight.max()), 'bounded by the deal').toBe(ends);
  },
});

test({
  id: 'BK-16', journey: J,
  title: 'Duplicate keeps the flight’s length but never runs past the deal',
  given: 'A deal ending in 5 days, and a 9-day campaign on it that ended yesterday',
  when: 'The campaign is duplicated',
  then: 'The copy starts today and ends on the deal’s last day, not 9 days on',
  async run({ api, ev, expect, wait }) {
    const ag = (await api.post('/v2/agreements', { advertiser_id: 'adv_1001', name: 'QA — short deal',
      starts: dayN(-10), ends: dayN(5), value: 500000 })).body;
    const c = (await api.post(`/v2/agreements/${ag.id}/campaigns`, { draft: true, name: 'QA — last week',
      format: 'band', placement: 'over', deal_type: 'impressions', goal: 100000,
      targeting: { properties: ['toi'], streams: ['fast'] }, flight: { starts: dayN(-9), ends: dayN(-1) } })).body.campaign;
    await ev(() => refresh());
    await ev(id => duplicateCampaign(id), c.id);
    await wait(1200);
    expect(await ev(() => B.flight.starts), 'starts today').toBe(dayN(0));
    expect(await ev(() => B.flight.ends), 'ends with the deal').toBe(dayN(5));
  },
});
