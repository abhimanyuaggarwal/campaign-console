/* ═════ views-creatives.js — the creative library, its review queue, and the creative sheet. ═════

   30 Nov 2026 (user calls): a creative airs only once ad-ops has approved it; a corrected file is a
   new version of the same creative and the approved one keeps airing until it is approved; each one
   carries a language, labels, a note, the day its offer ends and a website. The library is therefore
   also a work queue — "Needs review" is one click from the head — and the sheet is where a reviewer
   looks, decides and says why. */

/* What the library calls a status, in the order a person works through them. "Needs review" covers
   a new upload and a replacement waiting beside a live one: both are a reviewer's to do. */
const needsReview = c => c.status === 'in review' || c.pending?.status === 'in review';
const CR_STATUS = [
  { value: 'review', label: 'Needs review', test: needsReview },
  { value: 'ready', label: 'Ready' }, { value: 'processing', label: 'Processing' },
  { value: 'rejected', label: 'Rejected' }, { value: 'refused', label: 'Refused' },
  { value: 'ended', label: 'Offer ended' }, { value: 'archived', label: 'Archived' },
];
const langNames = ids => (ids || []).map(l => (S.languages || []).find(x => x.id === l)?.name || l).join(', ');

function viewCreatives() {
  const queue = S.creatives.filter(needsReview).length;
  $('main').innerHTML = `
    <div class="page-head"><h1>Creatives</h1>
      <span id="crQueue">${queueButton(queue)}</span>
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

const queueButton = n => n
  ? `<button class="btn ghost queuebtn ${FL.creatives.status === 'review' ? 'on' : ''}" onclick="reviewQueue()">Needs review <b>${n}</b></button>` : '';

/* The queue is a filter, not a second screen — the same list, narrowed to what waits for a person. */
function reviewQueue() {
  const v = FL.creatives.status === 'review' ? '' : 'review';
  pickOption('f-creatives-status', v, true);
  setFilter('creatives', 'status', v);
}

let crPoll = null;

function paintCreatives() {
  const { q, format, use, status, lang, dates } = FL.creatives;
  const advName = id => (S.advertisers || []).find(a => a.id === id)?.name || '';
  // archived creatives leave the library unless that is what is being looked for
  const all = S.creatives.filter(c => status === 'archived' || c.status !== 'archived');
  const st = CR_STATUS.find(s => s.value === status);
  const rows = all.filter(c =>
    matches(q, hay(c.name, advName(c.advertiser_id), c.file?.name, c.file?.text, formatName(c.format), ...(c.labels || [])))
    && (!format || c.format === format)
    && (!lang || (c.language || []).includes(lang))
    && (!st || (st.test ? st.test(c) : c.status === st.value))
    && (!use || (use === 'yes' ? c.used_by > 0 : !c.used_by))
    && inDateFilter(dates, c, 'added'));
  paintCount('creatives', rows.length, all.length);
  const qb = $('crQueue');
  if (qb) qb.innerHTML = queueButton(S.creatives.filter(needsReview).length);
  const kindOf = c => c.file?.text ? 'Text' : c.format === 'spot' ? 'Film'
    : c.file?.kind === 'video' ? 'Clip' : c.file?.kind === 'gif' ? 'GIF' : 'Still';
  const len = c => c.file?.duration_s ? ` · ${(+c.file.duration_s).toFixed(0)}s` : '';
  /* the status, and under it whatever waits beside it — "Ready · version 2 in review" */
  const stateCell = c => `${statusPill(c.status)}${c.pending
    ? `<div class="smallnote">version ${c.pending.version} ${esc(c.pending.status === 'in review' ? 'waits for approval' : c.pending.status)}</div>`
    : c.status === 'rejected' && c.review?.reason_name ? `<div class="smallnote ell" title="${esc(c.review.note || '')}">${esc(c.review.reason_name)}</div>`
    : c.status === 'ended' ? `<div class="smallnote">offer ended ${fmtDate(c.ends_on)}</div>`
    : c.ends_on && c.status === 'ready' ? `<div class="smallnote">offer ends ${fmtDate(c.ends_on)}</div>` : ''}`;
  $('list-creatives').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Name</th><th>Advertiser</th><th>Ad type</th><th>Language</th><th>Added</th>
          <th>Used by</th><th>Status</th><th></th></tr></thead>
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
            <td class="rowact">${needsReview(c)
              ? `<button class="btn ghost small" onclick="event.stopPropagation();peekCreative('${c.id}')">Review</button>` : ''}</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? `<div class="empty"><b>${status === 'review' ? 'Nothing waiting for review' : 'Nothing matches'}</b>${status === 'review'
          ? 'Every creative uploaded has been looked at.' : 'No creative fits that search and those filters.'}</div>`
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
   with its sound. Left, the version being looked at; right, the record, what to decide, and what
   happened to it. The one act it exists for is pinned at the foot. */

let CM = null;                                  // { c, view: 'air'|'pending', mode: null|'placing'|'edit'|'replace' }

async function peekCreative(id) {
  const r = await API.creatives.get(id);
  if (!r.ok) return toast('Creative not found', true);
  // a replacement waiting for a reviewer is the thing to look at; otherwise what is on air
  CM = { c: r.body, view: r.body.pending ? 'pending' : 'air', mode: null };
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

/* The version in view: the replacement waiting, or the one on air. Both carry the same fields. */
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
        <b>Version ${c.version}</b><span>${c.status === 'ready' ? 'on air' : esc(c.status)}</span></button>
      <button class="${CM.view === 'pending' ? 'on' : ''}" onclick="CM.view='pending';CM.mode=null;paintCreative()">
        <b>Version ${c.pending.version}</b><span>${esc(c.pending.status === 'in review' ? 'waits for approval' : c.pending.status)}</span></button>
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

/* WHERE THIS VERSION STANDS — said once, at the top of the record, with the way forward. */
function stateBlockHtml(c, v, state) {
  const r = v.review || {};
  const by = v.version_by || c.uploaded_by;
  if (state === 'in review') return `<div class="cmstate review">
    <b>Waiting for approval</b>
    <span>Uploaded by ${esc(by)} · ${esc(ago(v.version_at || c.created_at))}${CM.view === 'pending'
      ? ` · ${esc((v.changes || []).join(', '))}. Version ${c.version} keeps airing until this is approved.`
      : '. Look at it in the player, then approve it or say what to fix.'}</span></div>`;
  if (state === 'processing') return `<div class="cmstate wait">
    <b><i class="spin"></i>Slike is preparing it</b>
    <span>Copies for every connection, and the sound evened to ${S.formats.find(x => x.id === 'spot')?.loudness_target ?? -24} LUFS. It comes to review on its own when Slike is done.</span></div>`;
  if (state === 'rejected') return `<div class="cmstate no">
    <b>Rejected — ${esc(r.reason_name || 'no reason given')}</b>
    ${r.note ? `<span class="said">“${esc(r.note)}”</span>` : ''}
    <span>${esc(r.by || '')} · ${esc(ago(r.at))}${CM.view === 'pending' ? ` · version ${c.version} carries on airing` : ''}</span>
    <button class="link" onclick="startReplace()">Replace the file</button></div>`;
  if (state === 'refused') return `<div class="cmstate no"><b>Did not pass its checks</b>
    <span>${esc((v.encoding?.state === 'failed' ? [v.encoding.error] : (v.checks || []).filter(x => !x.ok).map(x => `${x.label}: ${x.detail}`)).join(' · '))}</span></div>`;
  if (state === 'ended') return `<div class="cmstate"><b>The offer ended on ${fmtDate(c.ends_on)}</b>
    <span>It no longer airs anywhere. Move the date if the offer was extended.</span></div>`;
  if (state === 'archived') return `<div class="cmstate"><b>Archived</b>
    <span>${esc(c.archived_by || '')} · ${esc(ago(c.archived_at))} — out of every list and picker, history kept.</span></div>`;
  if (state === 'ready' && r.by) return `<div class="cmstate ok"><b>✓ Approved</b>
    <span>by ${esc(r.by)} · ${esc(ago(r.at))}</span></div>`;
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
  if (state === 'in review') return `<span class="grow"></span>
    <button class="btn danger" onclick="rejectCreative()">Reject…</button>
    <button class="btn" onclick="approveCreative()">Approve${CM.view === 'pending' ? ` version ${v.version}` : ''}</button>`;
  if (state === 'processing') return '<span class="cmnote">It can be approved once Slike has finished.</span>';
  if (state === 'rejected' || state === 'refused') return `<span class="cmnote">A ${state} file cannot air until it is replaced.</span>
    <span class="grow"></span><button class="btn" onclick="startReplace()">Replace file</button>`;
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

/* ---------- deciding ---------- */

async function approveCreative() {
  const r = await API.creatives.approve(CM.c.id);
  if (!r.ok) return toast(r.body?.hint || 'Could not approve it', true);
  await refresh();
  CM.view = 'air';
  await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

async function rejectCreative() {
  const said = await askReject(CM.c.format);
  if (!said) return;
  const r = await API.creatives.reject(CM.c.id, said.reason, said.note);
  if (!r.ok) return toast(r.body?.hint || 'Could not reject it', true);
  await refresh();
  await reloadCreative();
  if (S.view === 'creatives') paintCreatives();
}

/* WHY NOT — our own dialog (no native ones): the reasons as a list to pick one from, and a line to
   say what to fix. "Something else" needs the line; the others take it if there is more to say. */
let REJ = null;
function askReject(format) {
  const reasons = (S.rejectReasons || []).filter(r => !r.only || r.only.includes(format));
  return new Promise(res => {
    askResolve = res;
    REJ = { v: null, needs: false };
    let el = $('askbox');
    if (!el) { el = document.createElement('div'); el.id = 'askbox'; el.className = 'askwrap'; document.body.appendChild(el); }
    el.innerHTML = `<div class="askcard rej" role="dialog" aria-modal="true">
      <h3>What needs fixing?</h3>
      <p>The person who uploaded it sees this, so they can send a corrected file.</p>
      <div class="rejlist">${reasons.map(r => `<button class="ropt" data-v="${r.id}" data-note="${r.needs_note ? 1 : ''}"
        onclick="rejPick(this)"><i></i>${esc(r.name)}</button>`).join('')}</div>
      <label class="asklbl" for="rejNote">Say what to change <span id="rejNeed">— optional</span></label>
      <textarea id="rejNote" rows="2" maxlength="400" oninput="rejSync()" placeholder="e.g. make the price line twice the size"></textarea>
      <div class="askways">
        <button class="btn ghost" onclick="askDone(null)">Cancel</button>
        <button class="btn danger solid" id="rejGo" disabled
          onclick="askDone({ reason: REJ.v, note: $('rejNote').value.trim() })">Reject</button>
      </div></div>`;
    el.hidden = false;
    el.onmousedown = e => { if (e.target === el) askDone(null); };
  });
}
function rejPick(b) {
  REJ.v = b.dataset.v; REJ.needs = !!b.dataset.note;
  document.querySelectorAll('.rejlist .ropt').forEach(x => x.classList.toggle('on', x === b));
  $('rejNeed').textContent = REJ.needs ? '— needed for “Something else”' : '— optional';
  rejSync();
}
function rejSync() { $('rejGo').disabled = !REJ.v || (REJ.needs && !$('rejNote').value.trim()); }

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
   they come back as a new version waiting for approval — the sheet says so before you save. */
const ED = {};
function editDetailsHtml() {
  const { c } = CM;
  const base = c.pending || c;
  Object.assign(ED, { language: [...(c.language || [])], labels: [...(c.labels || [])], notes: c.notes || '',
    ends_on: c.ends_on || null, landing_url: base.landing_url || '', trackers: JSON.parse(JSON.stringify(base.trackers || [])) });
  const isSpot = c.format === 'spot';
  return `<div class="cmsec editing">
    <h4>Details</h4>
    <div class="field"><label>Website</label>
      <input id="edUrl" type="url" value="${esc(ED.landing_url)}" placeholder="https://" oninput="ED.landing_url=this.value;edSync()">
      <span class="hint" id="edUrlHint">Where a tap takes the viewer. A new website is approved before it airs.</span></div>
    <div class="field"><label>Language</label>${langPickerHtml('edLang', ED.language, "edLang('{v}')")}</div>
    <div class="field"><label>Offer ends</label>${offerPickerHtml('ed', () => ED.ends_on, v => { ED.ends_on = v; })}
      <span class="hint">It stops airing by itself after this day</span></div>
    <div class="field"><label>Labels</label>${labelsHtml('edLb', ED.labels)}</div>
    <div class="field"><label>Note</label><textarea rows="3" maxlength="600" oninput="ED.notes=this.value">${esc(ED.notes)}</textarea></div>
    ${isSpot ? `<div class="field"><label>The agency’s pixels</label>${pixelsHtml('ed:px', ED.trackers)}
      <span class="hint">New pixels are approved before they fire.</span></div>` : ''}
  </div>`;
}
function wireEditDetails() { edSync(); }
function edLang(v) { ED.language = ED.language.includes(v) ? ED.language.filter(x => x !== v) : [...ED.language, v]; syncLangPicker('edLang', ED.language); }
function edSync() {
  const h = $('edUrlHint'); if (!h) return;
  const bad = ED.landing_url.trim() && !/^https:\/\/\S+$/i.test(ED.landing_url.trim());
  h.classList.toggle('err', !!bad);
  h.textContent = bad ? 'A full https:// address — the player will not open anything else'
    : 'Where a tap takes the viewer. A new website is approved before it airs.';
}
async function saveDetails() {
  const body = { language: ED.language, labels: ED.labels, notes: ED.notes.trim(), ends_on: ED.ends_on,
    landing_url: ED.landing_url.trim() || null };
  if (CM.c.format === 'spot') body.trackers = ED.trackers.filter(t => t.url.trim());
  const r = await API.creatives.update(CM.c.id, body);
  if (!r.ok) return toast(r.body?.hint || 'Could not save', true);
  CM.mode = null;
  await refresh();
  CM.view = r.body.pending ? 'pending' : 'air';
  await reloadCreative();
  if (r.body.pending && r.body.pending.status === 'in review' && !CM.c.pending?.changes?.includes('New file')) toast('Saved · the change waits for approval');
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
  toast(c.status === 'ready' ? 'Added to the campaign' : 'Added — it airs once approved');
  await refresh();
  CM.mode = null;
  await reloadCreative();
}
