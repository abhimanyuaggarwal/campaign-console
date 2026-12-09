/* ═════ changes.spec.js — what moved, said the same way before Save and after it. ═════

   8 Dec 2026, second walkthrough: the editor's list said "Properties changed" and "On screen changed",
   the history "Targeting changed"; a goal read 15,00,000 where every screen says 15L; a weight could
   not be raised until another was lowered; "Reset" in the editor went to the house defaults and
   switched a live campaign's cues off. Now every change is said with the control's own label and
   values, the list before Save is the line the history keeps, and a typed weight wins.            */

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
    await ev(() => act('save'));
    await wait(1800);
    expect((await api.get('/v2/campaigns/cmp_1007')).body.history.at(-1).changes, 'the history, line for line').toEqual(listed);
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
  then: 'They read 70/30, then 50/50 — never refused for coming to more than 100%; each save ends on a receipt naming the weights; the preview is captioned B with its name; the one left has no weight and the history no weight line',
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
      .toBe('Saved — Weight arena_banner even → 70% +1');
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
  title: 'Undo changes puts the schedule back to where the edit started — and is there only once something moved',
  given: 'The cricket L-band — live, 20 s on screen, also on cue — opened in Edit campaign',
  when: 'The Schedule is read, then On screen set to 15 s, then Undo changes pressed',
  then: 'No undo at first; then “Undo changes” and the rail lists On screen 20 s → 15 s; after it, 20 s and Also on cue are back and nothing is listed',
  async run({ ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1005'));
    await wait(1800);
    const link = () => ev(() => document.querySelector('#secDelivery .bsh .link')?.textContent || null);
    expect(await link(), 'nothing to undo').toBe(null);
    await ev(() => setDial('hold_s', 15));
    await wait(300);
    expect(await link(), 'once it moved').toBe('Undo changes');
    expect(await ev(() => changeList()), 'listed').toEqual(['On screen 20 s → 15 s']);
    await ev(() => document.querySelector('#secDelivery .bsh .link').click());
    await wait(300);
    expect(await ev(() => [B.exposure.hold_s, B.exposure.on_cue]), 'as saved — cues still on').toEqual([20, true]);
    expect(await ev(() => changeList()), 'nothing listed').toEqual([]);
    expect(await link(), 'gone again').toBe(null);
  },
});
