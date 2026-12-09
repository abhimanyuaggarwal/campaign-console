/* ═════ filters.spec.js — Looker's filters, everywhere a list is filtered (9 Dec 2026, user call). ═════

   One control for every filter in the console: the field's name over a box that says what it holds; a
   menu that says is or is not, ticks values with how many rows have each, and keeps one with Only. And
   every menu is as wide as what it holds — the dial whose Custom … Set was cut in half started this. */

import { test } from '../harness.js';

const J = 'Filters';

const rowsOf = (ev, list) => ev(l => [...document.querySelectorAll(`#list-${l} tbody tr`)].length, list);

test({
  id: 'FLT-01', journey: J, tags: ['smoke'],
  title: 'A filter takes several values, and its menu counts each one on what the other filters leave',
  given: 'The demo world, the Creatives library',
  when: 'Status is ticked to Needs a fix and Processing, then the Ad type menu is opened',
  then: 'The list is exactly those creatives, the box says both, and Ad type counts add up to the list',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    await ev(() => { togglePicker('f-creatives-status'); fltTick('f-creatives-status', 'needs fix'); fltTick('f-creatives-status', 'processing'); closePickers(); });
    await wait(300);
    const want = await ev(() => S.creatives.filter(c => ['needs fix', 'processing'].includes(c.status)).length);
    expect(want, 'some, not all').toBeBetween(1, 10);
    expect(await rowsOf(ev, 'creatives'), 'the list').toBe(want);
    expect(await ev(() => $('f-creatives-status').querySelector('.lbl').textContent), 'the box').toBe('Needs a fix, Processing');
    await ev(() => togglePicker('f-creatives-format')); await wait(300);
    const counts = await ev(() => [...document.querySelectorAll('#f-creatives-format .fopt .kd')].map(k => Number(k.textContent || 0)));
    expect(counts.reduce((a, b) => a + b, 0), 'counts add up to the list').toBe(want);
    expect(await ev(() => document.querySelector('#f-creatives-format .fany .kd').textContent), 'Any value counts the list').toBe(String(want));
  },
});

test({
  id: 'FLT-02', journey: J,
  title: '"is not" leaves the ticked values out, and the box says so in front',
  given: 'The demo world, the Creatives library',
  when: 'Ad type is switched to is not and L-band is ticked',
  then: 'No L-band is listed, every other creative is, and the box reads "is not L-band"',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    await ev(() => { togglePicker('f-creatives-format'); fltOp('f-creatives-format', 'not'); fltTick('f-creatives-format', 'lband'); closePickers(); });
    await wait(300);
    const [shown, want] = await ev(() => [
      FL.creatives.format, S.creatives.filter(c => c.status !== 'archived' && c.format !== 'lband').length]);
    expect(shown, 'held as is not').toEqual({ op: 'not', vals: ['lband'] });
    expect(await ev(() => $('count-creatives').textContent), 'the rest').toBe(`${want} of ${await ev(() => S.creatives.filter(c => c.status !== 'archived').length)}`);
    expect(await ev(() => $('f-creatives-format').querySelector('.lbl').textContent.replace(/\s+/g, ' ')), 'the box').toBe('is not L-band');
  },
});

test({
  id: 'FLT-03', journey: J,
  title: 'Only keeps one value, Any value clears it, and the ✕ on a box clears just that filter',
  given: 'The demo world, the Deals listing',
  when: 'Two statuses are ticked, then Only is pressed on Live, then the ✕ on the box',
  then: 'Only leaves Live alone; the ✕ puts the box back to Any value and the full list returns',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(500);
    const all = await rowsOf(ev, 'deals');
    await ev(() => { togglePicker('f-deals-status'); fltTick('f-deals-status', 'draft'); fltTick('f-deals-status', 'live'); });
    await wait(200);
    await ev(() => document.querySelector('#f-deals-status .opt[data-v="live"] + .fonly').click());
    await wait(200);
    expect(await ev(() => FL.deals.status.vals), 'Only').toEqual(['live']);
    expect(await ev(() => !!document.querySelector('#f-deals-status').closest('.fchip').classList.contains('on')), 'lit').toBeTruthy();
    await ev(() => { closePickers(); document.querySelector('#f-deals-status').closest('.fchip').querySelector('.fx').click(); });
    await wait(300);
    expect(await ev(() => $('f-deals-status').querySelector('.lbl').textContent), 'back to').toBe('Any value');
    expect(await rowsOf(ev, 'deals'), 'the whole list').toBe(all);
  },
});

test({
  id: 'FLT-04', journey: J, tags: ['smoke'],
  title: 'The Campaigns room is filtered by advertiser, deal and ad type, and the tab counts follow',
  given: 'The demo world, the Campaigns room',
  when: 'Advertiser is set to Freshfizz',
  then: 'Only Freshfizz campaigns are listed and every tab counts only them',
  async run({ ev, expect, wait }) {
    await ev(() => go('campaigns')); await wait(800);
    expect(await ev(() => [...document.querySelectorAll('.tbar .flab label')].map(l => l.textContent)), 'the filters')
      .toEqual(['Advertiser', 'Deal', 'Ad type']);
    await ev(() => setFilter('book', 'adv', { op: 'is', vals: ['Freshfizz'] }));
    await wait(300);
    const [tabs, want] = await ev(() => [
      BOOK_TABS.map(t => Number($(`rc-${t.id}`).textContent || 0)).reduce((a, b) => a + b, 0),
      BOOK.rows.filter(c => c.advertiser === 'Freshfizz').map(c => BOOK_TABS.filter(t => t.has(c)).length).reduce((a, b) => a + b, 0)]);
    expect(tabs, 'tab counts are Freshfizz only').toBe(want);
    const advs = await ev(() => [...document.querySelectorAll('#list-book tbody .smallnote.ell')].map(n => n.textContent.split(' · ')[0]));
    expect(advs.every(a => a === 'Freshfizz'), `rows: ${advs.join(', ')}`).toBeTruthy();
  },
});

test({
  id: 'FLT-05', journey: J,
  title: 'Clear all puts the whole bar back in place — search, every filter and the dates',
  given: 'The Creatives library with a search, two filters and a period set',
  when: 'Clear all is pressed',
  then: 'The search box is empty, every box says Any value or Any time, Clear all hides and the full list returns',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    const all = await ev(() => $('count-creatives').textContent);
    await ev(() => { $('q-creatives').value = 'arena'; setFilter('creatives', 'q', 'arena'); setFilter('creatives', 'format', 'band');
      setFilter('creatives', 'lang', 'en'); setDatePreset('creatives', 'd30'); });
    await wait(300);
    expect(await ev(() => $('d-creatives').querySelector('.lbl').textContent), 'the period said').toBe('Last 30 days');
    await ev(() => $('clear-creatives').click());
    await wait(300);
    const bar = await ev(() => ({
      q: $('q-creatives').value,
      boxes: [...document.querySelectorAll('.tbar .fbox .lbl')].map(l => l.textContent),
      clear: $('clear-creatives').hidden, lit: document.querySelectorAll('.tbar .fchip.on').length,
    }));
    expect(bar.q, 'search emptied').toBe('');
    expect(bar.boxes, 'every box').toEqual(['Any value', 'Any value', 'Any value', 'Any value', 'Any value', 'Any time']);
    expect([bar.clear, bar.lit], 'nothing lit, Clear all gone').toEqual([true, 0]);
    expect(await ev(() => $('count-creatives').textContent), 'the whole list').toBe(all);
  },
});

test({
  id: 'FLT-06', journey: J, tags: ['smoke'],
  title: 'The date filter is one menu: named periods down the left, the one calendar beside them',
  given: 'The Deals listing',
  when: 'Flight is opened, Running now is picked, then the menu is opened again',
  then: 'The calendar and the periods share the menu; nothing is marked on the calendar until a range is picked; Running now is lit',
  async run({ ev, expect, wait }) {
    await ev(() => go('agreements')); await wait(500);
    await ev(() => togglePicker('d-deals')); await wait(300);
    const first = await ev(() => ({
      rail: [...document.querySelectorAll('#d-deals .drail .opt')].map(o => o.textContent.trim()),
      cal: !!document.querySelector('#d-deals .plist .calgrid'),
      marked: document.querySelectorAll('#d-deals .calgrid .edge').length,
      foot: document.querySelector('#d-deals .calfoot').textContent.trim(),
    }));
    expect(first.rail, 'periods').toEqual(['Any time', 'Running now', 'Upcoming', 'Ended', 'Custom range']);
    expect([first.cal, first.marked, first.foot], 'calendar beside, nothing marked').toEqual([true, 0, 'Pick the first day']);
    await ev(() => [...document.querySelectorAll('#d-deals .drail .opt')].find(o => o.textContent.trim() === 'Running now').click());
    await wait(300);
    expect(await ev(() => $('d-deals').querySelector('.lbl').textContent), 'the box').toBe('Running now');
    await ev(() => togglePicker('d-deals')); await wait(300);
    expect(await ev(() => document.querySelector('#d-deals .drail .opt.on').textContent.trim()), 'lit').toBe('Running now');
  },
});

test({
  id: 'FLT-07', journey: J,
  title: 'A report filter is the same control, and "is not" chosen first is kept, run and saved as { not }',
  given: 'A saved report by property',
  when: 'A Property filter is added, is not is chosen before any value, then Times of India is ticked and the report is run',
  then: 'The menu opens by itself, the box reads "is not Times of India", the query holds { not: [toi] } and Times of India is gone from the rows',
  async run({ ev, expect, wait }) {
    await ev(() => openSavedById('rep_1010')); await wait(1500);
    await ev(() => addFilter('property')); await wait(800);
    expect(await ev(() => PICKERS.pkF_property?.open), 'opens on its values').toBeTruthy();
    await ev(() => { fltOp('pkF_property', 'not'); fltTick('pkF_property', 'toi'); });
    await wait(200);
    expect(await ev(() => RP.q.filters.property), 'held').toEqual({ not: ['toi'] });
    expect(await ev(() => $('pkF_property').querySelector('.lbl').textContent.replace(/\s+/g, ' ')), 'the box').toBe('is not Times of India');
    expect(await ev(() => $('repRun').textContent.trim()), 'staged').toBe('Run report');
    await ev(() => { closePickers(); return runReport(); });
    await wait(800);
    expect(await ev(() => RP.result.rows.some(r => r.keys[0] === 'Times of India')), 'left out').toBeFalsy();
    expect(await ev(() => RP.result.rows.length), 'the rest stay').toBeAtLeast(3);
  },
});

test({
  id: 'FLT-08', journey: J, tags: ['smoke'],
  title: 'Every menu is as wide as what it holds — a dial keeps its Custom … Set, a select keeps its notes',
  given: 'A live L-band (cmp_1005) and the deal sheet',
  when: 'The On screen dial is opened, then the deal sheet’s Payment terms',
  then: 'Nothing in either menu runs past its edge, and no note is cut short',
  async run({ ev, expect, wait }) {
    const spill = id => ev(id => {
      const p = document.getElementById(id).querySelector('.pickpanel'), pr = p.getBoundingClientRect();
      const out = [...p.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > pr.right + 1; });
      const cut = [...p.querySelectorAll('.kd, .nm')].filter(e => e.scrollWidth > e.clientWidth + 1);
      return { out: out.map(e => e.textContent.trim().slice(0, 30)), cut: cut.map(e => e.textContent.trim()) };
    }, id);
    await ev(() => openCampaign('cmp_1005')); await wait(1200);
    await ev(() => togglePicker('os-hold_s')); await wait(400);
    expect(await spill('os-hold_s'), 'the dial').toEqual({ out: [], cut: [] });
    expect(await ev(() => !!document.querySelector('#os-hold_s .custom button')), 'Set is there').toBeTruthy();
    await ev(() => { closePickers(); editAgreement('ag_1006'); }); await wait(900);
    await ev(() => togglePicker('agTerms')); await wait(400);
    expect(await spill('agTerms'), 'payment terms').toEqual({ out: [], cut: [] });
  },
});

test({
  id: 'FLT-09', journey: J,
  title: 'The count and its pager stay together at the right, however full the bar gets',
  given: 'The demo world, the Creatives library (15, so it pages)',
  when: 'Status is set to is not Archived, Ended, Processing and all three advertisers are ticked, so the bar wraps',
  then: 'The pager sits on the count’s line, after it, against the bar’s right edge — never alone at the left',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    await ev(() => {
      setFilter('creatives', 'status', { op: 'not', vals: ['archived', 'ended', 'processing'] });
      const advs = fieldOptions('creatives', LIST.creatives.fields.find(f => f.k === 'adv')).map(o => o.value);
      setFilter('creatives', 'adv', { op: 'is', vals: advs.slice(0, 3) });
    });
    await wait(300);
    const at = await ev(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(), bar = document.querySelector('.tbar').getBoundingClientRect();
      const c = r('count-creatives'), p = r('pager-creatives');
      return { pager: !document.getElementById('pager-creatives').hidden, sameLine: Math.abs(c.top - p.top) < 2, after: p.left > c.right, right: Math.round(bar.right - p.right) };
    });
    expect(at, 'count then pager, right-aligned').toEqual({ pager: true, sameLine: true, after: true, right: 0 });
  },
});

test({
  id: 'FLT-10', journey: J, tags: ['a11y'],
  title: 'Each box tells a screen reader its field and what it holds, not just the name over it',
  given: 'The demo world, the Creatives library',
  when: 'Status is set to is not Ready, and Added to Last 7 days',
  then: 'The boxes are named "Status: is not Ready" and "Added: Last 7 days"; an untouched one, "Ad type: Any value"',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    const name = id => ev(id => document.getElementById(id).getAttribute('aria-label'), id);
    expect(await name('fb-f-creatives-status'), 'at rest').toBe('Status: Any value');
    expect(await name('fb-d-creatives'), 'the date at rest').toBe('Added: Any time');
    await ev(() => { setFilter('creatives', 'status', { op: 'not', vals: ['ready'] }); setDatePreset('creatives', 'd7'); });
    await wait(300);
    expect(await name('fb-f-creatives-status'), 'set').toBe('Status: is not Ready');
    expect(await name('fb-d-creatives'), 'the date set').toBe('Added: Last 7 days');
    expect(await name('fb-f-creatives-format'), 'untouched').toBe('Ad type: Any value');
  },
});

test({
  id: 'FLT-11', journey: J,
  title: 'Added’s calendar stops at today; a flight’s runs on into the future',
  given: 'The demo world',
  when: 'The Added menu is opened on Creatives, then the Flight menu on Deals',
  then: 'No day after today can be picked for Added; days after today can be for Flight',
  async run({ ev, expect, wait }) {
    const later = id => ev(id => [...document.querySelectorAll(`#${id} .calgrid button:not([disabled])`)]
      .filter(b => (b.getAttribute('onclick') || '').match(/'(\d{4}-\d\d-\d\d)'\)/)?.[1] > today()).length, id);
    await ev(() => go('creatives')); await wait(500);
    await ev(() => togglePicker('d-creatives')); await wait(300);
    expect(await later('d-creatives'), 'Added').toBe(0);
    await ev(() => { closePickers(); go('agreements'); }); await wait(500);
    await ev(() => togglePicker('d-deals')); await wait(300);
    expect(await later('d-deals'), 'Flight').toBeAtLeast(1);
  },
});

test({
  id: 'FLT-12', journey: J, tags: ['a11y'],
  title: 'A date menu opens on the period in force, so the arrows walk the periods at once',
  given: 'The demo world, the Creatives library',
  when: 'Added is opened at rest, then again after Last 7 days is chosen',
  then: 'Focus lands on Any time, then on Last 7 days — not on the calendar’s first day',
  async run({ ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    const focused = () => ev(() => document.activeElement?.textContent.trim());
    await ev(() => togglePicker('d-creatives')); await wait(300);
    expect(await focused(), 'at rest').toBe('Any time');
    await ev(() => setDatePreset('creatives', 'd7')); await wait(200);
    await ev(() => togglePicker('d-creatives')); await wait(300);
    expect(await focused(), 'a period set').toBe('Last 7 days');
  },
});

test({
  id: 'FLT-13', journey: J, tags: ['smoke'],
  title: 'Filters ride in the address: a change rewrites it in place, and a reload or a pasted link opens the list as it was',
  given: 'The demo world, the Creatives library',
  when: 'Status is ticked, Ad type set to is not L-band, Last 30 days chosen and "arena" searched; the page is reloaded; then a Deals link is pasted',
  then: 'The address reads #creatives?q=arena&status=needs+fix&format!=lband&added=d30 with no new Back step; reload keeps every box and the count; the pasted link opens Deals filtered and ignores what Deals has no filter for',
  async run({ page, ev, expect, wait }) {
    await ev(() => go('creatives')); await wait(500);
    const steps = await ev(() => history.length);
    await ev(() => {
      fltTick('f-creatives-status', 'needs fix');
      fltOp('f-creatives-format', 'not'); fltTick('f-creatives-format', 'lband');
      setDatePreset('creatives', 'd30');
      $('q-creatives').value = 'arena'; setFilter('creatives', 'q', 'arena');
    });
    await wait(300);
    const at = '#creatives?q=arena&status=needs+fix&format!=lband&added=d30';
    expect(await ev(() => location.hash), 'the address').toBe(at);
    expect(await ev(() => history.length), 'no Back step per filter').toBe(steps);
    const seen = () => ev(() => [$('count-creatives').textContent, $('q-creatives').value,
      ...['f-creatives-status', 'f-creatives-format', 'd-creatives'].map(id => $(id).querySelector('.lbl').textContent.replace(/\s+/g, ' ').trim())]);
    const before = await seen();
    expect(before.slice(1), 'the boxes').toEqual(['arena', 'Needs a fix', 'is not L-band', 'Last 30 days']);
    await page.reload({ waitUntil: 'networkidle2' }); await wait(1200);
    expect(await seen(), 'after reload').toEqual(before);
    expect(await ev(() => location.hash), 'the address after reload').toBe(at);
    await ev(() => { location.hash = '#deals?status!=cancelled,complete&flight=now&lang=hi'; }); await wait(900);
    const want = await ev(() => S.agreements.filter(a => !['cancelled', 'complete'].includes(a.status) && a.starts <= today() && a.ends >= today()).length);
    expect(await ev(() => [S.view, $('f-deals-status').querySelector('.lbl').textContent.replace(/\s+/g, ' ').trim(),
      $('d-deals').querySelector('.lbl').textContent, document.querySelectorAll('#list-deals tbody tr').length]), 'Deals as linked')
      .toEqual(['agreements', 'is not Cancelled, Complete', 'Running now', want]);
    expect(await ev(() => location.hash), 'what Deals cannot filter is dropped').toBe('#deals?status!=cancelled,complete&flight=now');
  },
});

test({
  id: 'FLT-14', journey: J,
  title: 'The Campaigns room’s tab is part of its address, so a link to the Live tab opens on Live',
  given: 'The demo world, the Campaigns room',
  when: 'The Live tab is opened and Advertiser set to Maruti Suzuki; the page is reloaded; then the first tab, then Back',
  then: 'The address is #campaigns/live?adv=Maruti+Suzuki and survives the reload; the first tab drops the tab from it; Back returns to Live',
  async run({ page, ev, expect, wait }) {
    await ev(() => go('campaigns')); await wait(800);
    await ev(() => { bookTab('live'); fltTick('f-book-adv', 'Maruti Suzuki'); }); await wait(300);
    expect(await ev(() => location.hash), 'the address').toBe('#campaigns/live?adv=Maruti+Suzuki');
    const n = await ev(() => $('count-book').textContent);
    await page.reload({ waitUntil: 'networkidle2' }); await wait(1300);
    expect(await ev(() => [BOOK.tab, $('rtab-live').classList.contains('on'), $('count-book').textContent]), 'after reload').toEqual(['live', true, n]);
    await ev(() => bookTab('attention')); await wait(300);
    expect(await ev(() => location.hash), 'the first tab').toBe('#campaigns?adv=Maruti+Suzuki');
    await page.goBack(); await wait(900);
    expect(await ev(() => [BOOK.tab, location.hash]), 'Back').toEqual(['live', '#campaigns/live?adv=Maruti+Suzuki']);
  },
});

test({
  id: 'FLT-15', journey: J,
  title: 'Each deal’s campaign list opens unfiltered; Back, or the same deal again, finds the filter it was left with',
  given: 'The demo world, with two drafts added to Freshfizz’s deal so it too has a filter bar',
  when: 'Arena’s campaigns are filtered to Live, Freshfizz’s deal is opened from Deals, then Back twice; then a campaign is opened and its deal again',
  then: 'Freshfizz’s list is unfiltered at its full count; Back lands on #deal/ag_1006?status=live with Live in the box; the same deal opened again keeps Live',
  async run({ api, page, ev, expect, wait }) {
    for (const n of [1, 2]) {
      const r = await api.post('/v2/agreements/ag_1004/campaigns', { draft: true, name: `QA draft ${n}`, format: 'band',
        deal_type: 'impressions', goal: 50000, placement: 'over', targeting: { properties: ['toi'], streams: ['loop'] }, creatives: [] });
      expect(r.ok, `draft ${n}`).toBe(true);
    }
    await ev(() => go('agreement', { id: 'ag_1006' })); await wait(900);
    await ev(() => fltTick('f-campaigns-status', 'live')); await wait(300);
    expect(await ev(() => location.hash), 'Arena filtered').toBe('#deal/ag_1006?status=live');
    const live = await ev(() => $('count-campaigns').textContent);
    await ev(() => go('agreements')); await wait(500);
    await ev(() => go('agreement', { id: 'ag_1004' })); await wait(900);
    expect(await ev(() => [location.hash, $('count-campaigns').textContent, $('f-campaigns-status').querySelector('.lbl').textContent.trim()]),
      'Freshfizz opens fresh').toEqual(['#deal/ag_1004', '4 campaigns', 'Any value']);
    await page.goBack(); await wait(600); await page.goBack(); await wait(1000);
    expect(await ev(() => [location.hash, $('count-campaigns').textContent, $('f-campaigns-status').querySelector('.lbl').textContent.trim()]),
      'Back to Arena').toEqual(['#deal/ag_1006?status=live', live, 'Live']);
    await ev(() => document.querySelector('#list-campaigns tbody tr').click()); await wait(900);
    await ev(() => go('agreement', { id: 'ag_1006' })); await wait(900);
    expect(await ev(() => [location.hash, $('f-campaigns-status').querySelector('.lbl').textContent.trim()]), 'the same deal again')
      .toEqual(['#deal/ag_1006?status=live', 'Live']);
  },
});
