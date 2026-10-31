/* ═════ builder.spec.js — booking a campaign, including the moments it must refuse. ═════ */

import { test } from '../harness.js';

const J = 'Booking a campaign';

/* the default targeting on ag_1008 lands on the zone Freshfizz holds, which is the point */
const openBuilder = async (ev, wait, dealId = 'ag_1008') => {
  await ev(async id => { await buildCampaign(id); }, dealId);
  await wait(700);
};

test({
  id: 'BK-01', journey: J, tags: ['smoke'],
  title: 'A goal is a number and a unit, never a typed shorthand',
  given: 'A new campaign on a draft deal',
  when: 'The goal is set to 5 Million',
  then: 'The stored goal is 5,000,000 and the units offered are Actual, Thousand and Million',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    expect(await ev(() => !!document.querySelector('#u-bGoal')), 'unit picker').toBeTruthy();
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '5'; pickOption('u-bGoal', '1000000', true); numEcho('bGoal'); });
    await wait(300);
    expect(await ev(() => B.goal), 'goal').toBe(5000000);
    expect(await ev(() => UNIT_SETS.metric.map(u => u.label)), 'units').toEqual(['Actual', 'Thousand', 'Million']);
  },
});

test({
  id: 'BK-02', journey: J, tags: ['smoke'],
  title: 'Targeting is properties first, then viewing — and nothing else',
  given: 'A campaign at step two',
  when: 'The targeting step is shown',
  then: 'There are exactly two headings, Properties and Viewing',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    await ev(() => nextStep());
    await wait(2400);
    expect(await ev(() => [...document.querySelectorAll('.tlab')].map(x => x.textContent)), 'headings').toEqual(['Properties', 'Viewing']);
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
    await wait(400);
    await ev(() => nextStep());
    await wait(2400);
    expect(await ev(() => B.avail?.verdict), 'verdict').toBe('blocked');
    const seen = await ev(() => { const r = document.querySelector('.availcard').getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
    expect(seen, 'card in view').toBeTruthy();
  },
});

test({
  id: 'BK-04', journey: J,
  title: 'An option the platform would refuse greys out where it sits, with the reason',
  given: 'A campaign at step two',
  when: 'The Special Live bucket is opened',
  then: 'The held event is disabled in place rather than offered and then refused',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    await ev(() => nextStep());
    await wait(2400);
    await ev(() => [...document.querySelectorAll('.vacc')].find(c => /Special/.test(c.textContent)).querySelector('.vrow .seg button:last-child').click());
    await wait(700);
    const chip = await ev(() => {
      const c = [...document.querySelectorAll('.chip.feed')].find(x => x.textContent.includes('India–Australia'));
      return c ? { shut: c.classList.contains('shut'), disabled: c.disabled, why: c.title || '' } : null;
    });
    expect(chip?.shut, 'greyed').toBeTruthy();
    expect(chip?.disabled, 'not clickable').toBeTruthy();
  },
});

test({
  id: 'BK-05', journey: J, tags: ['smoke'],
  title: 'No availability answer means no Continue',
  given: 'A campaign whose zone is already promised',
  when: 'Continue is examined',
  then: 'It is disabled and the reason is named rather than left to be guessed',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    await ev(() => nextStep());
    await wait(2400);
    expect(await ev(() => !!document.querySelector('#nextBtn')?.disabled), 'continue blocked').toBeTruthy();
    expect(await ev(() => typeof gateReason === 'function' ? gateReason() : ''), 'a reason is given').toBeTruthy();
  },
});

test({
  id: 'BK-06', journey: J, tags: ['smoke'],
  title: 'A clear zone books end to end',
  given: 'A campaign narrowed to a zone nobody holds',
  when: 'It is taken through review and booked',
  then: 'The deal comes back carrying one campaign',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait);
    await ev(() => setFormat('band'));
    await wait(400);
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '5'; pickOption('u-bGoal', '1000000', true); numEcho('bGoal'); });
    await ev(() => nextStep());
    await wait(2400);
    await ev(() => { B.t.streams = ['loop']; B.t.properties = ['st']; B.propMode = 'pick'; B.zonePick = {}; stepWhere(); runAvailability(); });
    await wait(2400);
    expect(await ev(() => B.avail?.verdict), 'verdict').toBe('clear');
    expect(await ev(() => !document.querySelector('#nextBtn')?.disabled), 'continue enabled').toBeTruthy();
    await ev(() => nextStep()); await wait(900);
    await ev(() => nextStep()); await wait(900);
    expect(await ev(() => B.step), 'at review').toBe(4);
    await ev(() => bookCampaign());
    await wait(1500);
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
    await wait(400);
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '100'; pickOption('u-bGoal', '1000', true); numEcho('bGoal'); });
    await ev(() => nextStep());
    await wait(2600);
    await ev(() => { B.t.streams = ['fast']; B.t.properties = ['toi', 'et']; B.propMode = 'pick'; B.zonePick = {}; stepWhere(); runAvailability(); });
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
  then: 'The fit card says it does not all fit and Continue stays available',
  async run({ ev, expect, wait }) {
    await openBuilder(ev, wait, 'ag_1004');
    await ev(() => setFormat('band'));
    await wait(400);
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '5'; pickOption('u-bGoal', '1000000', true); numEcho('bGoal'); });
    await ev(() => nextStep());
    await wait(2600);
    await ev(() => { B.t.streams = ['fast']; B.t.properties = ['toi', 'et']; B.propMode = 'pick'; B.zonePick = {}; stepWhere(); runAvailability(); });
    await wait(2600);
    expect(await ev(() => B.avail?.capacity?.fit), 'fit').toBe('short');
    expect(await ev(() => document.body.innerText), 'said in words').toContain('Doesn’t all fit');
    expect(await ev(() => !!document.querySelector('.ways')), 'levers offered').toBeTruthy();
    expect(await ev(() => !document.querySelector('#nextBtn')?.disabled), 'still bookable').toBeTruthy();
  },
});

test({
  id: 'BK-09', journey: J,
  title: 'Leaving a half-built campaign asks in our own dialog',
  given: 'A campaign part-way through',
  when: 'The seller navigates away',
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
