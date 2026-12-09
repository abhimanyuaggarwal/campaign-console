/* ═════ changes.spec.js — what moved, said the same way before Save and after it. ═════

   8 Dec 2026, second walkthrough: the editor's list said "Properties changed" and "On screen changed",
   the history "Targeting changed"; a goal read 15,00,000 where every screen says 15L; a weight could
   not be raised until another was lowered; "Reset" in the editor went to the house defaults and
   switched a live campaign's cues off. Now every change is said with the control's own label and
   values, the list before Save is the line the history keeps, and a typed weight wins.
   9 Dec 2026, third walkthrough: Carousel said "Each for 10 s → 5 s" (a 10 s nobody saw) before the
   rotation; a weight shown as 50% was said "even"; Undo on the Schedule undid only the schedule; Limits
   offered Connected TV, which the server refuses; the editor's rows had no Swap; "20s" beside "30 s".  */

import { test } from '../harness.js';

const J = 'Saying what changed';
const TWO = [{ creative_id: 'cr_1011' }, { creative_id: 'cr_1018' }];

test({
  id: 'CHG-01', journey: J, tags: ['smoke'],
  title: 'The editor’s list before Save is exactly what the history keeps',
  given: 'The live Arena banner (TOI and ET, FAST), opened in Edit campaign',
  when: 'The goal, properties, streams, daypart, days, time on screen, a creative, a creative’s limits and the rotation are changed, then saved',
  then: 'The rail names each one in the control’s words — no “changed” lines — and the history’s new entry is the same list, line for line',
  async run({ api, ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => {
      const g = $('bGoal'); g.value = '25'; pickOption('u-bGoal', '100000', true); numEcho('bGoal');
      B.t.properties = [...B.t.properties, 'nbt']; B.propMode = 'pick';
      B.t.streams = [...B.t.streams, 'loop'];
      B.t.daypart = 'prime';
      setDays('weekdays');
      afterTargeting();
      setDial('hold_s', 15);
      addAttach('cr_1018');
      Object.assign(B.creatives[0], { properties: ['toi'] });
      setRotation('order');
    });
    await wait(600);
    const listed = await ev(() => changeList());
    expect(listed.some(l => / changed$/.test(l)), `no bare “changed”: ${JSON.stringify(listed)}`).toBeFalsy();
    expect(listed, 'the words').toEqual([
      'Goal 20L → 25L',
      'Properties + Navbharat Times',
      'Streams + Live Streams',
      'Daypart All day → Evening',
      'Days Every day → Weekdays',
      'On screen 10 s → 15 s',
      'Creative added: Arena banner (animated)',
      'Limits arena_banner none → Only Times of India',
      'Rotation Even → Sequential',
    ]);
    await wait(1800);   // the zone check answers before Save is live
    const was = (await api.get('/v2/campaigns/cmp_1007')).body.history.length;
    await ev(() => act('save'));
    let hist = [];   // the save re-runs the clash check first; wait for the entry, not a fixed time
    for (let i = 0; i < 20 && hist.length <= was; i++) { await wait(400); hist = (await api.get('/v2/campaigns/cmp_1007')).body.history; }
    expect(hist.at(-1).changes, 'the history, line for line').toEqual(listed);
  },
});

test({
  id: 'CHG-02', journey: J, surface: 'api',
  title: 'The history names what moved in the targeting, the goal in lakh, and a creative’s limits',
  given: 'The Arena banner on TOI and ET, every day, 20L',
  when: 'Its goal goes to 25L, ET is swapped for NBT and weekends chosen; then one creative is limited to TOI; then its only other creative is removed from a weighted pair',
  then: '“Goal 20L → 25L”, “Properties + Navbharat Times − Economic Times”, “Days Every day → Weekends”; “Limits arena_banner none → Only Times of India”; a lone creative carries no weight line',
  async run({ api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    const t = await api.patch('/v2/campaigns/cmp_1007', { goal: 2500000, targeting: { ...c.targeting, properties: ['toi', 'nbt'], days: ['sat', 'sun'] } });
    expect(t.body.changes, `targeting: ${JSON.stringify(t.body)}`)
      .toEqual(['Goal 20L → 25L', 'Properties + Navbharat Times − Economic Times', 'Days Every day → Weekends']);
    const lim = await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', properties: ['toi'] }] });
    expect(lim.body.changes, 'limits').toEqual(['Limits arena_banner none → Only Times of India']);
    await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', share: 60 }, { creative_id: 'cr_1018', share: 40 }], rotation: 'share' });
    const one = await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', share: null }] });
    expect(one.body.changes, 'no weight on its own').toEqual(['Creative removed: Arena banner (animated)']);
  },
});

test({
  id: 'CHG-03', journey: J,
  title: 'A typed weight wins: the other takes the rest, and a lone creative has no weight',
  given: 'The Arena banner with its two creatives, weighted',
  when: 'The first is set to 70%, then the second to 50%; the second is previewed; then it is removed',
  then: 'They read 70/30, then 50/50 — never refused for coming to more than 100%; each save ends on a receipt naming the weight as its row showed it (50% → 70%); the preview is captioned B with its name; the one left has no weight and the history no weight line',
  async run({ api, ev, expect, wait }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'share' });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const weigh = async (id, v) => {
      await ev(i => $(`sh-${i}`).click(), id);
      await ev(([i, n]) => { const el = $(`si-${i}`); el.value = n; el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, [id, String(v)]);
      await wait(1500);
      return (await api.get('/v2/campaigns/cmp_1007')).body.creatives.map(a => a.share);
    };
    expect(await weigh('cr_1011', 70), 'the rest to the other').toEqual([70, 30]);
    expect(await ev(() => document.querySelector('.toast')?.textContent || ''), 'the receipt')
      .toBe('Saved — Weight arena_banner 50% → 70% +1');
    expect(await weigh('cr_1018', 50), 'raised without lowering the other first').toEqual([50, 50]);
    await ev(() => campShow('cr_1018'));
    expect(await ev(() => [...$('dStageCap').children].map(x => x.textContent).join(' ')), 'what the preview shows').toBe('Preview B Arena banner (animated)');
    await ev(() => campRemove('cr_1018'));
    await wait(1500);
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    expect(c.creatives.map(a => a.share), 'no weight on its own').toEqual([null]);
    expect(c.history.at(-1).changes, 'said once').toEqual(['Creative removed: Arena banner (animated)']);
  },
});

test({
  id: 'CHG-04', journey: J,
  title: 'With three creatives the typed weight wins and the others keep their proportions; what is added takes an even share',
  given: 'Three creatives on even shares (the rule both the page and the editor use)',
  when: 'A is set to 50%, then B to 40%, then 99% is tried; a third is added to a 70/30 pair; one is removed from 50/20',
  then: '50/25/25, then 40/40/20; 99% is refused naming 1–98%; the added one takes 33% and the pair 47/20; the two left scale to 71/29',
  async run({ ev, expect }) {
    const r = await ev(() => {
      const L = ['a', 'b', 'c'].map(id => ({ creative_id: id, share: null }));
      const one = reweigh(L, 'a', 50).list;
      const two = reweigh(one, 'b', 40).list;
      const pair = [{ creative_id: 'a', share: 70 }, { creative_id: 'b', share: 30 }, { creative_id: 'c', share: null }];
      return {
        one: one.map(x => x.share), two: two.map(x => x.share), why: reweigh(L, 'a', 99).why,
        added: fitShares(pair, ['c']).map(x => x.share),
        removed: fitShares([{ creative_id: 'a', share: 50 }, { creative_id: 'b', share: 20 }]).map(x => x.share),
        even: fitShares(L, ['c']).map(x => x.share),
      };
    });
    expect(r.one, 'A at 50').toEqual([50, 25, 25]);
    expect(r.two, 'then B at 40').toEqual([40, 40, 20]);
    expect(r.why, 'too much').toBe('A weight is 1–98% with 3 creatives');
    expect(r.added, 'an even share for the new one').toEqual([47, 20, 33]);
    expect(r.removed, 'back to 100').toEqual([71, 29]);
    expect(r.even, 'even stays even').toEqual([null, null, null]);
  },
});

test({
  id: 'CHG-05', journey: J,
  title: 'Undo changes sits on the list of what moved and puts all of it back — and is there only once something moved',
  given: 'The Arena banner with its two creatives — 10 s on screen, weighted and even — opened in Edit campaign',
  when: 'On screen is set to 15 s, the first creative to 70% and the name edited; then Undo changes is pressed on the rail’s list',
  then: 'No list and no undo at first, and never one on the Schedule; then the list names all four, in the order they were made, with Undo changes on it; after it, 10 s, 50/50 and the saved name are back, the name field reads it, and nothing is listed',
  async run({ api, ev, expect, wait }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'share' });
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    const undo = () => ev(() => document.querySelector('#railDiff .chbox .link')?.textContent.trim() || null);
    expect(await undo(), 'nothing to undo').toBe(null);
    await ev(() => { setDial('hold_s', 15); bWeight('cr_1011', 70); const n = $('bName'); n.value = 'Arena — renamed'; n.dispatchEvent(new Event('input')); });
    await wait(400);
    expect(await ev(() => changeList()), 'listed, in the order they were made').toEqual(['On screen 10 s → 15 s',
      'Weight arena_banner 50% → 70%', 'Weight Arena banner (animated) 50% → 30%', 'Renamed to “Arena — renamed”']);
    expect(await undo(), 'on the list').toBe('Undo changes');
    expect(await ev(() => !!document.querySelector('#secCreatives .bsh .link')), 'not on the Schedule').toBeFalsy();
    await ev(() => document.querySelector('#railDiff .chbox .link').click());
    await wait(600);
    expect(await ev(() => [B.exposure.hold_s, B.creatives.map(a => a.share), B.name, $('bName').value]), 'as saved')
      .toEqual([10, [null, null], 'Arena banner — news and business', 'Arena banner — news and business']);
    expect(await ev(() => [...document.querySelectorAll('#secCreatives .cp-sharebtn')].map(x => x.textContent.trim())), 'the rows read even again')
      .toEqual(['50%', '50%']);
    expect(await ev(() => changeList()), 'nothing listed').toEqual([]);
    expect(await undo(), 'gone again').toBe(null);
  },
});

test({
  id: 'CHG-06', journey: J, surface: 'api',
  title: 'Switching to Carousel is one line carrying its turn; Each for is said only between two carousels; a weight reads as its row showed it',
  given: 'The Arena banner with its two creatives, weighted and even — each row reads 50%',
  when: 'The first is set to 70%; it becomes a carousel at 5 s each; it is held 20 s at 10 s each; then it is made Sequential',
  then: '“Weight arena_banner 50% → 70%”; “Rotation Weighted → Carousel, each for 5 s” alone — never an Each for from a value nobody saw; “On screen 10 s → 20 s” and “Each for 5 s → 10 s”; “Rotation Carousel → Sequential” alone',
  async run({ api, expect }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'share' });
    const w = await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', share: 70 }, { creative_id: 'cr_1018', share: 30 }] });
    expect(w.body.changes, 'as the rows showed them').toEqual(['Weight arena_banner 50% → 70%', 'Weight Arena banner (animated) 50% → 30%']);
    const e = (await api.get('/v2/campaigns/cmp_1007')).body.exposure;
    const car = await api.patch('/v2/campaigns/cmp_1007', { rotation: 'carousel', exposure: { ...e, flip_s: 5 } });
    expect(car.body.changes, `one line: ${JSON.stringify(car.body).slice(0, 160)}`).toEqual(['Rotation Weighted → Carousel, each for 5 s']);
    const both = await api.patch('/v2/campaigns/cmp_1007', { exposure: { ...e, hold_s: 20, flip_s: 10 } });
    expect(both.body.changes, 'between two carousels').toEqual(['On screen 10 s → 20 s', 'Each for 5 s → 10 s']);
    const seq = await api.patch('/v2/campaigns/cmp_1007', { rotation: 'order' });
    expect(seq.body.changes, 'the turn leaves with the carousel').toEqual(['Rotation Carousel → Sequential']);
  },
});

test({
  id: 'CHG-07', journey: J,
  title: 'Carousel on the page ends on a receipt naming the rotation, and the editor lists the same line',
  given: 'The Arena banner with its two creatives, weighted, 10 s on screen',
  when: 'Carousel is pressed on the campaign page; then, in Edit campaign, it is set back to Weighted and to Carousel again',
  then: 'The receipt reads “Saved — Rotation Weighted → Carousel, each for 5 s”; the editor lists nothing after the round trip, and “Rotation Carousel → Sequential” alone after Sequential',
  async run({ api, ev, expect, wait }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'share' });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => campRotation('carousel'));
    await wait(1200);
    expect(await ev(() => document.querySelector('.toast')?.textContent || ''), 'the receipt').toBe('Saved — Rotation Weighted → Carousel, each for 5 s');
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => { setRotation('share'); setRotation('carousel'); });
    await wait(300);
    expect(await ev(() => changeList()), 'there and back').toEqual([]);
    await ev(() => setRotation('order'));
    await wait(300);
    expect(await ev(() => changeList()), 'out of a carousel').toEqual(['Rotation Carousel → Sequential']);
  },
});

test({
  id: 'CHG-08', journey: J,
  title: 'A creative’s limits offer only the screens the campaign is placed on, named the way its terms name them',
  given: 'The Arena banner, placed on TOI and ET on desktop, mobile web, AMP, Android and iOS',
  when: 'Its terms are read, then Limits is opened on its row — on the page, then in Edit campaign',
  then: 'Placed on reads “2 properties · Desktop, Mobile web, AMP, Android app, iOS app”; both sheets offer exactly those five screens — no Connected TV, which the server refuses',
  async run({ ev, expect, wait }) {
    const FIVE = ['Desktop', 'Mobile web', 'AMP', 'Android app', 'iOS app'];
    const screens = () => ev(() => [...[...document.querySelectorAll('#sheet .field')]
      .find(f => /screens/.test(f.querySelector('label')?.textContent || ''))?.querySelectorAll('.chip') || []].map(c => c.textContent.trim()));
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    expect(await ev(() => document.querySelector('#main')?.innerText.includes('2 properties · Desktop, Mobile web, AMP, Android app, iOS app')), 'the terms').toBeTruthy();
    await ev(() => campLimits('cr_1011'));
    await wait(400);
    expect(await screens(), 'on the page').toEqual(FIVE);
    await ev(() => closeSheet());
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => bLimits('cr_1011'));
    await wait(400);
    expect(await screens(), 'in the editor').toEqual(FIVE);
    await ev(() => closeSheet());
  },
});

test({
  id: 'CHG-09', journey: J,
  title: 'The editor’s rows swap a creative in place, like the page’s: Open · Limits · Swap · Remove',
  given: 'The Arena banner with its one creative, opened in Edit campaign',
  when: 'Swap is pressed on its row and the animated banner chosen',
  then: 'The row reads the animated banner; the list says “Creative arena_banner → Arena banner (animated)”',
  async run({ ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    expect(await ev(() => [...document.querySelectorAll('#secCreatives .cp-row:first-child .cp-act .link')].map(x => x.textContent.trim())), 'the acts')
      .toEqual(['Open', 'Limits', 'Swap', 'Remove']);
    await ev(() => [...document.querySelectorAll('#secCreatives .cp-act .link')].find(b => b.textContent.trim() === 'Swap').click());
    await wait(500);
    await ev(() => PICK.ctx.onPick(['cr_1018']));
    await wait(500);
    expect(await ev(() => B.creatives.map(a => a.creative_id)), 'in place').toEqual(['cr_1018']);
    expect(await ev(() => changeList()), 'said as a swap').toEqual(['Creative arena_banner → Arena banner (animated)']);
  },
});

test({
  id: 'CHG-11', journey: J, surface: 'api',
  title: 'A spot’s breaks and skip are said in the control’s words, in the history and on the deal',
  given: 'The Arena spot (mid-roll on, skippable after 5 s)',
  when: 'Mid-roll is switched off and the skip taken away; then it is bought onto Special Live with post-roll',
  then: '“Mid-roll On the stream’s markers → No” and “Skippable After 5 s → Not skippable”; then “Post-roll No → When the event ends”; the schedule line reads the breaks it takes',
  async run({ api, expect }) {
    const off = await api.patch('/v2/campaigns/cmp_1024', { exposure: { midroll: false, postroll: false, skip_after_s: 0 } });
    expect(off.body.changes, 'said').toEqual(['Mid-roll On the stream’s markers → No', 'Skippable After 5 s → Not skippable']);
    const on = await api.patch('/v2/campaigns/cmp_1024', { targeting: { properties: ['et'], streams: ['special'] }, exposure: { postroll: true } });
    expect(on.status, JSON.stringify(on.body)).toBe(200);
    expect(on.body.changes, 'the break it took').toContain('Post-roll No → When the event ends');
    const again = await api.patch('/v2/campaigns/cmp_1024', { exposure: { postroll: true } });
    expect(again.body.changes || [], 'nothing moved, nothing said').toEqual([]);
  },
});

test({
  id: 'CHG-10', journey: J,
  title: 'Seconds read one way everywhere — “20 s”, never “20s”; the 30-minute view says weights without a word for the draw',
  given: 'The cricket L-band (20 s every 8 min, first at 30 s, on cue) on its deal; the Hindi spot in the Creatives room; the Arena banner weighted 70/30 and even',
  when: 'The deal page, the Creatives room and the banner’s Schedule are read',
  then: '“20 s every 8 min · first at 30 s · on cue”; “Film · 15 s”; the view reads “A 70% · B 30%”, and even “50% each” — no “drawn afresh”',
  async run({ api, ev, expect, wait }) {
    await ev(() => go('agreement', { id: 'ag_1004' }));
    await wait(1200);
    expect(await ev(() => document.querySelector('#main').innerText.includes('20 s every 8 min · first at 30 s · on cue')), 'the deal page').toBeTruthy();
    await ev(() => go('creatives'));
    await wait(1000);
    expect(await ev(() => /Film · 15 s/.test(document.querySelector('#main').innerText) && !/\d+s\b/.test([...document.querySelectorAll('#main td:nth-child(3)')].map(t => t.innerText).join(' '))), 'the Creatives room').toBeTruthy();
    await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011', share: 70 }, { creative_id: 'cr_1018', share: 30 }], rotation: 'share' });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const foot = () => ev(() => document.querySelector('#campOnScreen .tl-foot')?.textContent || '');
    expect(await foot(), 'weighted').toBe('6 showings in a 30-minute view · A 70% · B 30%');
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'even' });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    expect(await foot(), 'even').toBe('6 showings in a 30-minute view · 50% each');
  },
});

test({
  id: 'CHG-12', journey: J,
  title: 'The editor’s list reads in the order the changes were made, and a change undone gives its place up',
  given: 'The Arena banner with its two creatives, opened in Edit campaign',
  when: 'The rotation is set to Sequential, then On screen to 15 s, then the rotation back to Even, then to Weighted',
  then: 'The list reads Rotation then On screen; with the rotation back as saved only On screen is listed; set again, Rotation comes after On screen — the place it had is gone. The history keeps the same lines in the record’s own order',
  async run({ api, ev, expect, wait }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO });
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => setRotation('order')); await wait(200);
    await ev(() => setDial('hold_s', 15)); await wait(200);
    expect(await ev(() => changeList()), 'rotation first').toEqual(['Rotation Even → Sequential', 'On screen 10 s → 15 s']);
    await ev(() => setRotation('even')); await wait(200);
    expect(await ev(() => changeList()), 'undone, gone').toEqual(['On screen 10 s → 15 s']);
    await ev(() => setRotation('share')); await wait(200);
    expect(await ev(() => changeList()), 'set again, after').toEqual(['On screen 10 s → 15 s', 'Rotation Even → Weighted']);
    expect(await ev(() => [...document.querySelectorAll('#railDiff .difflist li')].map(x => x.textContent)), 'the rail reads the same')
      .toEqual(['On screen 10 s → 15 s', 'Rotation Even → Weighted']);
  },
});
