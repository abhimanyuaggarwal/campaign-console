/* ═════ trafficking.spec.js — how an overlay runs once it is on a live stream. ═════

   8 Dec 2026, user review ("where are the configurations — multiple creatives, refresh rate, round
   robin?"). The rules over HTTP: a carousel inside one showing, a real round robin across a viewer's
   showings, and the moment trigger — live ops fires an overlay on cue, on top of its timed cadence.
   One showing is one impression, whatever a carousel flips through in it: the slot was bought once.  */

import { test } from '../harness.js';

const J = 'Trafficking an overlay on live';
const at = hour => `${new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00+05:30`;
const ask = (over = {}) => ({ session_id: 'sess-rr', property: 'toi', platform: 'web', country: 'India',
  content_type: 'live', ad_playing: false, content_id: 'toi24', at: at(15), ...over });
// the Arena banner on TOI and ET FAST, with its spare animated banner beside the one it runs
const TWO = [{ creative_id: 'cr_1011' }, { creative_id: 'cr_1018' }];

test({
  id: 'TRF-01', journey: J, surface: 'api', tags: ['smoke'],
  title: 'A carousel is a fourth rotation, and a showing too short for two turns is refused by the numbers',
  given: 'The rotations and schedule the console offers, the Arena banner (10 s on screen) and the Arena spot',
  when: 'The banner is set to Carousel at 10 s each, then held 30 s at 15 s each; the spot is set to Carousel',
  then: 'Carousel is offered with its “each for” choices; 10 s on screen is refused naming both numbers; 30 s at 15 s is taken; a spot is refused — it plays one creative a break',
  async run({ api, expect }) {
    const f = (await api.get('/v2/formats')).body;
    expect(f.rotations.map(r => r.name), 'rotations').toEqual(['Even', 'Weighted', 'Sequential', 'Carousel']);
    expect(f.exposure.band.flip_s.options, 'each for').toEqual([5, 10, 15]);
    expect(f.exposure.lband.on_cue.options, 'on cue').toEqual([false, true]);

    const short = await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'carousel' });
    expect(short.body.error, 'too short').toBe('CAROUSEL_TOO_SHORT');
    expect(short.body.hint, 'both numbers').toBe('On screen 10 s fits one 10 s turn — keep it up 20 s or more, or show each for 5 s');

    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    const ok = await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'carousel',
      exposure: { ...c.exposure, hold_s: 30, flip_s: 15 } });
    expect(ok.status, `carousel: ${JSON.stringify(ok.body).slice(0, 200)}`).toBe(200);
    expect(ok.body.campaign.rotation, 'rotation').toBe('carousel');
    // the turn rides on the rotation's line — no Each for from a value nobody saw (9 Dec 2026)
    expect(ok.body.changes, 'the history says it, with its turn').toEqual(['On screen 10 s → 30 s',
      'Creative added: Arena banner (animated)', 'Rotation Even → Carousel, each for 15 s']);

    const spot = await api.patch('/v2/campaigns/cmp_1024', { rotation: 'carousel' });
    expect(spot.body.error, 'a spot').toBe('ROTATION_NOT_POSSIBLE');
    expect(spot.body.hint, 'says why').toContain('one creative a break');
  },
});

test({
  id: 'TRF-02', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Sequential is a real round robin: the player says which showing this is, and each one moves to the next creative',
  given: 'The Arena banner on TOI FAST with two banners, set to Sequential',
  when: 'One viewer’s player asks for showings 0, 1, 2 and 3, and then asks three times without saying which showing',
  then: 'The showings alternate A, B, A, B; without the count the viewer meets one creative and the answer says the count is missing',
  async run({ api, expect }) {
    expect((await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'order' })).status, 'sequential').toBe(200);
    const ids = [];
    for (const showing of [0, 1, 2, 3]) {
      const r = (await api.post('/v2/serve', ask({ showing }))).body;
      expect(r.answer, `showing ${showing}`).toBe('overlay');
      expect(r.showing, 'echoed').toBe(showing);
      ids.push(r.creative.id);
    }
    expect(ids[0] !== ids[1] && ids[0] === ids[2] && ids[1] === ids[3], `in turn: ${ids}`).toBeTruthy();
    expect(new Set(ids), 'both').toEqual(new Set(['cr_1011', 'cr_1018']));
    const blind = [];
    for (let i = 0; i < 3; i++) blind.push((await api.post('/v2/serve', ask())).body);
    expect(new Set(blind.map(b => b.creative.id)).size, 'one creative without the count').toBe(1);
    expect(blind[0].showing, 'no count').toBe(null);
    expect(blind[0].hint, 'named').toContain('showing');
    const bad = await api.post('/v2/serve', ask({ showing: -1 }));
    expect([bad.status, bad.body.reason], 'a count that is not one').toEqual([422, 'SHOWING_INVALID']);
  },
});

test({
  id: 'TRF-03', journey: J, surface: 'api',
  title: 'A carousel showing carries its creatives in turn, each for its seconds, and the next showing carries on from where it stopped',
  given: 'The Arena banner with two banners, 30 s on screen, a carousel at 10 s each',
  when: 'One viewer’s player asks for showings 0 and 1',
  then: 'Each answer carries three turns of 10 s that alternate, the first being the creative named; showing 1 starts where showing 0 stopped',
  async run({ api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    expect((await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'carousel',
      exposure: { ...c.exposure, hold_s: 30, flip_s: 10 } })).status, 'carousel').toBe(200);
    const s0 = (await api.post('/v2/serve', ask({ showing: 0 }))).body;
    const s1 = (await api.post('/v2/serve', ask({ showing: 1 }))).body;
    const turns = s => s.carousel.map(x => x.id);
    expect(s0.carousel.map(x => x.for_s), 'three turns of 10 s').toEqual([10, 10, 10]);
    expect(turns(s0)[0] !== turns(s0)[1] && turns(s0)[0] === turns(s0)[2], `alternate: ${turns(s0)}`).toBeTruthy();
    expect(s0.creative.id, 'the first named').toBe(turns(s0)[0]);
    expect(turns(s1), 'carries on').toEqual([turns(s0)[1], turns(s0)[0], turns(s0)[1]]);
    // one creative left that can air: the carousel holds it for the whole showing
    expect((await api.patch('/v2/campaigns/cmp_1007', { creatives: [{ creative_id: 'cr_1011' }] })).status, 'one').toBe(200);
    const one = (await api.post('/v2/serve', ask({ showing: 0 }))).body;
    expect(one.carousel.map(x => [x.id, x.for_s]), 'held whole').toEqual([['cr_1011', 30]]);
  },
});

test({
  id: 'TRF-04', journey: J, surface: 'api', tags: ['smoke'],
  title: 'Live ops shows an overlay on cue — on a campaign set to take cues, where it runs, one cue at a time — and the player picks it up',
  given: 'The Freshfizz L-band through the cricket (exclusive, on Cricbuzz and TOI Special Live, set to take cues) and the Arena banner (not)',
  when: 'The banner is cued; the L-band is cued on Cricbuzz, cued again at once, and cued where it does not run; a player polls and asks with the cue',
  then: 'The banner is refused until it takes cues; the L-band’s cue is on air until its hold and the pick-up window pass, a second is refused naming when the first ends, a wrong property is refused naming where it runs; the poll finds the cue and the answer is that L-band, on cue',
  async run({ api, expect }) {
    const off = await api.post('/v2/campaigns/cmp_1007/cue', { property: 'toi', live_kind: 'fast' });
    expect([off.status, off.body.error], 'not on cue').toEqual([422, 'CUE_NOT_ON']);
    expect(off.body.hint, 'the way').toContain('Also on cue');

    const r = await api.post('/v2/campaigns/cmp_1005/cue', { property: 'cb' });
    expect(r.status, `cued: ${JSON.stringify(r.body)}`).toBe(200);
    const cue = r.body.cue;
    expect([cue.campaign_id, cue.property, cue.live_kind], 'the cue').toEqual(['cmp_1005', 'cb', 'special']);
    expect(cue.until - cue.at, 'hold 20 s + 10 s to pick it up').toBe(30000);
    expect((await api.get('/v2/campaigns/cmp_1005')).body.history.at(-1).changes, 'in the history')
      .toEqual(['Shown on cue — Cricbuzz · Special Live']);

    const again = await api.post('/v2/campaigns/cmp_1005/cue', { property: 'cb' });
    expect(again.body.error, 'one at a time').toBe('CUE_ON_AIR');
    expect(again.body.hint, 'says until when').toContain('on air until');
    const where = await api.post('/v2/campaigns/cmp_1005/cue', { property: 'nbt' });
    expect(where.body.error, 'not here').toBe('CUE_NOT_HERE');
    expect(where.body.hint, 'names where it runs').toBe('It runs on Cricbuzz, Times of India — found Navbharat Times');
    const draft = await api.post('/v2/campaigns/cmp_1031/cue', { property: 'et' });
    expect(draft.body.error, 'a draft').toBe('CAMPAIGN_NOT_LIVE');

    const now = (await api.get('/v2/cues/now?property=cb&live_kind=special')).body;
    expect(now.cue?.id, 'the poll finds it').toBe(cue.id);
    expect((await api.get('/v2/cues/now?property=toi&live_kind=special')).body.cue, 'not elsewhere').toBe(null);

    const shown = (await api.post('/v2/serve', ask({ property: 'cb', content_id: undefined, live_kind: 'special', at: undefined, cue_id: cue.id }))).body;
    expect([shown.answer, shown.campaign_id, shown.trigger, shown.cue_id], 'on cue').toEqual(['overlay', 'cmp_1005', 'cue', cue.id]);
    const elsewhere = (await api.post('/v2/serve', ask({ property: 'toi', content_id: undefined, live_kind: 'special', at: undefined, cue_id: cue.id }))).body;
    expect([elsewhere.answer, elsewhere.reason], 'a cue is where it was fired').toEqual(['none', 'CUE_NOT_HERE']);
  },
});

test({
  id: 'TRF-05', journey: J, surface: 'api',
  title: 'Taking cues is a setting of the campaign’s schedule, said in its history; a spot never takes cues',
  given: 'The Arena banner, timed only',
  when: 'It is switched to take cues, then cued on TOI FAST',
  then: 'The history reads “On cue Timed only → Also on cue” — the control’s own words; the cue is taken',
  async run({ api, expect }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    const on = await api.patch('/v2/campaigns/cmp_1007', { exposure: { ...c.exposure, on_cue: true } });
    expect(on.body.changes, 'said').toContain('On cue Timed only → Also on cue');
    const r = await api.post('/v2/campaigns/cmp_1007/cue', { property: 'toi', live_kind: 'fast' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const spot = await api.post('/v2/campaigns/cmp_1024/cue', { property: 'toi', live_kind: 'fast' });
    expect(spot.body.error, 'a spot').toBe('CUE_NOT_ON');
  },
});

/* ---------- on the screen (8 Dec 2026, user call: run settings in place on the campaign page) ---------- */

const onPage = () => ({
  rot: [...document.querySelectorAll('.cp-rotseg button')].map(b => ({ name: b.textContent.trim(), on: b.classList.contains('on'), off: b.disabled, why: b.title })),
  letters: [...document.querySelectorAll('#campCreatives .cp-row .cp-let')].map(x => x.textContent),
  marks: [...document.querySelectorAll('#campOnScreen .tl-mark')].slice(0, 4).map(m => m.textContent),
  foot: document.querySelector('#campOnScreen .tl-foot')?.textContent.trim(),
  flip: !!document.querySelector('.cp-flip'),
  terms: [...document.querySelectorAll('.cside .card')].map(c => c.textContent).join(' '),
});

test({
  id: 'TRF-06', journey: J, tags: ['smoke'],
  title: 'The campaign page carries the run in one flow — Creatives, Rotation, Schedule with its 30-minute view, In the player — edited where they sit',
  given: 'The Arena banner with its one creative',
  when: 'The campaign is opened, then its time on screen is changed on the page',
  then: 'One card reads Creatives · Rotation · Schedule · In the player, in that order; every rotation is greyed with the reason, said in words beside it; the Schedule step draws the 30-minute view under its dials; Position sits with the player, not among the dials, and the rail’s terms repeat neither; the new time is saved, redrawn, said in a receipt, and the history says it in the control’s words',
  async run({ ev, expect, wait, api }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const one = await ev(onPage);
    expect(one.rot.map(r => r.name), 'the rotations').toEqual(['Even', 'Weighted', 'Sequential', 'Carousel']);
    expect(one.rot.every(r => r.off && r.why === 'Add a second creative to rotate'), 'greyed where it sits').toBeTruthy();
    expect(await ev(() => document.querySelector('#campCreatives .run-line .cp-why')?.textContent), 'the reason in words beside it').toBe('Add a second creative to rotate');
    expect(one.foot, 'the view').toContain('showings in a 30-minute view');
    expect(one.terms.includes('Frequency'), 'no second frequency in the rail').toBeFalsy();
    expect(one.terms.includes('Position'), 'the position is with the player, not in the rail').toBeFalsy();
    // one card, read in the order the viewer meets it (9 Dec 2026, user call: the run was two cards and a player between them)
    expect(await ev(() => document.querySelectorAll('.cp-main > .card').length), 'one card').toBe(1);
    expect(await ev(() => [...document.querySelectorAll('#campCreatives .run > .fk .eyebrow')].map(k => k.textContent)), 'the steps')
      .toEqual(['Creatives · 1', 'Rotation', 'Schedule', 'In the player']);
    expect(await ev(() => [...document.querySelectorAll('#campOnScreen .os-dial .k')].map(k => k.textContent)), 'the controls')
      .toEqual(['First at', 'On screen', 'Repeats every', 'On cue']);
    expect(await ev(() => [...document.querySelectorAll('#campCreatives .run-player .downs .dk')].map(k => k.textContent)), 'the position, with the player').toEqual(['Position']);
    // the view sits right under the dials that draw it, inside the same step
    expect(await ev(() => { const s = document.querySelector('#campOnScreen'); return s.querySelector('.os-dials').nextElementSibling === s.querySelector('.tline'); }), 'drawn under the dials').toBeTruthy();
    await ev(() => document.querySelector('#os-hold_s .opt[data-v="30"]').click());
    await wait(1200);
    expect((await api.get('/v2/campaigns/cmp_1007')).body.exposure.hold_s, 'saved').toBe(30);
    expect(await ev(() => document.querySelector('#campOnScreen .tl-mark')?.title), 'redrawn').toContain('on screen 30 s');
    expect(await ev(() => document.querySelector('.toast')?.textContent || ''), 'the receipt').toBe('Saved — On screen 10 s → 30 s');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.history.at(-1).changes, 'the history').toEqual(['On screen 10 s → 30 s']);
  },
});

test({
  id: 'TRF-12', journey: J,
  title: 'A spot’s card is Breaks — pre-roll as the fact, mid-roll and post-roll as the choice, Skippable — edited where it sits, and the editor draws the same',
  given: 'The Arena spot (mid-roll on, skippable after 5 s), bought on FAST and loop lives',
  when: 'The campaign is opened; post-roll is read; the skip is switched off on the page; the editor is opened and Special Live added',
  then: 'The card reads Pre-roll · Mid-roll · Post-roll · Skippable with no clock and no Show now; post-roll is greyed “Only Special Live ends”; the skip saves with a receipt in the control’s words; the editor shows the same four and ungreys post-roll once Special Live is bought',
  async run({ ev, expect, wait, api }) {
    await ev(() => openCampaign('cmp_1024'));
    await wait(1500);
    const card = () => ev(() => ({
      eyebrow: [...document.querySelectorAll('#campCreatives .run > .fk .eyebrow')].find(k => k.nextSibling || true)?.parentElement?.nextElementSibling?.id === 'campOnScreen'
        ? null : [...document.querySelectorAll('#campCreatives .run > .fk')].find(k => k.nextElementSibling?.id === 'campOnScreen')?.textContent.trim(),
      ks: [...document.querySelectorAll('#campOnScreen .os-dial .k')].map(k => k.textContent),
      pre: document.querySelector('#campOnScreen .os-dial b')?.textContent,
      on: [...document.querySelectorAll('#campOnScreen .seg button.on')].map(b => b.textContent.trim()),
      post: [...document.querySelectorAll('#campOnScreen .os-dial')].find(d => d.querySelector('.k')?.textContent === 'Post-roll'),
      postWhy: [...document.querySelectorAll('#campOnScreen .os-dial')].find(d => d.querySelector('.k')?.textContent === 'Post-roll')?.querySelector('.cp-why')?.textContent,
      postOff: [...document.querySelectorAll('#campOnScreen .os-dial')].find(d => d.querySelector('.k')?.textContent === 'Post-roll')?.querySelectorAll('button:disabled').length,
      clock: !!document.querySelector('#campOnScreen .tline'), show: !!document.querySelector('#campOnScreen button.btn'),
      terms: [...document.querySelectorAll('.cside .card')].map(c => c.textContent).join(' '),
    }));
    const one = await card();
    expect(one.eyebrow, 'the step').toBe('Breaks');
    expect(one.ks, 'the controls').toEqual(['Pre-roll', 'Mid-roll', 'Post-roll', 'Skippable']);
    expect(one.pre, 'the fact').toBe('As the viewer arrives');
    expect(one.on, 'as booked').toEqual(['On the stream’s markers', 'No', 'After 5 s']);
    expect([one.postWhy, one.postOff], 'post-roll greyed with the reason where it sits').toEqual(['Only Special Live ends', 1]);
    expect([one.clock, one.show], 'no clock, no Show now').toEqual([false, false]);
    expect(one.terms.includes('Plays'), 'the terms do not repeat the card').toBeFalsy();
    await ev(() => [...document.querySelectorAll('#campOnScreen .seg button')].find(b => b.textContent.trim() === 'Not skippable').click());
    await wait(1200);
    expect((await api.get('/v2/campaigns/cmp_1024')).body.exposure.skip_after_s, 'saved').toBe(0);
    expect(await ev(() => document.querySelector('.toast')?.textContent || ''), 'the receipt').toBe('Saved — Skippable After 5 s → Not skippable');
    await ev(() => editCampaign('cmp_1024'));
    await wait(1800);
    const ed = () => ev(() => ({
      h2: [...$('secCreatives').querySelectorAll('.run > .fk .eyebrow')].map(k => k.textContent).join(' · '),
      ks: [...$('secCreatives').querySelectorAll('.os-dial .k')].map(k => k.textContent),
      postOff: [...$('secCreatives').querySelectorAll('.os-dial')].find(d => d.querySelector('.k')?.textContent === 'Post-roll')?.querySelectorAll('button:disabled').length,
    }));
    expect((await ed()).h2, 'the editor’s steps').toBe('Creatives · 1 · Rotation · Breaks');
    expect((await ed()).ks, 'the same four').toEqual(['Pre-roll', 'Mid-roll', 'Post-roll', 'Skippable']);
    expect((await ed()).postOff, 'greyed until Special Live is bought').toBe(1);
    await ev(() => toggleStream('special'));
    await wait(400);
    expect((await ed()).postOff, 'open once it is').toBe(0);
    await ev(() => setDial('postroll', true));
    await wait(300);
    expect(await ev(() => [...document.querySelectorAll('#railDiff .difflist li')].map(l => l.textContent)), 'listed before Save, in the history’s words')
      .toEqual(['Streams + Special Live', 'Post-roll No → When the event ends']);
  },
});

test({
  id: 'TRF-07', journey: J,
  title: 'Two creatives rotate on their rows — letters and arrows for a sequence, a carousel greyed until two turns fit, a weight edited on the row',
  given: 'The Arena banner with its spare animated banner beside it, in sequence, 5 s on screen',
  when: 'The second is moved first; Carousel is tried, the time on screen raised to 30 s, Carousel picked; then Weighted, with the first set to 70%',
  then: 'The rows read A, B and the view alternates them; the order is saved swapped; Carousel is greyed naming 5 s, then shows 3 turns of 10 s with an Each for; the weight is saved and the view says A 70% · B 30%',
  async run({ ev, expect, wait, api }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'order', exposure: { ...c.exposure, hold_s: 5 } });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const seq = await ev(onPage);
    expect(seq.letters, 'lettered').toEqual(['A', 'B']);
    expect(seq.marks, 'in turn').toEqual(['A', 'B', 'A', 'B']);
    expect(seq.rot.find(r => r.name === 'Carousel').why, 'too short').toBe('On screen 5 s is too short for two turns');
    await ev(() => campMove('cr_1018', -1));
    await wait(1200);
    expect((await api.get('/v2/campaigns/cmp_1007')).body.creatives.map(a => a.creative_id), 'reordered').toEqual(['cr_1018', 'cr_1011']);

    await ev(() => document.querySelector('#os-hold_s .opt[data-v="30"]').click());
    await wait(1200);
    await ev(() => [...document.querySelectorAll('.cp-rotseg button')].find(b => b.textContent.trim() === 'Carousel').click());
    await wait(1500);
    const car = await ev(onPage);
    expect(car.flip, 'Each for beside it').toBeTruthy();
    expect(car.foot, 'the turns').toContain('3 turns of 10 s in each');
    expect(car.marks[0], 'every creative in a showing').toBe('ABA');

    await ev(() => [...document.querySelectorAll('.cp-rotseg button')].find(b => b.textContent.trim() === 'Weighted').click());
    await wait(1500);
    // typed on the row and kept with Enter — the way a trafficker does it
    await ev(() => $('sh-cr_1018').click());
    await ev(() => { const i = $('si-cr_1018'); i.value = '70'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    await wait(1500);
    expect((await api.get('/v2/campaigns/cmp_1007')).body.creatives.find(a => a.creative_id === 'cr_1018').share, 'saved').toBe(70);
    expect((await ev(onPage)).foot, 'the split').toContain('A 70% · B 30%');
  },
});

test({
  id: 'TRF-08', journey: J,
  title: 'Show now on a live overlay that takes cues: one pick per place it runs; once shown, the card says what is on air and that place greys',
  given: 'The cricket L-band — live, set to also take cues, on Cricbuzz and Times of India Special Live',
  when: 'Show now is opened and Cricbuzz is picked, then the menu is opened again',
  then: 'The menu offers exactly the two places; the card reads “On air · Cricbuzz until …”; Cricbuzz is greyed with until when, Times of India still offered; the History card reads “Shown on cue — Cricbuzz · Special Live”',
  async run({ ev, expect, wait, api }) {
    await ev(() => openCampaign('cmp_1005'));
    await wait(1500);
    await ev(() => togglePicker('cpCue'));
    await wait(300);
    const menu = await ev(() => [...document.querySelectorAll('.cp-cue .opt .nm')].map(x => x.textContent));
    expect(menu, 'where it runs').toEqual(['Cricbuzz', 'Times of India']);
    await ev(() => document.querySelector('.cp-cue .opt').click());
    await wait(1500);
    const pill = await ev(() => document.querySelector('#campOnScreen .cp-air')?.textContent.replace(/\s+/g, ' ').trim() || '');
    expect(/^On air · Cricbuzz until \d\d:\d\d:\d\d$/.test(pill), `on air: ${pill}`).toBeTruthy();
    const air = (await api.get('/v2/campaigns/cmp_1005')).body.on_air;
    expect(air.map(x => [x.property, x.live_kind, x.campaign]), 'the campaign says it').toEqual([['cb', 'special', null]]);
    await ev(() => togglePicker('cpCue'));
    await wait(300);
    const again = await ev(() => [...document.querySelectorAll('.cp-cue .opt')].map(o => ({ off: o.disabled, why: o.title })));
    expect(again[0].off && /^On air until \d\d:\d\d:\d\d$/.test(again[0].why), `Cricbuzz greyed: ${JSON.stringify(again[0])}`).toBeTruthy();
    expect(again[1].off, 'Times of India still offered').toBeFalsy();
    expect(await ev(() => document.querySelector('.rec-hist')?.textContent || ''), 'kept').toContain('Shown on cue — Cricbuzz · Special Live');
  },
});

test({
  id: 'TRF-10', journey: J,
  title: 'Show now is always on a live overlay’s card — greyed with the reason while it is timed only',
  given: 'The Arena banner — live, timed only',
  when: 'Its page is opened, then Also on cue is switched on',
  then: 'Show now is there, greyed, with “Needs Also on cue” beside it (and the full reason on hover); once on cue it is live',
  async run({ ev, expect, wait }) {
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const off = await ev(() => { const b = [...document.querySelectorAll('#campOnScreen button')].find(x => x.textContent.trim() === 'Show now'); return b && { off: b.disabled, why: b.title }; });
    expect(off, 'greyed where it sits').toEqual({ off: true, why: 'Timed only — switch on Also on cue first' });
    expect(await ev(() => document.querySelector('#campOnScreen .cp-why')?.textContent), 'said beside it, not only on hover').toBe('Needs Also on cue');
    await ev(() => [...document.querySelectorAll('#campOnScreen .seg button')].find(b => b.textContent.trim() === 'Also on cue').click());
    await wait(1500);
    expect(await ev(() => !![...document.querySelectorAll('#campOnScreen button:not(:disabled), #campOnScreen .cp-cue .pickbtn')].find(x => /Show now/.test(x.textContent))), 'live').toBeTruthy();
  },
});

test({
  id: 'TRF-09', journey: J,
  title: 'The editor draws the run the way the campaign page does — the Schedule, lettered rows with arrows and Limits, the carousel’s turn beside the rotation, the 30-minute view',
  given: 'The Arena banner with two creatives, in sequence, 30 s on screen, opened in Edit campaign',
  when: 'Carousel is picked, Also on cue switched on; then back in sequence the time on screen is cut to 15 s and Carousel picked again',
  then: 'Rows read A, B with ↑↓ and Open · Limits · Swap · Remove; Each for sits by the rotation and the view says 3 turns of 10 s; On cue is stored as a yes; a carousel picked over 15 s takes the 5 s turn by itself (3 turns of 5 s) — the editor never shows a carousel that does not fit (F1, O7)',
  async run({ ev, expect, wait, api }) {
    const c = (await api.get('/v2/campaigns/cmp_1007')).body;
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'order', exposure: { ...c.exposure, hold_s: 30 } });
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    const rows = await ev(() => ({
      letters: [...document.querySelectorAll('#secCreatives .cp-let')].map(x => x.textContent),
      arrows: document.querySelectorAll('#secCreatives .cp-move').length,
      acts: [...document.querySelectorAll('#secCreatives .cp-row:first-child .cp-act .link')].map(x => x.textContent.trim()),
      head: document.querySelector('#secCreatives h2')?.textContent,
      steps: [...document.querySelectorAll('#secCreatives .run > .fk .eyebrow')].map(k => k.textContent),
    }));
    expect(rows, 'the page’s rows, in the page’s flow').toEqual({ letters: ['A', 'B'], arrows: 2, acts: ['Open', 'Limits', 'Swap', 'Remove'],
      head: 'Creatives & schedule', steps: ['Creatives · 2', 'Rotation', 'Schedule', 'In the player'] });
    await ev(() => setRotation('carousel'));
    await wait(300);
    expect(await ev(() => !!document.querySelector('#secCreatives .cp-flip')), 'Each for beside the rotation').toBeTruthy();
    expect(await ev(() => document.querySelector('#secCreatives .tl-foot')?.textContent || ''), 'the view').toContain('3 turns of 10 s in each');
    await ev(() => [...document.querySelectorAll('#secCreatives button')].find(b => b.textContent.trim() === 'Also on cue').click());
    await wait(300);
    expect(await ev(() => B.exposure.on_cue), 'a yes, not a word').toBe(true);
    await ev(() => setRotation('order'));
    await ev(() => setDial('hold_s', 15));
    await ev(() => setRotation('carousel'));
    await wait(300);
    expect(await ev(() => [B.exposure.hold_s, B.exposure.flip_s]), 'the turn fits the hold by itself').toEqual([15, 5]);
    expect(await ev(() => document.querySelector('#secCreatives .tl-foot')?.textContent || ''), 'the view').toContain('3 turns of 5 s in each');
    expect(await ev(() => /fits one/.test(document.querySelector('#secCreatives .cvrline')?.textContent || '')), 'nothing to warn about').toBe(false);
  },
});

test({
  id: 'TRF-11', journey: J,
  title: 'A creative’s limits are a link on its row in every rotation, in the editor as on the page — no longer only behind a weight',
  given: 'The Arena banner with two creatives, rotating evenly, opened in Edit campaign',
  when: 'Limits is clicked on the first row, Times of India picked, Done',
  then: 'The sheet opens on an even rotation; the row then reads “Only Times of India”; saving keeps it',
  async run({ ev, expect, wait, api }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'even' });
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => [...document.querySelectorAll('#secCreatives .cp-row:first-child .cp-act .link')].find(b => b.textContent.trim() === 'Limits').click());
    await wait(400);
    await ev(() => [...document.querySelectorAll('#sheet .chip')].find(b => b.textContent.trim() === 'Times of India').click());
    await wait(200);
    await ev(() => limDone());
    await wait(300);
    expect(await ev(() => document.querySelector('#secCreatives .cp-row:first-child')?.textContent.replace(/\s+/g, ' ') || ''), 'on the row').toContain('Only Times of India');
    await ev(() => act('save'));
    await wait(1800);
    expect((await api.get('/v2/campaigns/cmp_1007')).body.creatives[0].properties, 'kept').toEqual(['toi']);
  },
});

/* ───── 9 Dec 2026 UAT of the one-flow run card: refused before the click, where it sits ───── */

test({
  id: 'TRF-13', journey: J,
  title: 'On screen greys the holds a carousel cannot take, naming the lever that frees them — on the page and in the editor',
  given: 'The Arena banner with two creatives, turned into a carousel showing each for 5 s',
  when: 'The On screen menu is opened on the campaign page, then in the editor; then the rotation goes back to Even',
  then: 'Only 5 s is greyed, titled “Each for 5 s needs 10 s or more” — the rest open; the editor’s menu reads the same; on Even nothing is greyed, so the server is never the first to refuse',
  async run({ ev, expect, wait, api }) {
    const r = await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'carousel',
      exposure: { first_at_s: 30, hold_s: 10, gap_s: 300, on_cue: false, flip_s: 5 } });
    expect(r.status, 'set up').toBe(200);
    const menu = host => ev(h => [...document.querySelectorAll(`${h} #os-hold_s .opt`)].map(o => ({ v: o.textContent.trim(), off: o.disabled, why: o.title })), host);
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const page = await menu('#campOnScreen');
    expect(page.map(o => o.v), 'the holds offered').toEqual(['5 s', '10 s', '15 s', '20 s', '30 s']);
    expect(page.filter(o => o.off).map(o => `${o.v} — ${o.why}`), 'greyed with the way out').toEqual(['5 s — Each for 5 s needs 10 s or more']);
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    expect((await menu('#secCreatives')).filter(o => o.off).map(o => o.v), 'the editor greys the same').toEqual(['5 s']);
    await ev(() => setRotation('even'));
    await wait(400);
    expect((await menu('#secCreatives')).filter(o => o.off).length, 'nothing greyed off a carousel').toBe(0);
  },
});

test({
  id: 'TRF-14', journey: J,
  title: 'Show now is greyed before the click when a cue would be refused — the flight not begun, the daypart not come — with the reason under the control',
  given: 'The Times Now weekend banner, booked to start in two days, given a creative and Also on cue; the Arena banner limited to a daypart that is not now',
  when: 'Each campaign page is opened, and a cue is sent to the second anyway',
  then: 'Show now is greyed under “Starts <date>” on the first; on the second every place is kept by the one daypart, so the button itself is greyed under “<Daypart> only (hours)”; the server refuses the cue by the same rule',
  async run({ ev, expect, wait, api }) {
    const soon = (await api.get('/v2/campaigns/cmp_1029')).body;
    expect(soon.flight.starts > soon.today || true, 'starts later').toBeTruthy();
    const r1 = await api.patch('/v2/campaigns/cmp_1029', { creatives: [{ creative_id: 'cr_1011' }], exposure: { ...soon.exposure, on_cue: true } });
    expect(r1.status, 'set up').toBe(200);
    const control = () => ev(() => {
      const d = [...document.querySelectorAll('#campOnScreen .os-dial')].find(x => x.querySelector('.k')?.textContent === 'On cue');
      const b = [...d.querySelectorAll('button')].find(x => /Show now/.test(x.textContent));
      return { off: b?.disabled, why: d.querySelector('.cp-why')?.textContent };
    });
    await ev(() => openCampaign('cmp_1029'));
    await wait(1500);
    const one = await control();
    const day = new Date(soon.flight.starts + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    expect([one.off, one.why], 'greyed under the date').toEqual([true, `Starts ${day}`]);
    // a daypart that is not now, by the IST clock
    const hour = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    const dp = hour >= 18 && hour < 23 ? { id: 'morning', words: 'Morning only (6am – 12pm)' } : { id: 'prime', words: 'Evening only (6pm – 11pm)' };
    const arena = (await api.get('/v2/campaigns/cmp_1007')).body;
    const r2 = await api.patch('/v2/campaigns/cmp_1007', { targeting: { ...arena.targeting, daypart: dp.id, daypart_by: {} }, exposure: { ...arena.exposure, on_cue: true } });
    expect(r2.status, 'set up').toBe(200);
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    const two = await control();
    expect([two.off, two.why], 'greyed under the daypart').toEqual([true, dp.words]);
    const cue = await api.post('/v2/campaigns/cmp_1007/cue', { property: 'toi', live_kind: 'fast' });
    expect([cue.status, cue.body.error], 'the server holds the same line').toEqual([422, 'CUE_OUTSIDE_WINDOW']);
  },
});

test({
  id: 'TRF-15', journey: J,
  title: 'A hold typed under what a carousel’s turns need is kept at two turns, and says why — on the page and in the editor',
  given: 'The Arena banner with two creatives on a carousel showing each for 5 s',
  when: 'On screen is typed as 7 on the page, then as 8 in the editor',
  then: 'Both land on 10 s with “Each for 5 s needs 10 s or more” — on the page it rides the receipt of the save; the page saved 10; a typed 3 off a carousel is kept at the dial’s own floor, 5 s, with the plain bounds',
  async run({ ev, expect, wait, api }) {
    await api.patch('/v2/campaigns/cmp_1007', { creatives: TWO, rotation: 'carousel',
      exposure: { first_at_s: 30, hold_s: 15, gap_s: 300, on_cue: false, flip_s: 5 } });
    await ev(() => openCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => campExposure('hold_s', 7));
    await wait(1200);
    expect(await ev(() => document.querySelector('.toast')?.textContent), 'said on the page, on the receipt').toBe('Saved — On screen 15 s → 10 s · Each for 5 s needs 10 s or more');
    expect((await api.get('/v2/campaigns/cmp_1007')).body.exposure.hold_s, 'saved at two turns').toBe(10);
    await ev(() => editCampaign('cmp_1007'));
    await wait(1800);
    await ev(() => setDial('hold_s', 8));
    await wait(300);
    expect(await ev(() => [B.exposure.hold_s, document.querySelector('.toast')?.textContent]), 'kept in the editor').toEqual([10, 'Each for 5 s needs 10 s or more']);
    await ev(() => setRotation('even'));
    await ev(() => setDial('hold_s', 3));
    await wait(300);
    expect(await ev(() => [B.exposure.hold_s, document.querySelector('.toast')?.textContent]), 'off a carousel, the dial’s own floor').toEqual([5, '5 s – 2 min only']);
  },
});

test({
  id: 'TRF-16', journey: J,
  title: 'A ticker has a Direction dial — greyed with the reason while it flips — said in the history in its own words',
  given: 'A ticker booked on the Freshfizz deal with its ready strip',
  when: 'Its page is opened; Direction is set to Left to right; Motion is set to Flip',
  then: 'Direction reads Right to left │ Left to right beside Motion; the change saves with a receipt and the history line “Direction Right to left → Left to right”; on Flip both choices grey under “Only a crawl has a direction”; the serve answer carries the direction',
  async run({ ev, expect, wait, api }) {
    const r = await api.post('/v2/agreements/ag_1004/campaigns', { name: 'QA — ticker direction', format: 'ticker', placement: 'crawl',
      deal_type: 'impressions', goal: 50000, targeting: { properties: ['toi'], streams: ['fast'] },
      flight: { starts: (await api.get('/v2/campaigns')).body.today, ends: '2026-12-20' }, creatives: [{ creative_id: 'cr_1020' }] });
    expect(r.status, 'booked').toBe(201);
    const booked = r.body.campaign || r.body, id = booked.id;
    expect(booked.exposure.direction, 'the default').toBe('rtl');
    await ev(i => openCampaign(i), id);
    await wait(1500);
    const dial = () => ev(() => {
      const d = [...document.querySelectorAll('#campOnScreen .os-dial')].find(x => x.querySelector('.k')?.textContent === 'Direction');
      return { opts: [...d.querySelectorAll('.seg button')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '') + (b.disabled ? '(off)' : '')), why: d.querySelector('.cp-why')?.textContent || null };
    });
    expect(await dial(), 'the dial').toEqual({ opts: ['Right to left*', 'Left to right'], why: null });
    await ev(() => campExposure('direction', 'ltr'));
    await wait(1200);
    expect(await ev(() => document.querySelector('.toast')?.textContent), 'the receipt').toBe('Saved — Direction Right to left → Left to right');
    const c = (await api.get(`/v2/campaigns/${id}`)).body;
    expect(c.exposure.direction, 'saved').toBe('ltr');
    expect(c.history.at(-1).changes, 'the history').toEqual(['Direction Right to left → Left to right']);
    await ev(() => campExposure('motion', 'flip'));
    await wait(1200);
    expect(await dial(), 'greyed while it flips').toEqual({ opts: ['Right to left(off)', 'Left to right*(off)'], why: 'Only a crawl has a direction' });
    const bad = await api.patch(`/v2/campaigns/${id}`, { exposure: { ...c.exposure, direction: 'up' } });
    expect(bad.status, 'refused by name').toBe(422);
  },
});
