/* ═════ views-creatives.js — the creative library and the creative sheet. ═════

   A corrected file is a new version of the same creative; each one carries a language, labels, a
   note, the day its offer ends and a website. Since 1 Dec 2026 saving is the approval (decision 2:
   ad-ops is the only user, the uploader is the approver), so there is no review queue — a creative
   is processing (a spot with Slike), ready, in need of a fix, ended or archived. */

/* What the library calls a status — the five there are. */
const CR_STATUS = [
  { value: 'ready', label: 'Ready' }, { value: 'processing', label: 'Processing' },
  { value: 'needs fix', label: 'Needs a fix' }, { value: 'ended', label: 'Ended' },
  { value: 'archived', label: 'Archived' },
];
// a version's state in a sentence: "version 2 processing", "version 1 on air"
const stateSaid = s => s === 'ready' ? 'on air' : s === 'needs fix' ? 'needs a fix' : s;
const langNames = ids => (ids || []).map(l => (S.languages || []).find(x => x.id === l)?.name || l).join(', ');

function viewCreatives() {
  $('main').innerHTML = `
    <div class="page-head"><h1>Creatives</h1>
      <button class="btn" onclick="uploadCreative()">Upload</button></div>
    ${toolbarHtml('creatives', { placeholder: 'Search creatives, advertisers, labels, file names…', dates: 'added',
        fields: [
          { k: 'status', name: 'Status', options: [{ value: '', label: 'Any status' },
            ...CR_STATUS.map(s => ({ value: s.value, label: s.label }))] },
          { k: 'format', name: 'Ad type', options: [{ value: '', label: 'Any ad type' },
            ...(S.formats || []).map(f => ({ value: f.id, label: f.name }))] },
          { k: 'lang', name: 'Language', options: [{ value: '', label: 'Any language' },
            ...(S.languages || []).map(l => ({ value: l.id, label: l.name }))] },
          { k: 'use', name: 'In use', options: [{ value: '', label: 'Used or not' },
            { value: 'yes', label: 'In use' }, { value: 'no', label: 'Not used' }] },
        ] })}
    <div class="card">
      <div id="list-creatives"></div>
    </div>`;
  REPAINT.creatives = paintCreatives;
  paintCreatives();
}

let crPoll = null;

function paintCreatives() {
  const { q, format, use, status, lang, dates } = FL.creatives;
  const advName = id => (S.advertisers || []).find(a => a.id === id)?.name || '';
  // archived creatives leave the library unless that is what is being looked for
  const all = S.creatives.filter(c => status === 'archived' || c.status !== 'archived');
  const rows = all.filter(c =>
    matches(q, hay(c.name, advName(c.advertiser_id), c.file?.name, c.file?.text, formatName(c.format), ...(c.labels || [])))
    && (!format || c.format === format)
    && (!lang || (c.language || []).includes(lang))
    && (!status || c.status === status)
    && (!use || (use === 'yes' ? c.used_by > 0 : !c.used_by))
    && inDateFilter(dates, c, 'added'));
  paintCount('creatives', rows.length, all.length);
  const kindOf = c => c.file?.text ? 'Text' : c.format === 'spot' ? 'Film'
    : c.file?.kind === 'video' ? 'Clip' : c.file?.kind === 'gif' ? 'GIF' : 'Still';
  const len = c => c.file?.duration_s ? ` · ${(+c.file.duration_s).toFixed(0)}s` : '';
  /* the status, and under it whatever waits beside it — "Ready · version 2 processing" */
  const stateCell = c => `${statusPill(c.status)}${c.pending
    ? `<div class="smallnote">version ${c.pending.version} ${esc(stateSaid(c.pending.status))}</div>`
    : c.status === 'ended' ? `<div class="smallnote">offer ended ${fmtDate(c.ends_on)}</div>`
    : c.ends_on && c.status === 'ready' ? `<div class="smallnote">offer ends ${fmtDate(c.ends_on)}</div>` : ''}`;
  $('list-creatives').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Name</th><th>Advertiser</th><th>Ad type</th><th>Language</th><th>Added</th>
          <th>Used by</th><th>Status</th></tr></thead>
        <tbody>${pageOf('creatives', rows).map(c => `
          <tr class="click" onclick="peekCreative('${c.id}')">
            <td><div class="rowsplit">${thumb(c)}<div class="grow"><b>${esc(c.name)}</b>
              <div class="smallnote ell">${(c.labels || []).length ? `${c.labels.map(l => `<span class="lbltag">${esc(l)}</span>`).join('')} ` : ''}${esc(c.file?.name || c.file?.text || '')}</div></div></div></td>
            <td>${esc(advName(c.advertiser_id))}</td>
            <td>${esc(formatName(c.format))}<div class="smallnote">${kindOf(c)}${len(c)}</div></td>
            <td>${c.language?.length ? esc(langNames(c.language)) : '<span class="smallnote">—</span>'}</td>
            <td title="${new Date(c.created_at).toLocaleString('en-IN')}">${fmtDate(new Date(c.created_at).toISOString().slice(0, 10))}</td>
            <td>${c.used_by ? `${c.used_by} campaign${c.used_by > 1 ? 's' : ''}` : '<span class="smallnote">not used</span>'}</td>
            <td>${stateCell(c)}</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? `<div class="empty"><b>Nothing matches</b>No creative fits that search and those filters.</div>`
      : `<div class="empty"><b>No creatives yet</b>
          <button class="btn" style="margin-top:10px" onclick="uploadCreative()">Upload creatives</button></div>`;
  /* a spot with Slike says so until Slike answers — check back while anything is processing */
  clearTimeout(crPoll);
  if (S.creatives.some(c => c.status === 'processing' || c.pending?.status === 'processing')) {
    crPoll = setTimeout(async () => { if (S.view !== 'creatives') return; await refresh(); paintCreatives(); }, 3000);
  }
}

async function deleteCreative(id) {
  if (!await ask({ title: 'Delete this creative?', danger: true, confirm: 'Delete it',
    body: 'The file and its history are removed for good. Nothing has ever run it, so nothing else changes.' })) return;
  const r = await API.creatives.remove(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not delete it', true);
  closeSheet(); await refresh(); go('creatives'); toast('Creative deleted');
}

/* ================= the creative sheet =================
   A creative shown inside a player, not on its own: the scene behind it carries a scorecard, because
   "does the band cover the scorecard" is what an L-band preview exists to answer, and a spot plays
   with its sound. Left, the version being looked at; right, the record, where it runs, and what
   happened to it. The one act it exists for is pinned at the foot. */

let CM = null;                                  // { c, view: 'air'|'pending', mode: null|'placing'|'edit'|'replace' }

async function peekCreative(id) {
  const r = await API.creatives.get(id);
  if (!r.ok) return toast('Creative not found', true);
  // what is on air — unless the new file beside it needs a fix, which is the thing to look at
  CM = { c: r.body, view: r.body.pending?.status === 'needs fix' ? 'pending' : 'air', mode: null };
  openSheet('<div class="cmodal" id="cmBody"></div>', true);
  $('sheet').classList.add('cwide');
  paintCreative();
}

async function reloadCreative() {
  const again = await API.creatives.get(CM.c.id);
  if (!again.ok) return;
  CM.c = again.body;
  if (!CM.c.pending && CM.view === 'pending') CM.view = 'air';
  paintCreative();
}

/* The version in view: the new file waiting beside it, or the one on air. Both carry the same fields. */
const viewed = () => (CM.view === 'pending' && CM.c.pending) ? CM.c.pending : CM.c;
const viewedState = () => CM.view === 'pending' && CM.c.pending ? CM.c.pending.status : CM.c.status;
const ago = ts => ts ? AGO(ts) : '';

function paintCreative() {
  const { c } = CM;
  const v = viewed();
  const state = viewedState();
  const adv = (S.advertisers || []).find(a => a.id === c.advertiser_id);
  const f = S.formats.find(x => x.id === c.format);
  const isSpot = f?.slot === 'preroll';
  const kindLabel = c.file?.text ? 'Text line' : isSpot ? 'Film with sound'
    : v.file?.kind === 'video' ? 'Muted clip' : v.file?.kind === 'gif' ? 'Animated GIF' : 'Still image';
  // what a viewer actually experiences — the thing a filename cannot say
  const behaviour = isSpot ? 'Takes the whole picture, with sound, as the viewer arrives — before the live stream.'
    : c.file?.text ? 'Crawls along the lower third while the programme plays.'
    : v.file?.kind === 'video' ? `Muted — loops to fill the booked hold${v.file.duration_s ? ` · ${(+v.file.duration_s).toFixed(1)}s clip` : ''}.`
    : v.file?.kind === 'gif' ? 'Loops silently while it is held.'
    : c.format === 'ticker' ? 'A drawn strip that crawls along the lower third.'
    : c.format === 'lband' ? 'Frames the picture; the programme keeps playing in the corner.'
    : 'Held over the picture for the booked time.';
  const size = [v.file?.width ? `${v.file.width} × ${v.file.height}` : '', v.file?.duration_s ? `${(+v.file.duration_s).toFixed(1)}s` : '',
    v.file?.fps ? `${v.file.fps} fps` : '', v.file?.bytes ? kb(v.file.bytes) : ''].filter(Boolean).join(' · ');

  /* Every fact wears its name and is said exactly once. */
  const fact = (k, val, note) => `<div class="cmfact"><span>${k}</span><b>${val}</b>${note ? `<em>${esc(note)}</em>` : ''}</div>`;
  const campRow = (x, action) => `<div class="crow">
      <b class="ell">${esc(x.name)}</b>
      <span class="cmeta ell">${esc(x.agreement)} · ${fmtDate(x.flight.starts)} – ${fmtDate(x.flight.ends)}</span>
      <span class="cfoot">
        ${statusPill(x.status)}
        <span class="cnum">${x.deal_type === 'impressions' && x.goal
          ? `<span title="${num(x.delivered)} of ${num(x.goal)}">${lk(x.delivered)} of ${lk(x.goal)}</span>`
          : 'Exclusivity'}</span>
        ${action || ''}
      </span>
    </div>`;

  const versions = c.pending ? `<div class="vswitch">
      <button class="${CM.view === 'air' ? 'on' : ''}" onclick="CM.view='air';CM.mode=null;paintCreative()">
        <b>Version ${c.version}</b><span>${esc(stateSaid(c.status))}</span></button>
      <button class="${CM.view === 'pending' ? 'on' : ''}" onclick="CM.view='pending';CM.mode=null;paintCreative()">
        <b>Version ${c.pending.version}</b><span>${esc(stateSaid(c.pending.status))}</span></button>
    </div>` : '';

  $('cmBody').innerHTML = `
    <div class="cmhead">
      <div class="cmwho">
        <b class="ell">${esc(c.name)} <button class="link quiet rename" onclick="renameCreative()">Rename</button></b>
        <span class="ell">${esc(v.file?.name || v.file?.text || '')}${c.version > 1 || c.pending ? ` · version ${v.version || 1}` : ''}</span>
      </div>
      ${statusPill(state)}
      <button class="x" onclick="closeSheet()">✕</button>
    </div>

    <div class="cmsplit">
      <div class="cmmedia">
        ${versions}
        <div class="cmstage" id="cmStage"></div>
        <p class="cmcap">${esc(behaviour)}</p>
      </div>

      <div class="cmside">
        <div class="cmscroll" id="cmScroll">
          ${CM.mode === 'edit' ? editDetailsHtml() : CM.mode === 'replace'
            ? `<div class="cmsec"><h4>Replace the file</h4><div id="up-cmrep"></div></div>` : `
          ${stateBlockHtml(c, v, state)}
          <div class="cmfacts">
            ${fact('Advertiser', esc(adv?.name || '—'), adv?.category)}
            ${fact('Ad type', esc(f?.name || c.format), placementsFor(c.format)[0]?.name)}
            ${fact('File', kindLabel, size)}
            ${fact('Website', v.landing_url ? `<a href="${esc(v.landing_url)}" target="_blank" rel="noopener">${esc(v.landing_url.replace(/^https:\/\//, ''))}</a>` : '<span class="q">None — a tap does nothing</span>')}
            ${fact('Language', c.language?.length ? esc(langNames(c.language)) : '<span class="q">Not said</span>')}
            ${fact('Offer ends', c.ends_on ? fmtDate(c.ends_on) : '<span class="q">No end date</span>', c.ends_on ? 'It stops airing by itself after this day' : '')}
            ${c.labels?.length ? fact('Labels', c.labels.map(l => `<span class="lbltag">${esc(l)}</span>`).join(' ')) : ''}
            ${c.notes ? fact('Note', esc(c.notes)) : ''}
            ${fact('Added', fmtDate(new Date(c.created_at).toISOString().slice(0, 10)), c.uploaded_by)}
          </div>
          <button class="link editdet" onclick="CM.mode='edit';paintCreative()">Edit details</button>

          <div class="cmsec">
            <h4>${(v.checks || []).some(x => !x.ok) ? 'Needs fixing' : 'Checks'}</h4>
            <div class="cmchecks">${(v.checks || []).map(x =>
              `<i class="chk ${x.ok ? 'ok' : 'no'}" title="${esc(x.label)}">${x.ok ? '✓' : '✗'} ${esc(x.detail)}</i>`).join('')}</div>
          </div>

          ${isSpot ? spotSectionHtml(v) : ''}

          <div class="cmsec">
            <h4>Running in ${c.used_by?.length ? `<i>${c.used_by.length}</i>` : ''}</h4>
            ${c.used_by?.length ? c.used_by.map(x => campRow(x)).join('')
              : '<div class="smallnote">Not on any campaign yet.</div>'}
          </div>

          ${c.placeable?.length ? `
          <div class="cmsec">
            <h4>Add to an open campaign</h4>
            ${c.placeable.map(x => campRow(x, `<button class="btn ghost small" onclick="attachHere('${x.id}')">Add</button>`)).join('')}
          </div>` : ''}

          <div class="cmsec">
            <h4>History</h4>
            <ol class="cmhist">${(c.history || []).slice().reverse().map(h => `<li>
              <span>${esc(h.changes.join(' · '))}</span><em>${esc(h.by)} · ${esc(ago(h.at))}</em></li>`).join('')}</ol>
          </div>

          <div class="cmmore">
            ${c.status !== 'archived' ? `<button class="link" onclick="startReplace()">Replace file</button>` : ''}
            ${c.pending ? `<button class="link" onclick="withdrawPending()">Withdraw version ${c.pending.version}</button>` : ''}
            ${c.status === 'archived' ? `<button class="link" onclick="restoreCreative()">Restore</button>`
              : `<button class="link" onclick="archiveCreative()">Archive</button>`}
            ${!c.used_by?.length ? `<button class="link danger" onclick="deleteCreative('${c.id}')">Delete</button>` : ''}
          </div>`}
        </div>
        <div class="cmfoot ${CM.mode === 'placing' ? 'col' : ''}" id="cmFoot">${footHtml(c, v, state)}</div>
      </div>
    </div>`;
  renderStage($('cmStage'), c.format, v.url, v.file, { bare: true });
  if (CM.mode === 'replace') mountReplace();
  if (CM.mode === 'edit') wireEditDetails();
  clearTimeout(CM.poll);
  if (c.status === 'processing' || c.pending?.status === 'processing') {
    CM.poll = setTimeout(() => { if ($('cmBody') && CM && !CM.mode) reloadCreative(); }, 2000);
  }
}

/* WHERE THIS VERSION STANDS — said once, at the top of the record. Ready says nothing: it airs. */
function stateBlockHtml(c, v, state) {
  const beside = CM.view === 'pending' ? ` · version ${c.version} keeps airing` : '';
  if (state === 'processing') return `<div class="cmstate wait">
    <b><i class="spin"></i>Slike is encoding it</b><span>On air when it finishes${beside}</span></div>`;
  if (state === 'needs fix') return `<div class="cmstate no"><b>Needs a fix</b>
    <span>${esc((v.encoding?.state === 'failed' ? [v.encoding.error] : (v.checks || []).filter(x => !x.ok).map(x => `${x.label}: ${x.detail}`)).join(' · '))}${beside}</span></div>`;
  if (state === 'ended') return `<div class="cmstate"><b>The offer ended on ${fmtDate(c.ends_on)}</b>
    <span>It no longer airs anywhere. Move the date if the offer was extended.</span></div>`;
  if (state === 'archived') return `<div class="cmstate"><b>Archived</b>
    <span>${esc(c.archived_by || '')} · ${esc(ago(c.archived_at))} — out of every list and picker, history kept.</span></div>`;
  return '';
}

/* A SPOT'S EXTRAS — the copies Slike made, and the agency's pixels. */
function spotSectionHtml(v) {
  const e = v.encoding || {};
  const copies = (e.renditions || []).map(x => `${x.height}p${x.kbps ? ` · ${(x.kbps / 1000).toFixed(x.kbps < 1000 ? 1 : 0)} Mbps` : ''}`);
  const px = v.trackers || [];
  return `<div class="cmsec">
      <h4>Copies for playback</h4>
      ${e.state === 'done' ? `<div class="cmchecks">${copies.map(x => `<i class="chk">${esc(x)}</i>`).join('')}</div>
        <div class="smallnote">Made by Slike · sound evened to ${e.loudness_out ?? -24} LUFS${e.stand_in ? ' · stand-ins in this demo world: each copy is the master' : ''}</div>`
        : e.state === 'failed' ? `<div class="smallnote warn">${esc(e.error || 'Slike could not encode it')}</div>`
        : '<div class="smallnote">Slike is making them.</div>'}
    </div>
    <div class="cmsec">
      <h4>The agency’s pixels ${px.length ? `<i>${px.length}</i>` : ''}</h4>
      ${px.length ? `<ul class="pxread">${px.map(t => `<li><b>${esc((S.trackEvents || []).find(e => e.id === t.event)?.name || t.event)}</b><span class="ell">${esc(t.url)}</span></li>`).join('')}</ul>`
        : '<div class="smallnote">None — Slike’s count is the only count.</div>'}
    </div>`;
}

/* THE ONE ACT this sheet exists for, given where the version in view stands. */
function footHtml(c, v, state) {
  if (CM.mode === 'edit') return `<span class="grow"></span>
    <button class="btn ghost" onclick="CM.mode=null;paintCreative()">Cancel</button>
    <button class="btn" onclick="saveDetails()">Save details</button>`;
  if (CM.mode === 'replace') return `<div class="cmacts" id="upfoot-cmrep" style="width:100%"></div>`;
  if (state === 'needs fix') return `<span class="grow"></span><button class="btn" onclick="startReplace()">Replace file</button>`;
  if (state === 'ended') return `<span class="cmnote">Change the offer date to put it back on air.</span>
    <span class="grow"></span><button class="btn" onclick="CM.mode='edit';paintCreative()">Change the date</button>`;
  if (state === 'archived') return `<span class="grow"></span><button class="btn" onclick="restoreCreative()">Restore</button>`;
  if (CM.mode === 'placing') return c.deals?.length
    ? `<label class="ulbl">Start a new campaign on</label>
       ${selectHtml('ucAg', c.deals.map(d => ({ value: d.id, label: d.name, note: `${fmtDate(d.starts)} – ${fmtDate(d.ends)}` })), { search: 'Search deals' })}
       <div class="cmacts"><button class="btn ghost" onclick="CM.mode=null;paintCreative()">Cancel</button>
         <button class="btn" onclick="startWithCreative('${c.id}')">Open the builder</button></div>`
    : `<span class="cmnote">${esc((S.advertisers || []).find(a => a.id === c.advertiser_id)?.name || 'This advertiser')} has no open deal — a campaign always sits under one.</span>
       <div class="cmacts"><button class="btn ghost" onclick="CM.mode=null;paintCreative()">Cancel</button>
         <button class="btn" onclick="closeSheet();newAgreement()">Create a deal</button></div>`;
  return `<button class="btn block" onclick="CM.mode='placing';paintCreative()">Use in a new campaign</button>`;
}

/* ---------- the record ---------- */

async function renameCreative() {
  const name = await askName({ title: 'Rename this creative', label: 'Name', value: CM.c.name, confirm: 'Rename' });
  if (!name || name === CM.c.name) return;
  const r = await API.creatives.update(CM.c.id, { name });
  if (!r.ok) return toast(r.body?.hint || 'Could not rename it', true);
  await refresh(); await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

/* Editing the details in place. Only the website and the pixels are something a viewer meets, so only
   they make a new version — on air the moment it is saved, like any other. */
const ED = {};
function editDetailsHtml() {
  const { c } = CM;
  const base = c.pending?.status === 'processing' ? c.pending : c;   // a new spot file with Slike takes them along
  Object.assign(ED, { language: [...(c.language || [])], labels: [...(c.labels || [])], notes: c.notes || '',
    ends_on: c.ends_on || null, landing_url: base.landing_url || '', trackers: JSON.parse(JSON.stringify(base.trackers || [])) });
  const isSpot = c.format === 'spot';
  return `<div class="cmsec editing">
    <h4>Details</h4>
    <div class="field"><label>Website</label>
      <input id="edUrl" type="url" value="${esc(ED.landing_url)}" placeholder="https://" oninput="ED.landing_url=this.value;edSync()">
      <span class="hint" id="edUrlHint"></span></div>
    <div class="field"><label>Language</label>${langPickerHtml('edLang', ED.language, "edLang('{v}')")}</div>
    <div class="field"><label>Offer ends</label>${offerPickerHtml('ed', () => ED.ends_on, v => { ED.ends_on = v; })}
      <span class="hint">It stops airing by itself after this day</span></div>
    <div class="field"><label>Labels</label>${labelsHtml('edLb', ED.labels)}</div>
    <div class="field"><label>Note</label><textarea rows="3" maxlength="600" oninput="ED.notes=this.value">${esc(ED.notes)}</textarea></div>
    ${isSpot ? `<div class="field"><label>The agency’s pixels</label>${pixelsHtml('ed:px', ED.trackers)}</div>` : ''}
  </div>`;
}
function wireEditDetails() { edSync(); }
function edLang(v) { ED.language = ED.language.includes(v) ? ED.language.filter(x => x !== v) : [...ED.language, v]; syncLangPicker('edLang', ED.language); }
function edSync() {
  const h = $('edUrlHint'); if (!h) return;
  const bad = ED.landing_url.trim() && !/^https:\/\/\S+$/i.test(ED.landing_url.trim());
  h.classList.toggle('err', !!bad);
  h.textContent = bad ? 'A full https:// address — the player will not open anything else' : '';
}
async function saveDetails() {
  const body = { language: ED.language, labels: ED.labels, notes: ED.notes.trim(), ends_on: ED.ends_on,
    landing_url: ED.landing_url.trim() || null };
  if (CM.c.format === 'spot') body.trackers = ED.trackers.filter(t => t.url.trim());
  const r = await API.creatives.update(CM.c.id, body);
  if (!r.ok) return toast(r.body?.hint || 'Could not save', true);
  CM.mode = null;
  await refresh();
  await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

/* ---------- a corrected file ---------- */

function startReplace() { CM.mode = 'replace'; paintCreative(); }
function mountReplace() {
  const u = makeUploader({ id: 'cmrep', mode: 'replace', format: CM.c.format, creative: CM.c,
    advertiser_id: CM.c.advertiser_id,
    onSaved: async () => { CM.mode = null; CM.view = 'pending'; await reloadCreative(); if (S.view === 'creatives') paintCreatives(); },
    onCancel: () => { CM.mode = null; paintCreative(); } });
  upPaint(u);
}
async function withdrawPending() {
  if (!await ask({ title: `Withdraw version ${CM.c.pending.version}?`, confirm: 'Withdraw it',
    body: `Version ${CM.c.version} carries on as it is. The withdrawn file stays in the history.` })) return;
  const r = await API.creatives.withdraw(CM.c.id);
  if (!r.ok) return toast(r.body?.hint || 'Could not withdraw it', true);
  CM.view = 'air'; await refresh(); await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

/* ---------- archive ---------- */

async function archiveCreative() {
  if (!await ask({ title: 'Archive this creative?', confirm: 'Archive it',
    body: 'It leaves the library and every picker, keeps its history, and comes back with one click.' })) return;
  const r = await API.creatives.archive(CM.c.id);
  if (!r.ok) return toast(r.body?.hint || 'Could not archive it', true);
  await refresh(); await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}
async function restoreCreative() {
  const r = await API.creatives.restore(CM.c.id);
  if (!r.ok) return toast(r.body?.hint || 'Could not restore it', true);
  await refresh(); await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

/* Adding it to a campaign that already exists is one call and one repaint — the sheet never closes,
   because the question "where is this running?" is exactly what it just answered. */

async function attachHere(campaignId) {
  const { c } = CM;
  const cur = await API.campaigns.get(campaignId);
  const existing = cur.ok ? (cur.body.creatives || []) : [];
  const r = await API.campaigns.update(campaignId, { creatives: [...existing, { creative_id: c.id }] });
  if (!r.ok) return toast(r.body?.hint || 'Could not add it', true);
  toast(c.status === 'processing' ? 'Added — on air when Slike finishes' : 'Added to the campaign');
  await refresh();
  CM.mode = null;
  await reloadCreative();
}
