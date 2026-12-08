/* ═════ soon-ui.spec.js — the 8 Dec 2026 UAT's "Soon" findings, on screen. ═════

   Each case is one or two findings in docs/UAT-2026-12-08.md (S1–S15) held in the browser: what the
   delivery card says beyond impressions, the columns a report offers, what the Campaigns room flags,
   one way of drawing a status, a form that chooses nothing for you, and a console that still fits at
   1024 px and at 200% zoom.                                                                         */

import { test } from '../harness.js';

const J = 'Soon — on screen';
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const fmt = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const facts = ev => ev(() => Object.fromEntries([...document.querySelectorAll('#delivBox .dfacts > div')]
  .map(d => [d.querySelector('.dk').textContent, d.querySelector('.dv').textContent.replace(/\s+/g, ' ').trim()])));

test({
  id: 'SUI-01', journey: J, tags: ['smoke'],
  title: 'A spot’s delivery card says how many were watched to the end, its taps, and when it was counted',
  given: 'The Arena spot before the news, whose creative opens a website',
  when: 'Its page is opened',
  then: 'Watched to the end and Taps sit under the bar with their rates; the foot says Counted to today; today’s bar is pale and marked so far',
  async run({ api, ev, expect, wait }) {
    const d = (await api.get('/v2/campaigns/cmp_1024/delivery')).body;
    await ev(() => openCampaign('cmp_1024'));
    await wait(1500);
    const f = await facts(ev);
    expect(f['Watched to the end'], 'watched to the end').toContain(`${Math.round((d.completes / d.delivered) * 100)}%`);
    expect(f.Taps, 'taps and CTR').toContain('% CTR');
    expect(await ev(() => document.querySelector('#delivBox .counted')?.textContent), 'counted to').toContain(`Counted to ${fmt(day(0))}, `);
    expect(await ev(() => !!document.querySelector('#delivBox rect.so-far') && document.querySelector('#delivBox .sofar')?.textContent),
      'today is so far').toBe('so far');
  },
});

test({
  id: 'SUI-02', journey: J, tags: ['smoke'],
  title: 'Behind is followed by what it needs a day and what it has been averaging',
  given: 'The Arena banner on NBT Live, behind',
  when: 'Its page is opened',
  then: 'Needs a day and Averaging sit under the bar, in exact figures',
  async run({ api, ev, expect, wait }) {
    const p = (await api.get('/v2/campaigns/cmp_1027/delivery')).body.pace;
    await ev(() => openCampaign('cmp_1027'));
    await wait(1500);
    const f = await facts(ev);
    expect(f['Needs a day'], 'needs').toBe(p.need_per_day.toLocaleString('en-IN'));
    expect(f.Averaging, 'averaging').toBe(p.per_day.toLocaleString('en-IN'));
  },
});

test({
  id: 'SUI-03', journey: J,
  title: 'A report offers Completed and Taps as counted, Completion rate and CTR as derived, and says when it was counted',
  given: 'A new report',
  when: 'The columns are read, Completion rate and CTR are switched on, and it is run',
  then: 'No column says Views; the rates read as percentages; the foot says Counted by Slike to today',
  async run({ ev, expect, wait }) {
    await ev(() => { go('reporting'); newReport(); });
    await wait(1500);
    const cols = await ev(() => [...document.querySelectorAll('.qmet')]
      .map(b => `${b.firstChild.textContent.trim()} ${b.querySelector('i').textContent}`));
    expect(cols, 'the columns').toEqual(['Impressions counted', 'Completed counted', 'Completion rate derived', 'Taps counted', 'CTR derived']);
    await ev(() => { toggleMet('completion_rate'); toggleMet('ctr'); runReport(); });
    await wait(1500);
    const total = await ev(() => [...document.querySelectorAll('.qresult tfoot td')].map(td => td.textContent.trim()));
    expect(total.slice(-2).every(v => /^\d+\.\d+%$/.test(v)), `rates: ${total}`).toBeTruthy();
    expect(total.at(-1), 'CTR to two places').toBe(total.at(-1).replace(/^(\d+\.\d\d)%$/, '$1%'));
    expect(await ev(() => document.querySelector('#repResult + .smallnote, .qresult ~ .smallnote, #repResult .smallnote')?.textContent),
      'counted to').toContain(`Counted by Slike to ${fmt(day(0))}, `);
  },
});

test({
  id: 'SUI-04', journey: J, tags: ['smoke'],
  title: 'Needs attention keeps a paused campaign that owes impressions, and flags an oversold one',
  given: 'The Arena banner on NBT Live paused, and a banner booked far past what its zone offers',
  when: 'The Campaigns room opens on Needs attention',
  then: 'One row reads Paused — since today, what it owes — and the other Oversold — owed next to ≈ free',
  async run({ api, ev, expect, wait }) {
    await api.post('/v2/campaigns/cmp_1027/pause');
    await api.post('/v2/agreements/ag_1006/campaigns', { name: 'QA — too big', format: 'band', placement: 'over',
      deal_type: 'impressions', goal: 5000000, targeting: { properties: ['toi'], streams: ['fast'] },
      flight: { starts: day(1), ends: day(6) }, creatives: [{ creative_id: 'cr_1011' }] });
    await ev(() => { BOOK.tab = 'attention'; go('campaigns'); });
    await wait(1200);
    const rows = await ev(() => Object.fromEntries([...document.querySelectorAll('#list-book tbody tr')]
      .map(tr => [tr.querySelector('td b').textContent, tr.querySelector('.attn')?.innerText.replace(/\s+/g, ' ').trim() || ''])));
    expect(rows['Arena banner — NBT Live'], 'paused').toContain(`Paused Since ${fmt(day(0))} · owes`);
    expect(rows['QA — too big'], 'oversold').toContain('Oversold 50L owed · ~');
  },
});

test({
  id: 'SUI-05', journey: J,
  title: 'New deal chooses no advertiser for you and copies no deal’s name',
  given: 'The Deals room',
  when: 'New deal is opened and Create deal is pressed with a name but no advertiser',
  then: 'The advertiser reads Choose…, no field’s placeholder is an existing deal’s name or PO, and it asks for the advertiser',
  async run({ ev, expect, wait }) {
    await ev(() => { go('agreements'); newAgreement(); });
    await wait(600);
    expect(await ev(() => [selValue('agAdv'), document.querySelector('#pk-agAdv .lbl, [data-picker="agAdv"] .lbl')?.textContent
      || [...document.querySelectorAll('.sheet .pickbtn .lbl')][0]?.textContent]), 'nobody chosen').toEqual(['', 'Choose…']);
    const taken = await ev(() => S.agreements.flatMap(a => [a.name, a.po_number]).filter(Boolean));
    const holders = await ev(() => [...document.querySelectorAll('.sheet input')].map(i => i.placeholder).filter(Boolean));
    expect(holders.filter(h => taken.includes(h)), 'no placeholder is a real deal').toEqual([]);
    await ev(() => { $('agName').value = 'QA deal'; saveAgreement(); });
    await wait(300);
    expect(await ev(() => $('agErr').textContent), 'asks').toBe('Choose the advertiser');
  },
});

test({
  id: 'SUI-06', journey: J,
  title: 'Every status is a dot and a word — paused, not placed and no creative included',
  given: 'The Arena deal’s campaigns, one of them paused',
  when: 'The deal page and a not-placed campaign’s page are opened',
  then: 'Each status carries its dot and no filled badge, in the table and in the page head',
  async run({ api, ev, expect, wait }) {
    await api.post('/v2/campaigns/cmp_1027/pause');
    await ev(() => go('agreement', { id: 'ag_1006' }));
    await wait(1200);
    const look = () => ev(() => [...document.querySelectorAll('#main .pill')].map(p => {
      const cs = getComputedStyle(p);
      return { word: p.textContent.trim(), dot: !!p.querySelector('.dot') && getComputedStyle(p.querySelector('.dot')).display !== 'none',
        filled: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.borderTopWidth !== '0px' };
    }));
    const table = await look();
    for (const w of ['Paused', 'No creative', 'Not placed']) {
      const p = table.find(x => x.word === w);
      expect(p && p.dot && !p.filled, `${w}: ${JSON.stringify(p)}`).toBeTruthy();
    }
    await ev(() => openCampaign('cmp_1028'));
    await wait(1200);
    const head = (await look()).find(x => x.word === 'Not placed');
    expect(head && head.dot && !head.filled, `in the head: ${JSON.stringify(head)}`).toBeTruthy();
  },
});

test({
  id: 'SUI-07', journey: J, tags: ['smoke'],
  title: 'At 1024 px and at 200% zoom nothing falls off the page',
  given: 'The console at 1024×768, then at 720×450 (a 1440 screen at 200%)',
  when: 'Creatives, the editor with an evening daypart, the Campaigns room and a deal are opened',
  then: 'At 1024 the Creatives status column is whole and every daypart fits its card; at 720 no page scrolls sideways and the profile menu and Add creative are on screen',
  async run({ page, ev, expect, wait }) {
    const inView = sel => ev(s => [...document.querySelectorAll(s)].every(el => {
      const r = el.getBoundingClientRect(); return r.right <= document.documentElement.clientWidth + 1 && r.left >= -1;
    }), sel);
    try {
      await page.setViewport({ width: 1024, height: 768 });
      await ev(() => go('creatives'));
      await wait(900);
      expect(await ev(() => { const c = $('list-creatives'); return c.scrollWidth <= c.clientWidth + 1; }), 'the table fits its card').toBeTruthy();
      expect(await inView('#list-creatives td:last-child .pill'), 'status whole').toBeTruthy();
      await ev(() => editCampaign('cmp_1007'));
      await wait(1500);
      await ev(() => setDaypartFor('fast', 'prime'));
      await wait(400);
      expect(await ev(() => [...document.querySelectorAll('.vday .seg button')].every(b => {
        const card = b.closest('.vday').parentElement.getBoundingClientRect(), r = b.getBoundingClientRect();
        return r.right <= card.right + 1 && b.scrollWidth <= b.clientWidth + 1;
      })), 'every daypart fits, Late night included').toBeTruthy();
      await ev(() => { B.left = true; go('campaigns'); });
      await page.setViewport({ width: 720, height: 450 });
      for (const open of [() => go('campaigns'), () => go('creatives'), () => go('agreement', { id: 'ag_1006' }), () => openCampaign('cmp_1007')]) {
        await ev(open);
        await wait(1000);
        const w = await ev(() => [document.scrollingElement.scrollWidth, document.documentElement.clientWidth, S.view]);
        expect(w[0] <= w[1], `${w[2]} does not scroll sideways (${w[0]} > ${w[1]})`).toBeTruthy();
        expect(await inView('.me-btn'), `${w[2]}: the profile menu`).toBeTruthy();
      }
      await ev(() => { BOOK.tab = 'attention'; go('campaigns'); });
      await wait(800);
      expect(await inView('#list-book .attact'), 'Add creative on screen').toBeTruthy();
    } finally {
      await page.setViewport({ width: 1440, height: 900 });
    }
  },
});

test({
  id: 'SUI-08', journey: J,
  title: 'A field reached with Shift+Tab is never hidden under the sticky head',
  given: 'The Arena banner in the editor, scrolled so its Name sits under the head',
  when: 'Shift+Tab moves back into Name',
  then: 'Name is scrolled clear of the head',
  async run({ page, ev, expect, wait }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => {
      const head = document.querySelector('.ehead').getBoundingClientRect().bottom;
      window.scrollBy(0, $('bName').getBoundingClientRect().top - head + 20);
      const all = [...document.querySelectorAll('#main input, #main button, #main [tabindex]')].filter(el => !el.disabled && el.offsetParent);
      all[all.indexOf($('bName')) + 1].focus({ preventScroll: true });
    });
    await wait(200);
    expect(await ev(() => { const r = $('bName').getBoundingClientRect(); return r.top < document.querySelector('.ehead').getBoundingClientRect().bottom; }),
      'hidden before').toBeTruthy();
    await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
    await wait(400);
    expect(await ev(() => document.activeElement?.id), 'on Name').toBe('bName');
    expect(await ev(() => $('bName').getBoundingClientRect().top >= document.querySelector('.ehead').getBoundingClientRect().bottom), 'clear of the head').toBeTruthy();
  },
});

test({
  id: 'SUI-09', journey: J,
  title: 'A long name shows whole on hover where it is cut, and a name field counts down to its limit',
  given: 'The Arena deal renamed to 110 characters',
  when: 'Its page head is hovered, the New campaign deal list is opened and hovered, and a campaign name is typed to 70 characters',
  then: 'Both carry the whole name as their title; the field shows 70/80',
  async run({ api, page, ev, expect, wait }) {
    const long = 'Arena — year-end push across news, business and regional live streams for the December quarter 2026 — phase two';
    await api.patch('/v2/agreements/ag_1006', { name: long });
    await ev(async () => { await refresh(); go('agreement', { id: 'ag_1006' }); });
    await wait(1200);
    await page.setViewport({ width: 1024, height: 768 });
    try {
      await wait(300);
      await page.hover('.ehead h1');
      expect(await ev(() => document.querySelector('.ehead h1').title), 'the head').toBe(long);
      await ev(() => go('campaigns'));
      await wait(1000);
      await ev(() => document.querySelector('.newcamp .pickbtn').click());
      await wait(300);
      const nm = await ev(t => [...document.querySelectorAll('.newcamp .opt .nm')].findIndex(n => n.textContent === t), long);
      await page.hover(`.newcamp .opt:nth-of-type(${nm + 1}) .nm`);
      expect(await ev(i => document.querySelectorAll('.newcamp .opt .nm')[i].title, nm), 'the deal list').toBe(long);
    } finally { await page.setViewport({ width: 1440, height: 900 }); }
    await ev(() => editCampaign('cmp_1007'));
    await wait(1500);
    await page.click('#bName', { clickCount: 3 });
    await page.keyboard.type('x'.repeat(70));
    expect(await ev(() => $('bName').nextElementSibling?.textContent), 'counts').toBe('70/80');
  },
});
