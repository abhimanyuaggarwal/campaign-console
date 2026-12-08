/* ═════ pilot-ui.spec.js — the 8 Dec 2026 UAT's before-pilot findings, on screen. ═════

   Each case is one finding in docs/UAT-2026-12-08.md held in the browser: an address for every
   screen, work never thrown away without a question, one press is one booking, a silent server is
   said out loud, and the keyboard reaches everything.                                             */

import { test } from '../harness.js';

const J = 'Before pilot — on screen';
const day = n => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);

test({
  id: 'PUI-01', journey: J, tags: ['smoke'],
  title: 'Every screen has an address: Back works, reload stays, and the head shows the id',
  given: 'The Deals room',
  when: 'A deal row is opened, the page is reloaded, then Back is pressed',
  then: 'The address is #deal/ag_1006 and the head carries its id; reload lands on the same deal; Back returns to #deals',
  async run({ page, ev, expect, wait }) {
    await ev(() => go('agreements'));
    await wait(500);
    expect(await ev(() => location.hash), 'the room').toBe('#deals');
    await ev(() => document.querySelector('#list-deals a.rowlink[href="#deal/ag_1006"]').click());
    await wait(800);
    expect(await ev(() => location.hash), 'the deal').toBe('#deal/ag_1006');
    expect(await ev(() => document.querySelector('.ehead .idchip')?.textContent.trim()), 'its id').toContain('ag_1006');
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(1200);
    expect(await ev(() => [S.view, S.params.id]), 'reload stays').toEqual(['agreement', 'ag_1006']);
    await page.goBack();
    await wait(1000);
    expect(await ev(() => [location.hash, S.view]), 'Back').toEqual(['#deals', 'agreements']);
  },
});

test({
  id: 'PUI-02', journey: J,
  title: 'A pasted address opens the thing it names',
  given: 'A fresh tab',
  when: 'Addresses for a campaign, its editor, a new campaign on a deal, the Reports room and the Deals room are opened',
  then: 'Each opens on its own screen — never Campaigns by default',
  async run({ page, ev, expect, wait, base }) {
    const open = async h => { await page.goto(`${base}/${h}`, { waitUntil: 'networkidle2' }); await wait(1400); };
    await open('#campaign/cmp_1007');
    expect(await ev(() => [S.view, S.params.id]), 'campaign').toEqual(['campaign', 'cmp_1007']);
    expect(await ev(() => document.querySelector('.ehead .idchip')?.textContent.trim()), 'its id').toContain('cmp_1007');
    await open('#edit/cmp_1007');
    expect(await ev(() => [S.view, B.editing]), 'editor').toEqual(['build', 'cmp_1007']);
    await open('#build/ag_1006');
    expect(await ev(() => [S.view, B.agreement?.id, B.editing]), 'new campaign').toEqual(['build', 'ag_1006', null]);
    await open('#reports');
    expect(await ev(() => [S.view, RP.page]), 'reports').toEqual(['reporting', 'list']);
    await open('#deals');
    expect(await ev(() => S.view), 'deals').toBe('agreements');
    expect(await ev(() => document.querySelector('#nav a.on')?.dataset.view), 'its tab lit').toBe('agreements');
  },
});

test({
  id: 'PUI-03', journey: J, tags: ['smoke'],
  title: 'Unsaved edits to a booked campaign are never thrown away without asking',
  given: 'The Arena banner open in the editor with its name changed',
  when: 'Deals is clicked; the question is answered with Enter; then the page is reloaded',
  then: 'It asks “Leave without saving 1 change?” with Keep editing focused — Enter keeps the edit — and reload asks the browser’s own question',
  async run({ page, ev, expect, wait, leaveAsked }) {
    await ev(() => editCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => { const i = $('bName'); i.value = 'Arena banner — renamed'; i.dispatchEvent(new Event('input')); });
    await ev(() => document.querySelector('#nav a[data-view="agreements"]').click());
    await wait(400);
    expect(await ev(() => document.querySelector('.askcard h3')?.textContent), 'asked').toBe('Leave without saving 1 change?');
    expect(await ev(() => document.activeElement?.textContent.trim()), 'the safe answer has the focus').toBe('Keep editing');
    await page.keyboard.press('Enter');
    await wait(400);
    expect(await ev(() => [S.view, $('bName').value]), 'still editing, edit kept').toEqual(['build', 'Arena banner — renamed']);
    await page.reload({ waitUntil: 'networkidle2' }).catch(() => {});
    await wait(800);
    expect(leaveAsked(), 'the browser asked before reloading').toBeTruthy();
  },
});

test({
  id: 'PUI-04', journey: J,
  title: 'The New deal dialog survives a menu’s Escape, a stray drag and a backdrop click',
  given: 'The New deal dialog with a name typed',
  when: 'The Advertiser menu is opened and Escape pressed; a drag from the name field ends on the backdrop; the backdrop is clicked',
  then: 'Escape closes only the menu; the drag closes nothing; the click asks “Discard what you typed?” and Keep editing keeps it',
  async run({ page, ev, expect, wait }) {
    await ev(() => newAgreement());
    await wait(500);
    await ev(() => { $('agName').value = 'QA — kept'; });
    await ev(() => togglePicker('agAdv'));
    await wait(200);
    await page.keyboard.press('Escape');
    await wait(200);
    expect(await ev(() => [!$('modal').hidden, !!document.querySelector('#agAdv.open'), $('agName').value]), 'menu shut, dialog open, typing kept')
      .toEqual([true, false, 'QA — kept']);
    const box = await ev(() => { const r = $('agName').getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down();
    await page.mouse.move(8, 8, { steps: 4 }); await page.mouse.up();
    await wait(200);
    expect(await ev(() => !$('modal').hidden), 'a drag out closes nothing').toBeTruthy();
    await page.mouse.click(8, 8);
    await wait(300);
    expect(await ev(() => document.querySelector('.askcard h3')?.textContent), 'asked').toBe('Discard what you typed?');
    await page.keyboard.press('Enter');
    await wait(300);
    expect(await ev(() => [!$('modal').hidden, $('agName').value]), 'kept').toEqual([true, 'QA — kept']);
  },
});

test({
  id: 'PUI-05', journey: J, tags: ['smoke'],
  title: 'A double press books once',
  given: 'A banner ready to book on Arena’s deal, and the New deal dialog filled in',
  when: 'Book campaign and Create deal are each pressed twice in a row',
  then: 'One campaign and one deal exist; the pressed button read Booking… while it worked',
  async run({ api, ev, expect, wait }) {
    await ev(async () => { await buildCampaign('ag_1006'); });
    await wait(600);
    await ev(() => { setFormat('band'); B.name = 'QA — pressed twice'; B.t.streams = ['loop']; B.t.properties = ['st']; B.propMode = 'pick'; afterTargeting(); });
    await ev(() => { const el = document.getElementById('bGoal'); el.value = '1'; pickOption('u-bGoal', '100000', true); numEcho('bGoal'); });
    await wait(2400);
    const said = await ev(() => { const b = $('bookBtn'); b.click(); const t = b.textContent; b.click(); return t; });
    expect(said, 'working').toBe('Booking…');
    await wait(1800);
    const c = (await api.get('/v2/campaigns')).body.campaigns.filter(x => x.name === 'QA — pressed twice');
    expect(c.length, 'one campaign').toBe(1);
    await ev(() => newAgreement());
    await wait(500);
    await ev(() => { pickOption('agAdv', 'adv_1001', true); $('agName').value = 'QA — one deal'; });
    await ev(() => { const b = document.querySelector('#sheet .sf .btn:not(.ghost)'); b.click(); b.click(); });
    await wait(1500);
    const d = (await api.get('/v2/agreements')).body.agreements.filter(x => x.name === 'QA — one deal');
    expect(d.length, 'one deal').toBe(1);
  },
});

test({
  id: 'PUI-06', journey: J, tags: ['smoke'],
  title: 'When the server can’t be reached, the console says so — and picks up when it answers',
  given: 'A banner in the editor whose zone check has answered',
  when: 'The server stops answering and the goal is changed; then it answers again',
  then: 'One line under the band says it can’t reach the server, the rail says it couldn’t check (never the old answer) and Book waits; then the line goes and the check runs by itself',
  async run({ page, ev, expect, wait, errors }) {
    await ev(async () => { await buildCampaign('ag_1006'); });
    await wait(600);
    await ev(() => { setFormat('band'); B.t.streams = ['loop']; B.t.properties = ['st']; B.propMode = 'pick'; afterTargeting(); });
    await wait(2400);
    expect(await ev(() => !!B.avail), 'answered').toBeTruthy();
    let down = true;
    const block = r => (down && r.url().includes('/v2/') ? r.abort() : r.continue());
    await page.setRequestInterception(true);
    page.on('request', block);
    try {
      await ev(() => { const el = document.getElementById('bGoal'); el.value = '5'; pickOption('u-bGoal', '100000', true); numEcho('bGoal'); runAvailability(); });
      await wait(1200);
      expect(await ev(() => !$('offline')?.hidden && $('offline').textContent), 'the line').toContain('Can’t reach the console server');
      expect(await ev(() => document.querySelector('#railAvail')?.innerText || ''), 'no stale answer').toContain('Couldn’t check the zone');
      expect(await ev(() => $('bookBtn').disabled), 'Book waits').toBeTruthy();
      down = false;
      await wait(4500);
      expect(await ev(() => $('offline').hidden), 'the line goes').toBeTruthy();
      expect(await ev(() => !!B.avail && !B.checking), 'the check ran again').toBeTruthy();
    } finally {
      page.off('request', block);
      await page.setRequestInterception(false);
      // the browser logs every request this case cut off — those are the point of it, not a fault
      const errs = errors();
      for (let i = errs.length - 1; i >= 0; i--) if (/ERR_FAILED/.test(errs[i])) errs.splice(i, 1);
    }
  },
});

test({
  id: 'PUI-07', journey: J, tags: ['smoke'],
  title: 'The keyboard reaches everything: rows, menus, days; and names say what they are',
  given: 'The Campaigns room, then the editor and a report',
  when: 'A campaign row is opened with Enter; a menu is walked with the arrows and closed with Escape; the days and report tools are read',
  then: 'Enter opens the campaign; Down opens the menu and moves through it, Escape hands focus back; days and icon buttons have names and pressed states; heads are legible',
  async run({ page, ev, expect, wait }) {
    await wait(500);
    await ev(() => document.querySelector('#list-book a.rowlink').focus());
    const href = await ev(() => document.activeElement.getAttribute('href'));
    await page.keyboard.press('Enter');
    await wait(1000);
    expect(await ev(() => location.hash), 'opened with Enter').toBe(href);
    await ev(() => editCampaign('cmp_1007'));
    await wait(1500);
    await ev(() => document.querySelector('#pkFlight .pickbtn').focus());
    await page.keyboard.press('ArrowDown');
    await wait(200);
    expect(await ev(() => document.querySelector('#pkFlight .pickbtn').getAttribute('aria-expanded')), 'opened').toBe('true');
    const first = await ev(() => document.activeElement.textContent);
    await page.keyboard.press('ArrowRight');
    expect(await ev(() => document.activeElement.textContent) !== first, 'a day along').toBeTruthy();
    await page.keyboard.press('Escape');
    await wait(200);
    expect(await ev(() => [document.querySelector('#pkFlight .pickbtn').getAttribute('aria-expanded'), document.activeElement.classList.contains('pickbtn')]), 'closed, focus back')
      .toEqual(['false', true]);
    expect(await ev(() => [...document.querySelectorAll('button.dow')].map(b => b.getAttribute('aria-label'))), 'days named')
      .toEqual(['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']);
    expect(await ev(() => document.querySelector('button.dow').getAttribute('aria-pressed')), 'pressed state').toBe('true');
    expect(await ev(() => document.querySelector('label[for="bName"]')?.textContent), 'label tied to its field').toBe('Name');
    const th = await ev(() => { const s = getComputedStyle(document.querySelector('th') || document.body); return [s.color, s.fontSize]; });
    await ev(() => { B.left = true; newReport(); });
    await wait(1200);
    expect(await ev(() => [...document.querySelectorAll('.qtools button')].every(b => b.getAttribute('aria-label'))), 'report tools named').toBeTruthy();
    await ev(() => go('agreements'));
    await wait(400);
    const head = await ev(() => { const s = getComputedStyle(document.querySelector('th')); return [s.color, s.fontSize]; });
    expect(head, `table heads legible (${th})`).toEqual(['rgb(107, 114, 128)', '11px']);
  },
});

test({
  id: 'PUI-08', journey: J, tags: ['smoke'],
  title: 'Booked but not started reads Booked, and a deal’s delivery compares like with like',
  given: 'A banner booked today on Tata’s draft deal, starting in two days; Freshfizz’s deal with a live exclusive and a draft',
  when: 'The campaign, Tata’s deal and the Deals room are opened',
  then: 'Campaign and deal read “Booked · starts …”, not Live; Freshfizz’s row shows the exclusive’s delivery on its own, never “of 4L”',
  async run({ api, ev, expect, wait }) {
    const t = (await api.get('/v2/agreements/ag_1008')).body;
    const b = await api.post('/v2/agreements/ag_1008/campaigns', { name: 'QA — Tata later', format: 'band', placement: 'over',
      deal_type: 'impressions', goal: 100000, targeting: { properties: ['st'], streams: ['loop'] },
      flight: { starts: t.starts, ends: t.ends }, creatives: [{ creative_id: 'cr_1019' }] });
    expect(b.status, `booked (${b.body.error || ''})`).toBe(201);
    await ev(async () => { await refresh(); });
    await ev(id => go('campaign', { id }), b.body.campaign.id);
    await wait(1000);
    const want = await ev(s => `Booked · starts ${fmtDate(s)}`, t.starts);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'campaign').toBe(want);
    await ev(() => go('agreement', { id: 'ag_1008' }));
    await wait(1000);
    expect(await ev(() => document.querySelector('.ehead .pill')?.textContent.trim()), 'deal').toBe(want);
    await ev(() => go('agreements'));
    await wait(500);
    const row = await ev(() => document.querySelector('#list-deals a.rowlink[href="#deal/ag_1004"]').closest('tr').innerText);
    expect(row, 'the exclusive on its own').toContain('exclusive');
    expect(/of 4L/.test(row), 'never against a draft’s goal').toBeFalsy();
  },
});
