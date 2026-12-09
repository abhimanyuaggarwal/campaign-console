/* ═════ builder-where.js — the editor's Campaign and Targeting sections (ad type, name, sold as, goal, flight, days; properties, viewing). ═════ */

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
   this campaign actually run? Zero is a bookable-looking contradiction, so it holds Book back. */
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
  paintDays(); runAvailability();
}
function toggleDayOfWeek(id) {
  const cur = new Set(activeDays());
  if (cur.has(id)) {
    if (cur.size === 1) return;    // a campaign that plays on no day is not a thing anyone means
    cur.delete(id);
  } else cur.add(id);
  B.t.days = cur.size === ALL_DOW.length ? [] : ALL_DOW.filter(d => cur.has(d));
  paintDays(); runAvailability();
}

const ruleRow = (label, ctl, cls = '') => `<div class="rule ${cls}"><label>${label}</label><div class="rctl">${ctl}</div></div>`;

/* ---------- Campaign ----------
   Before an ad type is chosen it is the only question on the page; once chosen it is the first row,
   and everything else opens below. Ad type and sold-as are locked on a booked campaign — the zone
   check and the creatives attached were made on them. */

function paintCampaignSec() {
  const el = $('secCampaign');
  if (!el) return;
  const f = fmt();
  if (!f) {
    el.innerHTML = `<div class="bsh"><h2>Ad type</h2></div>${formatTiles(B.format, 'setFormat')}`;
    return;
  }
  const typeLocked = B.editing || B.dupOf || B.formatLocked;
  el.innerHTML = `<div class="bsh"><h2>Campaign</h2></div>
    <div class="rules">
      ${ruleRow('Ad type', `<b class="bval">${esc(f.name)}</b>${typeLocked ? '' : '<button class="link" onclick="B.format=null;renderBuild()">Change</button>'}`)}
      ${ruleRow('Name', `<input class="bin" id="bName" value="${esc(B.name)}" placeholder="${esc(defaultName())}" maxlength="80"
          oninput="B.name=this.value;syncBook()">`)}
      ${ruleRow('Sold as', B.editing
        ? `<b class="bval">${B.deal_type === 'impressions' ? 'Impressions' : 'Exclusive'}</b>`
        : `<div class="seg small">${[['impressions', 'Impressions'], ['exclusivity', 'Exclusive']].map(([v, l]) => `
            <button class="${B.deal_type === v ? 'on' : ''}" onclick="setDeal('${v}')">${l}</button>`).join('')}</div>`)}
      ${B.deal_type === 'impressions' ? ruleRow('Goal', bigNumHtml('bGoal', { value: B.goal, units: 'indian', quiet: true, defaultUnit: '100000', placeholder: '0' })) : ''}
      ${ruleRow('Flight', pickerHtml('pkFlight', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}`, 0, null, flightCalHtml(), momentRow()))}
      <div id="daysRow"></div>
    </div>`;
  paintDays();
  restorePickers();   // the goal field keeps its own state via bigNumEcho
}

function paintDays() {
  const el = $('daysRow');
  if (!el) return;
  el.innerHTML = ruleRow('Days', `<div class="dows">${DOW.map(([id, letter, name]) => `
      <button class="dow ${activeDays().includes(id) ? 'on' : ''}" aria-label="${name}" aria-pressed="${activeDays().includes(id)}" onclick="toggleDayOfWeek('${id}')">${letter}</button>`).join('')}</div>
    <div class="daypresets">${[['', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends']].map(([v, l]) => `
      <button class="dpreset ${dayPresetOf() === v ? 'on' : ''}" onclick="setDays('${v}')">${l}</button>`).join('')}</div>
    <span class="dhint" id="daysHint"></span>`);
  paintDaysHint();
}

// the count follows the flight and the pattern; said only when it is not simply every day
function paintDaysHint() {
  const el = $('daysHint');
  if (!el) return;
  const { run, total } = runningDays();
  el.classList.toggle('bad', !run);
  el.textContent = !run ? 'No day in the flight plays' : run < total ? `${run} of ${total} days` : '';
}

function setFormat(id, keep = false) {
  B.format = id;
  const f = S.formats.find(x => x.id === id);
  B.placement = placementsFor(id)[0]?.id || null;
  B.exposure = defaultExposure(id);
  // drop anything the new format cannot do rather than carrying an impossible choice forward
  B.t.streams = B.t.streams.filter(s => f.streams.includes(s));
  if (!B.t.streams.length) B.t.streams = [...f.streams];
  if (!keep) B.creatives = [];
  B.avail = null;
  renderBuild(); runAvailability();
}

function setDeal(d) { B.deal_type = d; paintCampaignSec(); runAvailability(); }

/* ---------- Targeting ----------
   Properties, then the kinds of live viewing on them — never a named stream (1 Nov 2026: events
   enter the catalogue minutes before they air). A live feed IS the placement, so no screens. */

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

const pickedProps = () => B.propMode === 'all' ? S.inv.properties.map(p => p.id) : B.t.properties;

function zoneRows() {
  const inv = S.inv;

  /* Each kind of viewing is a card: on/off in its header, then the daypart. Nothing is bought by
     name (1 Nov 2026, user call), so the Special Live card never counts events it cannot know — and
     never asks a daypart: an event airs when it airs. */
  const META = {
    fast: { daypart: true, list: inv.channels, noun: 'channel' },
    special: { daypart: false },
    loop: { daypart: true, list: inv.loops, noun: 'stream' },
  };
  const dpSeg = st => {
    const cur = B.t.daypart_by[st] || B.t.daypart || 'all';
    return `<div class="vday"><span class="vdl">Daypart</span>
      <div class="seg small">${inv.dayparts.map(d => `
        <button class="${cur === d.id ? 'on' : ''}" ${d.hours ? `title="${esc(d.hours)}"` : ''}
          onclick="setDaypartFor('${st}','${d.id}')">${esc(d.name)}${cur === d.id && d.hours ? `<i>${esc(d.hours)}</i>` : ''}</button>`).join('')}</div></div>`;
  };
  const bucketCard = st => {
    const m = META[st.id];
    const can = fmt().streams.includes(st.id);
    const inList = B.t.streams.includes(st.id);
    const props = pickedProps();
    /* A kind the platform already knows it would refuse greys out at the point of choice, wearing
       its reason — held on every property picked. One already ticked never locks: the way back out
       stays open, and the rail says the rest. */
    const gates = props.map(p => B.opts?.buckets?.[`${p}:${st.id}`]).filter(Boolean);
    const shut = can && gates.length === props.length && gates.every(g => g.status !== 'ok');
    const on = can && inList;
    const mine = m.list ? m.list.filter(x => props.includes(x.property)).length : null;
    const state = shut && !on ? (gates[0].status === 'held' ? 'held' : 'fully promised')
      : !on ? ''
      : mine != null ? `${mine} ${m.noun}${mine === 1 ? '' : 's'}`
      : 'as they air';
    const dead = !can || (shut && !on);
    return `<div class="vacc ${on ? 'on' : ''} ${dead ? 'dis' : ''}">
      <button class="vh" ${!can ? `disabled title="${esc(anA(fmt().name).replace(/^a/, 'A'))} can’t run here"`
        : dead ? `disabled title="${esc(gates[0].why)}"` : `onclick="toggleStream('${st.id}')"`}>
        <i class="vt">${on ? '✓' : ''}</i>
        <span class="vtx"><b>${esc(st.name)}</b></span>
        <em class="vstate">${esc(state)}</em>
      </button>
      ${on && m.daypart ? `<div class="vbody">${dpSeg(st.id)}</div>` : ''}
    </div>`;
  };

  const pchips = B.propMode === 'pick' ? B.t.properties.map(id => {
    const p = inv.properties.find(x => x.id === id);
    return p ? `<button class="pchip" onclick="toggleProp('${id}')">
      <i class="mk" style="background:${p.colour}">${esc(p.short)}</i>${esc(p.name)}<em>✕</em></button>` : '';
  }).join('') : '';

  return `<div class="rules">
    ${ruleRow('Properties', `${pickerHtml('pkProps', propLabel(),
        B.propMode === 'all' ? 0 : B.t.properties.length, 'Search properties', propOptionsHtml())}${pchips}`)}
    ${ruleRow('Streams', `<div class="vaccs">${inv.streams.map(bucketCard).join('')}</div>`, 'top')}
  </div>`;
}

function paintTargeting() {
  const el = $('secWhere');
  if (!el || !fmt()) return;
  el.innerHTML = `<div class="bsh"><h2>Targeting</h2></div>${zoneRows()}`;
  restorePickers();
}

// a targeting change moves the zone (recheck) and what every creative may cover (the gaps line)
function afterTargeting() {
  // post-roll plays when a Special Live event ends: bought off Special Live, it comes off too (the change list says so)
  if (B.exposure?.postroll && !B.t.streams.includes('special')) B.exposure = { ...B.exposure, postroll: false };
  paintTargeting(); paintDeliverySec(); paintAttached(); runAvailability();
}

/* A property picked or dropped repaints the section — chips, the picker (it stays open, its search
   kept by restorePickers) and the viewing cards whose counts follow the properties. */
function repaint(which) {
  if (which === 'pkProps') paintTargeting();
  paintAttached();
  runAvailability();
}

/* Every targeting control is the same gesture: a value is in the list or it is not. */

function toggleIn(list, id) {
  const i = list.indexOf(id);
  if (i < 0) list.push(id); else list.splice(i, 1);
  return list;
}

function allProps() { B.propMode = 'all'; B.t.properties = []; repaint('pkProps'); }

function toggleProp(id) {
  if (B.propMode === 'all') { B.propMode = 'pick'; B.t.properties = []; }
  toggleIn(B.t.properties, id);
  if (!B.t.properties.length) B.propMode = 'all';
  repaint('pkProps');
}

function setDaypartFor(st, id) {
  if (id === B.t.daypart) delete B.t.daypart_by[st]; else B.t.daypart_by[st] = id;
  afterTargeting();
}

function toggleStream(id) { toggleIn(B.t.streams, id); afterTargeting(); }
