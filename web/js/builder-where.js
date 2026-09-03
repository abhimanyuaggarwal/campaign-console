/* ═════ builder-where.js — steps 1–2: what they bought, and where it runs (targeting accordions, gating). ═════ */

/* WHICH DAYS OF THE WEEK IT PLAYS — the way a calendar asks it: seven circles, all lit by default,
   and the presets are just quick hands on the same dial. An empty list stored means "every day". */
const DOW = [['mon', 'M', 'Mondays'], ['tue', 'T', 'Tuesdays'], ['wed', 'W', 'Wednesdays'],
  ['thu', 'T', 'Thursdays'], ['fri', 'F', 'Fridays'], ['sat', 'S', 'Saturdays'], ['sun', 'S', 'Sundays']];
const ALL_DOW = DOW.map(d => d[0]);
const dowOf = iso => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(iso + 'T00:00:00Z').getUTCDay()];
const activeDays = () => B.t?.days?.length ? B.t.days : ALL_DOW;

const dayPresetOf = () => {
  const d = [...activeDays()].sort().join();
  return d === [...ALL_DOW].sort().join() ? ''
    : d === 'fri,mon,thu,tue,wed' ? 'weekdays'
    : d === 'sat,sun' ? 'weekends' : null;   // null = a custom pick, no preset lights up
};
/* Say the pattern the way a person would: "weekdays", "every Friday", "Mondays and Thursdays". */
function describeDays() {
  const preset = dayPresetOf();
  if (preset === '') return '';
  if (preset === 'weekdays') return 'Monday to Friday';
  if (preset === 'weekends') return 'Saturdays and Sundays';
  const names = DOW.filter(d => activeDays().includes(d[0])).map(d => d[2]);
  return names.length === 1 ? `every ${names[0].slice(0, -1)}`
    : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

/* The dates and the day pattern are one promise, so they are counted together: how many days does
   this campaign actually run? Zero is a bookable-looking contradiction, so it blocks Continue. */
function runningDays() {
  const from = Date.parse(B.flight.starts + 'T00:00:00Z'), to = Date.parse(B.flight.ends + 'T00:00:00Z');
  if (!(from <= to)) return { run: 0, total: 0 };
  let run = 0, total = 0;
  for (let t = from; t <= to; t += 864e5) {
    total++;
    if (activeDays().includes(dowOf(new Date(t).toISOString().slice(0, 10)))) run++;
  }
  return { run, total };
}

function setDays(v) {
  B.t.days = v === 'weekends' ? ['sat', 'sun'] : v === 'weekdays' ? ['mon', 'tue', 'wed', 'thu', 'fri'] : [];
  stepBought(); syncNext(); runAvailability();
}
function toggleDayOfWeek(id) {
  const cur = new Set(activeDays());
  if (cur.has(id)) {
    if (cur.size === 1) return;    // a campaign that plays on no day is not a thing anyone means
    cur.delete(id);
  } else cur.add(id);
  B.t.days = cur.size === ALL_DOW.length ? [] : ALL_DOW.filter(d => cur.has(d));
  stepBought(); syncNext(); runAvailability();
}

function stepBought() {
  const f = fmt();
  $('buildBody').innerHTML = `
    <div class="section">
      <div class="sh"><h2>What kind of ad?</h2>
        ${B.editing ? '<span class="aside">locked — a different file is a different campaign</span>'
          : B.formatLocked ? '<span class="aside">set by the creative you’re placing</span>' : ''}</div>
      ${B.editing || B.formatLocked
        ? `<div class="locked-val"><b>${esc(f?.name || '')}</b><span>${esc(f?.what || '')}</span></div>`
        : formatTiles(B.format, 'setFormat')}
    </div>
    ${f ? `
    <div class="section">
      <div class="sh"><h2>How was it sold?</h2>
        ${B.editing ? '<span class="aside">locked — the availability check was made on this basis</span>' : ''}</div>
      ${B.editing
        ? `<div class="locked-val"><b>${B.deal_type === 'impressions' ? 'A number of impressions' : 'Exclusivity'}</b>
           <span>${B.deal_type === 'impressions' ? 'We owe them a count by a date' : 'They own something outright'}</span></div>`
        : `<div class="tiles" style="grid-template-columns:1fr 1fr;max-width:520px">
        <button class="tile ${B.deal_type === 'impressions' ? 'on' : ''}" onclick="setDeal('impressions')">
          <b>A number of impressions</b><span>We owe them a count by a date</span></button>
        <button class="tile ${B.deal_type === 'exclusivity' ? 'on' : ''}" onclick="setDeal('exclusivity')">
          <b>Exclusivity</b><span>They own something outright</span></button>
      </div>`}
    </div>
    <div class="section">
      <div class="sh"><h2>Terms</h2></div>
      ${B.deal_type === 'impressions' ? `
        <div class="field" style="max-width:340px"><label>Impressions</label>
          ${bigNumHtml('bGoal', { value: B.goal, units: 'metric', quiet: true, defaultUnit: '1000000', placeholder: '0' })}</div>`
        : '<div class="smallnote">Takes every slot that matches.</div>'}
      <div class="field"><label>Runs</label>
        ${pickerHtml('pkFlight', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`, 0, null,
          flightCalHtml(), momentRow())}
      </div>
      <div class="field"><label>Days it plays</label>
        <div class="dayrow">
          <div class="dows">${DOW.map(([id, letter, name]) => `
            <button class="dow ${activeDays().includes(id) ? 'on' : ''}" title="${name}"
              onclick="toggleDayOfWeek('${id}')">${letter}</button>`).join('')}</div>
          <div class="daypresets">${[['', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends']].map(([v, l]) => `
            <button class="dpreset ${dayPresetOf() === v ? 'on' : ''}" onclick="setDays('${v}')">${l}</button>`).join('')}</div>
        </div>
        ${(() => { const { run, total } = runningDays();
          if (!run) return `<span class="hint bad">Nothing would run — ${fmtDate(B.flight.starts)} to ${fmtDate(B.flight.ends)} has no ${describeDays().toLowerCase() || 'such day'}. Widen the dates or the days.</span>`;
          return `<span class="hint">Runs <b>${run}</b> of the ${total} days${describeDays() ? ` — ${describeDays()}` : ''}. The skipped days are crossed out on the calendar.</span>`;
        })()}</div>
    </div>` : ''}`;

  restorePickers();   // the goal field keeps its own state via bigNumEcho
}

function setFormat(id) {
  B.format = id;
  const f = S.formats.find(x => x.id === id);
  const places = placementsFor(id);
  B.placement = places[0]?.id || null;
  B.exposure = defaultExposure(id);
  // drop anything the new format cannot do rather than carrying an impossible choice forward
  B.t.streams = B.t.streams.filter(s => f.streams.includes(s));
  if (!B.t.streams.length) B.t.streams = [...f.streams];
  B.creatives = [];
  renderBuild();
}

function setDeal(d) { B.deal_type = d; renderBuild(); }

const propLabel = () => B.propMode === 'all' ? 'All properties'
  : B.t.properties.length === 1 ? invName('properties', B.t.properties[0])
  : `${B.t.properties.length} properties`;

function propOptionsHtml() {
  const inv = S.inv;
  return `<button class="opt ${B.propMode === 'all' ? 'on' : ''}" onclick="allProps()">
      <span class="bx">✓</span><span class="nm">All properties</span>
      <span class="kd">${inv.properties.length}</span></button>
    <div class="optgroup"><span class="gn">Or choose</span></div>
    ${inv.properties.map(p => {
      const on = B.propMode !== 'all' && B.t.properties.includes(p.id);
      const gate = !on && B.opts?.properties?.[p.id];
      const shut = gate && gate.status !== 'ok';
      return `<button class="opt ${on ? 'on' : ''} ${shut ? 'shut' : ''}"
        ${shut ? `disabled title="${esc(gate.why)}"` : `onclick="toggleProp('${p.id}')"`}>
        <span class="bx">✓</span>
        <span class="mk" style="background:${p.colour}">${esc(p.short)}</span>
        <span class="nm">${esc(p.name)}</span><span class="kd">${esc(shut ? (gate.status === 'held' ? 'held' : 'fully promised') : p.kind)}</span></button>`;
    }).join('')}`;
}

const evDates = e => {
  if (!e.starts) return '';
  const d = x => new Date(x + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return e.starts === e.ends ? d(e.starts) : `${d(e.starts)} – ${d(e.ends)}`;
};

const pickedProps = () => B.propMode === 'all' ? S.inv.properties.map(p => p.id) : B.t.properties;

const ZCFG = () => ({
  fast: { key: 'channels', list: S.inv.channels, noun: 'channels' },
  special: { key: 'events', list: S.inv.events, noun: 'events' },
  loop: { key: 'loops', list: S.inv.loops, noun: 'streams' },
});

const OPT_KEY = { fast: 'channels', special: 'events', loop: 'loops' };

const feedChip = (path, key, item) => {
  const p = S.inv.properties.find(x => x.id === item.property);
  const on = B.t[path][key].includes(item.id);
  /* An option the platform already knows it would refuse or starve greys out at the point of
     choice, wearing its reason. A selected one never locks — the way back out stays open. */
  const gate = !on && B.opts?.[OPT_KEY[path]]?.[item.id];
  const shut = gate && gate.status !== 'ok';
  const meta = [path === 'special' ? evDates(item) : '', item.time ? `from ${item.time}` : '', item.kind]
    .filter(Boolean).join(' · ');
  return `<button class="chip feed two ${on ? 'on' : ''} ${shut ? 'shut' : ''}"
    ${shut ? `disabled title="${esc(gate.why)}"` : `onclick="toggleBranch('${path}','${key}','${item.id}')"`}>
    <i class="tick${on ? '' : ' ghost'}">✓</i>
    ${p ? `<i class="mk" style="background:${p.colour}">${esc(p.short)}</i>` : ''}
    <span class="fbody"><b>${esc(item.name)}</b><small>${esc(shut ? (gate.status === 'held' ? 'held' : 'fully promised') : meta)}</small></span>
  </button>`;
};

/* The chip cloud alone — so typing in the search repaints the cloud, never the input. */

function bucketFeedChips(path) {
  const cfg = ZCFG()[path];
  const q = ((B.zoneQ || {})[path] || '').toLowerCase();
  const mine = cfg.list.filter(x => pickedProps().includes(x.property))
    .filter(x => !q || x.name.toLowerCase().includes(q));
  return mine.length ? mine.map(x => feedChip(path, cfg.key, x)).join('')
    : `<span class="smallnote">${q ? 'Nothing matches that name.' : 'None on the properties you picked.'}</span>`;
}

function zoneSearch(path, v) {
  B.zoneQ = { ...(B.zoneQ || {}), [path]: v };
  const el = $(`feeds-${path}`);
  if (el) el.innerHTML = bucketFeedChips(path);
}

function zoneRows() {
  const inv = S.inv;

  /* PROPERTIES FIRST — they are the inventory; everything below narrows within them. The picked
     ones stand as chips beside the picker, each one click from gone. Each kind of viewing is a
     stacked card: on/off in the header, then WHEN (fixed height, so it never drifts as lists grow),
     then All-or-Custom, then the feeds — searchable and capped once a list is big enough to hunt in.
     A Special Live event airs when it airs, so the when-in-the-day question is never asked there. */
  const META = {
    fast: { daypart: true, what: 'Always-on channels, bought by property',
      count: mine => `${mine.length} channel${mine.length === 1 ? '' : 's'} on your properties` },
    special: { daypart: false, what: 'Named one-offs — each airs at its own time',
      count: mine => {
        const n = mine.filter(e => e.ends >= B.flight.starts && e.starts <= B.flight.ends).length;
        return n ? `${n} on air in your dates` : 'none in your dates yet — All still covers them'; } },
    loop: { daypart: true, what: 'Feeds that never stop',
      count: mine => `${mine.length} stream${mine.length === 1 ? '' : 's'}` },
  };
  const dpSeg = st => {
    const cur = B.t.daypart_by[st] || B.t.daypart || 'all';
    return `<div class="vday"><span class="vdl">When in the day</span>
      <div class="dpseg">${inv.dayparts.map(d => `
        <button class="${cur === d.id ? 'on' : ''}" ${d.hours ? `title="${esc(d.hours)}"` : ''}
          onclick="setDaypartFor('${st}','${d.id}')">${esc(d.name)}${cur === d.id && d.hours ? `<i>${esc(d.hours)}</i>` : ''}</button>`).join('')}</div></div>`;
  };
  const bucketCard = st => {
    const cfg = ZCFG()[st.id], m = META[st.id];
    const can = fmt().streams.includes(st.id);
    const on = can && B.t.streams.includes(st.id);
    const mine = cfg.list.filter(x => pickedProps().includes(x.property));
    const n = B.t[st.id][cfg.key].length;
    const custom = n > 0 || !!B.zonePick?.[st.id];
    // the header carries the one number that matters; an unmet gate gets three words, nothing more
    const state = !on ? ''
      : custom ? (n ? `${n} of ${mine.length} picked` : 'pick at least one')
      : m.count(mine);
    return `<div class="vacc ${on ? 'on' : ''} ${can ? '' : 'dis'}">
      <button class="vh" ${can ? `onclick="toggleStream('${st.id}')"` : 'disabled'}
        title="${on ? 'Click to leave this kind of viewing out' : can ? 'Click to include it' : 'This format cannot run here'}">
        <i class="vt">${on ? '✓' : ''}</i>
        <span class="vtx"><b>${esc(st.name)}</b><small>${esc(m.what)}</small></span>
        <em class="vstate">${esc(state)}</em>
      </button>
      ${on ? `<div class="vbody">
        ${m.daypart ? dpSeg(st.id) : ''}
        <div class="vrow">
          <span class="vdl">Where exactly</span>
          <div class="vseg">
            <button class="${custom ? '' : 'on'}" onclick="zoneAll('${st.id}','${cfg.key}')">All <i>incl. upcoming</i></button>
            <button class="${custom ? 'on' : ''}" onclick="zoneCustom('${st.id}','${cfg.key}')">Choose ${cfg.noun}</button>
          </div>
        </div>
        ${custom ? `<div class="feeds">
            ${mine.length > 8 ? `<input class="zq" placeholder="Search ${cfg.noun}…" value="${esc((B.zoneQ || {})[st.id] || '')}" oninput="zoneSearch('${st.id}', this.value)">` : ''}
            <div class="chips feedcap" id="feeds-${st.id}">${bucketFeedChips(st.id)}</div>
          </div>` : ''}
      </div>` : ''}
    </div>`;
  };

  const pchips = B.propMode === 'pick' ? B.t.properties.map(id => {
    const p = inv.properties.find(x => x.id === id);
    return p ? `<button class="pchip" onclick="toggleProp('${id}')" title="Remove ${esc(p.name)}">
      <i class="mk" style="background:${p.colour}">${esc(p.short)}</i>${esc(p.name)}<em>✕</em></button>` : '';
  }).join('') : '';

  return `
    <div class="tsec">
      <span class="tlab">Properties</span>
      <div class="tprops">
        ${pickerHtml('pkProps', propLabel(),
          B.propMode === 'all' ? 0 : B.t.properties.length, 'Search properties', propOptionsHtml())}
        ${pchips}
      </div>
    </div>
    <div class="tsec">
      <span class="tlab">Viewing</span>
      <div class="vaccs">${inv.streams.map(bucketCard).join('')}</div>
    </div>`;
}

/* All-or-Custom is a stated choice, not a toggle to decode: All empties the list and closes the
   picker; Custom opens it with nothing pre-ticked, waiting for names. */

function zoneAll(path, key) {
  B.t[path][key] = [];
  B.zonePick = { ...(B.zonePick || {}), [path]: false };
  stepWhere(); runAvailability(); syncNext();
}

function zoneCustom(path, key) {
  B.zonePick = { ...(B.zonePick || {}), [path]: true };
  stepWhere(); syncNext();
}

function stepWhere() {
  const f = fmt(), inv = S.inv;

  // the centre is pure configuration; the answer lives in the sticky rail, always in view
  $('buildBody').innerHTML = `<div class="zone">${zoneRows()}</div>`;

  restorePickers();
  renderRail();
}

function repaint(which) {
  if (which === 'pkFlight') {
    const root = $('pkFlight');
    if (root) {
      root.querySelector('.plist').innerHTML = flightCalHtml();
      root.querySelector('.pickbtn .lbl').textContent = `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`;
    }
    return;
  }
  if (which === 'pkProps') {
    const root = $('pkProps');
    if (root) {
      root.querySelector('.plist').innerHTML = propOptionsHtml();
      root.querySelector('.pickbtn .lbl').textContent = propLabel();
      setCount(root, B.propMode === 'all' ? 0 : B.t.properties.length);
      applyFilter('pkProps');
    }
    const zone = document.querySelector('.zone');
    if (zone) { zone.innerHTML = zoneRows(); restorePickers(); }
  }
  renderRail();
  runAvailability();
}

/* Every targeting control is the same gesture: a value is in the list or it is not. */

function toggleIn(list, id) {
  const i = list.indexOf(id);
  if (i < 0) list.push(id); else list.splice(i, 1);
  return list;
}

function toggleBranch(path, key, id) {
  toggleIn(B.t[path][key], id);
  // choosing by name ends the "picking" limbo; unpicking the last one returns to it, not to All
  B.zonePick = { ...(B.zonePick || {}), [path]: !B.t[path][key].length };
  stepWhere(); runAvailability();
}
/* The All chip is a toggle: lit means everything incl. upcoming; clicking it again opens a clean
   slate to choose from, so nobody has to un-tick a crowd to get to one. */

function allProps() { B.propMode = 'all'; B.t.properties = []; repaint('pkProps'); if (B.step === 2) runAvailability(); }

function toggleProp(id) {
  if (B.propMode === 'all') { B.propMode = 'pick'; B.t.properties = []; }
  toggleIn(B.t.properties, id);
  if (!B.t.properties.length) B.propMode = 'all';
  repaint('pkProps');
  if (B.step === 2) runAvailability();   // different properties are a different zone
}

function setDaypartFor(st, id) {
  if (id === B.t.daypart) delete B.t.daypart_by[st]; else B.t.daypart_by[st] = id;
  stepWhere(); runAvailability();
}

function toggleStream(id) { toggleIn(B.t.streams, id); stepWhere(); runAvailability(); }
