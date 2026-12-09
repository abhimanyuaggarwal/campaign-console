/* ═════ reports.js — The report engine UI: builder, run, result table, save/export. ═════ */

const RP = {
  page: 'list', id: null, name: '',
  q: null, ran: null, result: null,
  schema: null, values: {}, saved: [], busy: false,
  cal: null,
};

const blankQuery = () => ({
  range: { preset: '14' },              // or { from, to } for a custom range
  dims: ['campaign'], mets: ['imps', 'completes'], filters: {},
});

const rangeDates = r => r.preset
  ? { from: addDays(today(), -(parseInt(r.preset) - 1)), to: today() }
  : { from: r.from, to: r.to };

const PRESETS = [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];

const rangeLabel = r => r.preset
  ? (PRESETS.find(p => p[0] === r.preset)?.[1] || `Last ${r.preset} days`)
  : `${fmtDate(r.from)} – ${fmtDate(r.to)}`;

const isDirty = () => !RP.ran || JSON.stringify(RP.q) !== JSON.stringify(RP.ran);

const ensureSchema = async () => { if (!RP.schema) RP.schema = (await API.reporting.schema()).body; };

async function viewReporting() {
  await ensureSchema();
  RP.page === 'build' ? paintBuilder() : await paintReportList();
}

/* ---------- the list ---------- */

async function paintReportList() {
  const r = await API.reports.list();
  // a saved report the room cannot read is left out, never allowed to blank the room (UAT S16)
  RP.saved = (r.ok ? r.body.reports : []).filter(x => x.config?.dimensions?.length && x.config?.metrics?.length);
  S.reports = RP.saved; paintNav();
  const dimName = id => RP.schema.dimensions.find(d => d.id === id)?.name || id;
  const metName = id => RP.schema.metrics.find(m => m.id === id)?.name || id;
  $('main').innerHTML = `
    <div class="page-head"><h1>Reports</h1>
      <button class="btn" onclick="newReport()">New report</button></div>
    <div class="card">${RP.saved.length ? `
      <table><thead><tr><th>Report</th><th>Rows</th><th>Columns</th><th>Range</th><th></th></tr></thead>
      <tbody>${RP.saved.map(r => `
        <tr class="click" onclick="openSaved('${r.id}')">
          <td>${rowLink(`#report/${r.id}`, `<b>${esc(r.name)}</b>`)}<div class="smallnote">saved ${esc(AGO(r.updated_at))} by ${esc(String(r.by).split('@')[0])}</div></td>
          <td>${r.config.dimensions.map(dimName).map(esc).join(' × ')}</td>
          <td class="smallnote">${r.config.metrics.map(metName).map(esc).join(', ')}</td>
          <td>${esc(rangeLabel(r.config.range?.preset || r.config.range?.from ? r.config.range : { preset: String(r.config.range || 14) }))}</td>
          <td class="num"><button class="link" onclick="event.stopPropagation(); delReport('${r.id}')">Delete</button></td>
        </tr>`).join('')}</tbody></table>`
      : '<div class="empty"><b>No reports yet</b></div>'}
    </div>`;
}

function newReport(preset) {
  Object.assign(RP, { page: 'build', id: null, name: '', q: { ...blankQuery(), ...(preset || {}) },
    ran: null, result: null });
  go('reporting');
  runReport();
}

function openSaved(id) {
  const r = RP.saved.find(x => x.id === id);
  if (!r) return;
  const c = r.config;
  Object.assign(RP, { page: 'build', id: r.id, name: r.name, ran: null, result: null,
    q: { range: c.range?.preset || c.range?.from ? c.range : { preset: String(c.range || 14) },
      dims: [...c.dimensions], mets: [...c.metrics], filters: JSON.parse(JSON.stringify(c.filters || {})) } });
  go('reporting');
  runReport();
}

// a report's address (#report/rep_…): the saved list may not be loaded yet when it is followed
async function openSavedById(id) {
  if (!RP.saved?.some(x => x.id === id)) {
    const r = await API.reports.list();
    RP.saved = r.ok ? r.body.reports : [];
  }
  if (RP.saved.some(x => x.id === id)) return openSaved(id);
  RP.page = 'list'; go('reporting');
  toast('That report isn’t saved any more', true);
}

async function delReport(id) {
  if (!await ask({ title: 'Delete this report?', danger: true, confirm: 'Delete it',
    body: 'The saved setup goes; the delivery it reported on is untouched.' })) return;
  await API.reports.remove(id);
  await paintReportList(); toast('Report deleted');
}

async function openReport(scope) {
  const filters = {};
  if (scope.campaign && scope.campaign !== 'all') filters.campaign = [scope.campaign];
  else if (scope.agreement && scope.agreement !== 'all') filters.agreement = [scope.agreement];
  await ensureSchema();
  newReport({ dims: scope.campaign ? ['day'] : ['campaign', 'day'], filters });
}

/* ---------- the builder ---------- */

function paintBuilder() {
  const sch = RP.schema;
  if (!sch || !RP.q) return;
  const q = RP.q;
  const dimName = id => sch.dimensions.find(d => d.id === id)?.name || id;
  const unused = sch.dimensions.filter(d => !q.dims.includes(d.id));
  // the date already governs the whole report from the top — offering it again as a filter
  // would be two controls fighting over one question
  const filterable = sch.dimensions.filter(d => d.id !== 'day' && !(d.id in q.filters));
  const dirty = isDirty();
  const I_UP = '<svg viewBox="0 0 10 6" width="9" height="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m1 5 4-4 4 4"/></svg>';
  const I_DN = '<svg viewBox="0 0 10 6" width="9" height="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m1 1 4 4 4-4"/></svg>';

  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="RP.page='list';go('reporting')">←</button>
      <h1>${RP.id ? esc(RP.name) : 'New report'}</h1>
      <span class="eh-gap"></span>
      <button class="btn ghost" onclick="saveThisReport()">${RP.id ? 'Save changes' : 'Save report'}</button>
      <button class="btn ghost" onclick="exportThisReport()" ${RP.result ? '' : 'disabled'}>Export CSV</button>
      <button class="btn" id="repRun" onclick="runReport()" ${RP.busy || !q.dims.length ? 'disabled' : ''}>
        ${RP.busy ? 'Running…' : dirty ? 'Run report' : 'Up to date'}</button>
    </div>

    <div class="qb">
      <aside class="qpanel">
        <div class="qsec">
          <h3>Date range</h3>
          ${dateRangePicker(q.range)}
        </div>

        <div class="qsec">
          <h3>Rows</h3>
          <div class="qlist">${q.dims.map((d, i) => `
            <div class="qitem">
              <span class="ord">${i + 1}</span>
              <span class="nm">${esc(dimName(d))}</span>
              <span class="qtools">
                <button onclick="moveDim(${i},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(dimName(d))} up">${I_UP}</button>
                <button onclick="moveDim(${i},1)" ${i === q.dims.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(dimName(d))} down">${I_DN}</button>
                <button class="rm" onclick="dropDim('${d}')" aria-label="Remove ${esc(dimName(d))}">${I_X}</button>
              </span>
            </div>`).join('') || '<div class="smallnote">Pick at least one.</div>'}</div>
          ${unused.length ? `<span class="qadd">${pickerHtml('pkDim', '＋ Add a row', 0, 'Search',
            unused.map(d => `<button class="opt" onclick="addDim('${d.id}')"><span class="nm">${esc(d.name)}</span></button>`).join(''))}</span>` : ''}
        </div>

        <div class="qsec">
          <h3>Columns</h3>
          <div class="qmets">${sch.metrics.map(m => `
            <button class="qmet ${q.mets.includes(m.id) ? 'on' : ''}" onclick="toggleMet('${m.id}')">
              ${esc(m.name)}<i>${m.kind === 'derived' ? 'derived' : 'counted'}</i></button>`).join('')}</div>
        </div>

        <div class="qsec">
          <h3>Filters</h3>
          ${Object.keys(q.filters).length ? `<div class="qfilters">${Object.keys(q.filters).map(d => filterHtml(`pkF_${d}`, {
            name: dimName(d), remove: `dropFilter('${d}')`,
            get: () => filterSaid(RP.q.filters[d]),
            set: s => { RP.q.filters[d] = filterWire(s); syncRunState(); },
            options: () => RP.values[d] || [],
          })).join('')}</div>` : '<div class="smallnote">None</div>'}
          ${filterable.length ? `<span class="qadd">${pickerHtml('pkFilter', '＋ Add a filter', 0, 'Search',
            filterable.map(d => `<button class="opt" onclick="addFilter('${d.id}')"><span class="nm">${esc(d.name)}</span></button>`).join(''))}</span>` : ''}
        </div>
      </aside>

      <div>
        <div class="stale" id="repStale" ${dirty && RP.result ? '' : 'hidden'}>
          <b>Not run yet</b><span class="grow">These results are from your last run.</span>
          <button class="btn ghost" onclick="runReport()">Run report</button></div>
        <div id="repResult"></div>
      </div>
    </div>`;
  restorePickers();
  paintResult();
}

/* ---------- the date range: presets, or one calendar for both ends ---------- */
/* The one calendar again — a report's range is the same gesture as a flight or a filter, just
   bounded to the past. Named periods run down the left of the menu, exactly like the listing filters. */

function dateRangePicker(range) {
  RANGE_CTX.report = {
    id: 'pkDate', past: true, max: () => today(),
    get label() { return rangeLabel(RP.q.range); },
    get: () => { const d = rangeDates(RP.q.range); return { starts: d.from, ends: d.to }; },
    set: v => { RP.q.range = { from: v.starts, to: v.ends }; },
    cal: () => RP.cal, setCal: v => { RP.cal = v; },
    done() { closePickers(); paintBuilder(); },
    jump() {},
  };
  PICKER_OPEN.pkDate = () => {
    const rail = $('pkDate')?.querySelector('.drail');
    if (rail) rail.innerHTML = dateRailHtml(PRESETS, RP.q.range.preset || null, v => `setPreset('${v}')`, !RP.q.range.preset);
  };
  return dateMenuHtml('pkDate', rangeLabel(range), 'report');
}

function setPreset(v) { RP.q.range = { preset: v }; RP.cal = null; closePickers(); paintBuilder(); }

/* ---------- staged edits ---------- */

function moveDim(i, by) {
  const j = i + by, d = RP.q.dims;
  if (j < 0 || j >= d.length) return;
  [d[i], d[j]] = [d[j], d[i]];
  paintBuilder();
}

function addDim(id) { if (id && !RP.q.dims.includes(id)) { RP.q.dims.push(id); closePickers(); paintBuilder(); } }

function dropDim(id) { RP.q.dims = RP.q.dims.filter(d => d !== id); paintBuilder(); }

function toggleMet(id) {
  const m = RP.q.mets;
  m.includes(id) ? RP.q.mets = m.filter(x => x !== id) : m.push(id);
  if (!RP.q.mets.length) RP.q.mets = ['imps'];
  paintBuilder();
}

// a new filter opens on its values — choosing which is the next thing to do
async function addFilter(dim) {
  if (!dim) return;
  RP.q.filters[dim] = [];
  if (!RP.values[dim]) {
    const r = await API.reporting.values(dim);
    RP.values[dim] = r.ok ? r.body.values : [];
  }
  closePickers(); paintBuilder();
  togglePicker(`pkF_${dim}`);
}

function dropFilter(dim) { delete RP.q.filters[dim]; closePickers(); paintBuilder(); }

/* A report filter on the wire is a list (is) or { not: list } (is not); on screen it is the filter
   every listing uses. */
const filterSaid = v => Array.isArray(v) ? { op: 'is', vals: v } : { op: 'not', vals: v?.not || [] };
const filterWire = s => s.op === 'not' ? { not: s.vals } : s.vals;   // "is not" is kept even before a value is ticked

/* a filter ticked in its menu is staged, not run: the run button and the stale note say so in place,
   so the open menu stays open under the pointer */
function syncRunState() {
  const dirty = isDirty(), run = $('repRun'), stale = $('repStale');
  if (run) { run.textContent = RP.busy ? 'Running…' : dirty ? 'Run report' : 'Up to date'; run.disabled = RP.busy || !RP.q.dims.length; }
  if (stale) stale.hidden = !(dirty && RP.result);
}

/* ---------- run ---------- */

async function runReport() {
  await ensureSchema();
  if (!RP.q?.dims.length) return;
  RP.busy = true; paintBuilder();
  for (const d of Object.keys(RP.q.filters)) {
    if (!RP.values[d]) {
      const r = await API.reporting.values(d);
      RP.values[d] = r.ok ? r.body.values : [];
    }
  }
  const { from, to } = rangeDates(RP.q.range);
  const r = await API.reporting.run({ from, to, dimensions: RP.q.dims, metrics: RP.q.mets, filters: RP.q.filters });
  RP.result = r.ok ? r.body : null;
  RP.ran = JSON.parse(JSON.stringify(RP.q));
  RP.busy = false;
  paintBuilder();
}

function paintResult() {
  const box = $('repResult');
  if (!box) return;
  const d = RP.result;
  if (!d) {
    box.innerHTML = `<div class="card"><div class="empty"><b>${RP.busy ? 'Running…' : 'Nothing run yet'}</b></div></div>`;
    return;
  }
  // a rate to the places it is worked out to: CTR to two (0.42%), the rest to one
  const fmtv = (v, col) => v == null ? '—' : col?.unit === '%' ? `${v.toFixed(col.id === 'ctr' ? 2 : 1)}%` : num(v);
  const metCols = d.columns.filter(c => c.kind !== 'dimension');
  box.innerHTML = `
    <div class="card qresult">
      <div class="rhead">
        <h2 class="grow">${num(d.row_count)} row${d.row_count === 1 ? '' : 's'}</h2>
        <span class="running">${RP.busy ? 'Running…' : `${fmtDate(d.range.from)} – ${fmtDate(d.range.to)}`}</span>
      </div>
      <div class="tw"><table>
        <thead><tr>${d.columns.map(c => `<th class="${c.kind === 'dimension' ? '' : 'num'}">${esc(c.name)}</th>`).join('')}</tr></thead>
        <tbody>${d.rows.length ? d.rows.map(r => `<tr>
          ${r.keys.map((k, i) => `<td>${esc(d.columns[i].id === 'day' ? fmtDate(k) : k)}</td>`).join('')}
          ${r.values.map((v, i) => `<td class="num">${fmtv(v, d.columns[r.keys.length + i])}</td>`).join('')}
        </tr>`).join('') : `<tr><td colspan="${d.columns.length}"><div class="empty">No delivery matched these filters.</div></td></tr>`}
        </tbody>
        ${d.rows.length ? `<tfoot><tr>
          <td><b>Total</b></td>${Array(Math.max(0, d.columns.filter(c => c.kind === 'dimension').length - 1)).fill('<td></td>').join('')}
          ${d.totals.map((v, i) => `<td class="num"><b>${fmtv(v, metCols[i])}</b></td>`).join('')}
        </tr></tfoot>` : ''}
      </table></div>
    </div>
    <div class="smallnote" style="margin-top:12px">Counted by Slike${d.counted_to ? ` to ${countedWords(d.counted_to)}` : ''}</div>`;
}

async function saveThisReport() {
  const name = await askName({ title: 'Save this report', label: 'Report name',
    value: RP.name || describeReport(), confirm: 'Save report' });
  if (!name) return;
  const body = { id: RP.id || undefined, name: name.trim(),
    config: { range: RP.q.range, dimensions: RP.q.dims, metrics: RP.q.mets, filters: RP.q.filters } };
  const r = await API.reports.save(body);
  if (!r.ok) return toast('Could not save it', true);
  RP.id = r.body.id; RP.name = r.body.name;
  paintBuilder(); writeHash(); toast('Report saved');
}

const describeReport = () => RP.q.dims.map(d => RP.schema.dimensions.find(x => x.id === d)?.name || d).join(' × ');

function exportThisReport() {
  const { from, to } = rangeDates(RP.ran?.range || RP.q.range);
  const cfg = RP.ran || RP.q;
  const p = new URLSearchParams({ from, to, dimensions: cfg.dims.join(','), metrics: cfg.mets.join(',') });
  // f_ is, fx_ is not
  Object.entries(cfg.filters).forEach(([d, v]) => {
    if (Array.isArray(v)) { if (v.length) p.set(`f_${d}`, v.join(',')); }
    else if (v?.not?.length) p.set(`fx_${d}`, v.not.join(','));
  });
  const a = document.createElement('a');
  a.href = API.reporting.exportUrl() + `?${p}`; a.download = '';
  document.body.appendChild(a); a.click(); a.remove();
  toast('Export started');
}

/* ================= where things sit =================
   The one place a format's position on screen is set. It is not a deal term — it has to coexist with
   subtitles, scoreboards and our own graphics — but it is not source code either. */
/* A creative answers two questions and no others: where is it running, and where else could it go.
   Everything here is in the same light chrome as the rest of the console — a preview is not a
   different product. Placement happens IN this sheet: leaving it to find a second modal was the
   journey breaking in the middle. */
