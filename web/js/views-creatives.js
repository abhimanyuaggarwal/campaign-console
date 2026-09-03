/* ═════ views-creatives.js — Creatives listing + the creative sheet (running-in / could-also-run-on, inline placement). ═════ */

function viewCreatives() {
  $('main').innerHTML = `
    <div class="head"><h1 class="grow">Creatives</h1>
      <button class="btn primary" onclick="uploadCreative()">Upload</button></div>
    <div class="card">
      ${toolbarHtml('creatives', { placeholder: 'Search creatives, advertisers, file names…', dates: 'added',
        fields: [
          { k: 'format', name: 'Format', options: [{ value: '', label: 'Any format' },
            ...(S.formats || []).map(f => ({ value: f.id, label: f.name }))] },
          { k: 'use', name: 'In use', options: [{ value: '', label: 'Used or not' },
            { value: 'yes', label: 'In use' }, { value: 'no', label: 'Not used' }] },
        ] })}
      <div id="list-creatives"></div>
    </div>`;
  REPAINT.creatives = paintCreatives;
  paintCreatives();
}

function paintCreatives() {
  const { q, format, use, dates } = FL.creatives;
  const advName = id => (S.advertisers || []).find(a => a.id === id)?.name || '';
  const all = S.creatives;
  const rows = all.filter(c =>
    matches(q, hay(c.name, advName(c.advertiser_id), c.file?.name, c.file?.text, formatName(c.format)))
    && (!format || c.format === format)
    && (!use || (use === 'yes' ? c.used_by > 0 : !c.used_by))
    && inDateFilter(dates, c, 'added'));
  paintCount('creatives', rows.length, all.length);
  const kindOf = c => c.file?.text ? 'Text' : c.file?.kind === 'video' ? 'Video'
    : c.file?.kind === 'gif' ? 'GIF' : 'Still';
  $('list-creatives').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Name</th><th>Advertiser</th><th>Format</th><th>Added</th>
          <th>Used by</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows.map(c => `
          <tr class="click" onclick="peekCreative('${c.id}')">
            <td><div class="rowsplit">${thumb(c)}<div class="grow"><b>${esc(c.name)}</b>
              <div class="smallnote ell">${esc(c.file?.name || c.file?.text || '')}</div></div></div></td>
            <td>${esc(advName(c.advertiser_id))}</td>
            <td>${esc(formatName(c.format))}<div class="smallnote">${kindOf(c)}</div></td>
            <td title="${new Date(c.created_at).toLocaleString('en-IN')}">${fmtDate(new Date(c.created_at).toISOString().slice(0, 10))}</td>
            <td>${c.used_by ? `${c.used_by} campaign${c.used_by > 1 ? 's' : ''}` : '<span class="smallnote">not used</span>'}</td>
            <td>${statusPill(c.status)}</td>
            <td class="rowact">${c.used_by ? '' :
              `<button class="link quiet" title="Only a creative no campaign uses can be deleted"
                onclick="event.stopPropagation();deleteCreative('${c.id}')">Delete</button>`}</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? '<div class="empty"><b>Nothing matches</b>No creative fits that search and those filters.</div>'
      : `<div class="empty"><b>No creatives yet</b>
          <button class="btn primary" style="margin-top:10px" onclick="uploadCreative()">Upload a creative</button></div>`;
}

async function deleteCreative(id) {
  if (!await ask({ title: 'Delete this creative?', danger: true, confirm: 'Delete it',
    body: 'The file is removed from the library. Campaigns already using it are unaffected.' })) return;
  const r = await API.creatives.remove(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not delete it', true);
  await refresh(); go('creatives'); toast('Creative deleted');
}

/* A creative shown inside a player, not on its own. The scene behind it is a stand-in for whatever
   is on air — but it carries a scorecard, because "does the band cover the scorecard" is the question
   an L-band preview exists to answer. Geometry comes from the file's own dimensions. */

let CM = null;                                  // the creative currently open

async function peekCreative(id) {
  const r = await API.creatives.get(id);
  if (!r.ok) return toast('Creative not found', true);
  CM = { c: r.body, placing: false };
  openSheet('<div class="cmodal" id="cmBody"></div>', true);
  $('sheet').classList.add('cwide');
  paintCreative();
}

function paintCreative() {
  const { c } = CM;
  const adv = (S.advertisers || []).find(a => a.id === c.advertiser_id);
  const failed = (c.checks || []).filter(x => !x.ok);
  const kindLabel = c.file?.text ? 'Text line'
    : c.file?.kind === 'video' ? 'Video' : c.file?.kind === 'gif' ? 'Animated GIF' : 'Still image';
  // what a viewer actually experiences — the thing a filename cannot say
  const behaviour = c.file?.text ? 'Crawls along the lower third while the programme plays.'
    : c.file?.kind === 'video' ? `Muted — loops to fill the booked hold${c.file.duration_s ? ` · ${(+c.file.duration_s).toFixed(1)}s clip` : ''}.`
    : c.file?.kind === 'gif' ? 'Loops silently while it is held.'
    : c.format === 'ticker' ? 'A drawn strip that crawls along the lower third.'
    : c.format === 'lband' ? 'Frames the picture; the programme keeps playing in the corner.'
    : 'Held over the picture for the booked time.';
  const size = c.file?.width ? `${c.file.width} × ${c.file.height}` : c.file?.text ? `${[...c.file.text].length} characters` : '';

  /* Every fact wears its name and is said exactly once — the header carries identity, this
     carries the record. */
  const fact = (k, v, note) => `<div class="cmfact"><span>${k}</span><b>${v}</b>${
    note ? `<em>${esc(note)}</em>` : ''}</div>`;

  /* In a narrow column a campaign reads as a small stack, not a wide row: what it is on top,
     then its state and the one action it offers. */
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

  /* SIXTY / FORTY. The player is the hero and never scrolls — you keep watching it while you read.
     Everything you might DO lives in the right column, which scrolls on its own and keeps its
     action pinned at the foot, so the thing this sheet exists for is never out of reach. */
  const placing = CM.placing && c.status === 'ready';
  $('cmBody').innerHTML = `
    <div class="cmhead">
      <div class="cmwho">
        <b class="ell">${esc(c.name)}</b>
        <span class="ell">${esc(c.file?.name || c.file?.text || '')}</span>
      </div>
      ${failed.length ? `<span class="cmbad" title="${esc(failed.map(x => x.detail).join(' — '))}">Refused</span>`
        : '<span class="cmok">✓ Cleared to air</span>'}
      <button class="x" onclick="closeSheet()">✕</button>
    </div>

    <div class="cmsplit">
      <div class="cmmedia">
        <div class="cmstage" id="cmStage"></div>
        <p class="cmcap">${esc(behaviour)}</p>
      </div>

      <div class="cmside">
        <div class="cmscroll">
          <div class="cmfacts">
            ${fact('Advertiser', esc(adv?.name || '—'), adv?.category)}
            ${fact('Ad type', esc(formatName(c.format)), placementsFor(c.format)[0]?.name)}
            ${fact('File', kindLabel, [size, c.file?.duration_s ? `${(+c.file.duration_s).toFixed(1)}s` : '',
              c.file?.bytes ? kb(c.file.bytes) : ''].filter(Boolean).join(' · '))}
            ${fact('Added', fmtDate(new Date(c.created_at).toISOString().slice(0, 10)), c.uploaded_by)}
            ${c.trackers?.length ? fact('Tracking', `${c.trackers.length} pixel${c.trackers.length > 1 ? 's' : ''}`,
              c.trackers.map(t => t.event).join(', ')) : ''}
          </div>

          <div class="cmsec">
            <h4>${failed.length ? 'Needs fixing' : 'Checks'}</h4>
            <div class="cmchecks">${(c.checks || []).map(x =>
              `<i class="chk ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'} ${esc(x.detail)}</i>`).join('')}</div>
          </div>

          <div class="cmsec">
            <h4>Running in ${c.used_by?.length ? `<i>${c.used_by.length}</i>` : ''}</h4>
            ${c.used_by?.length ? c.used_by.map(x => campRow(x)).join('')
              : '<div class="smallnote">Not on any campaign yet.</div>'}
          </div>

          ${c.status === 'ready' && c.placeable?.length ? `
          <div class="cmsec">
            <h4>Add to an open campaign</h4>
            ${c.placeable.map(x => campRow(x, `<button class="btn sm" onclick="attachHere('${x.id}')">Add</button>`)).join('')}
          </div>` : ''}
        </div>

        ${c.status !== 'ready'
          ? '<div class="cmfoot"><span class="cmnote">A refused file cannot be attached until it is replaced.</span></div>'
          : placing ? `
          <div class="cmfoot col">
            <label class="ulbl">Start a new campaign on</label>
            ${c.deals?.length
              ? `${selectHtml('ucAg', c.deals.map(d => ({ value: d.id, label: d.name, note: `${fmtDate(d.starts)} – ${fmtDate(d.ends)}` })), { search: 'Search deals' })}
                 <div class="cmacts"><button class="btn" onclick="CM.placing=false;paintCreative()">Cancel</button>
                   <button class="btn primary" onclick="startWithCreative('${c.id}')">Open the builder</button></div>`
              : `<span class="cmnote">${esc(adv?.name || 'This advertiser')} has no open deal — a campaign always sits under one.</span>
                 <div class="cmacts"><button class="btn" onclick="CM.placing=false;paintCreative()">Cancel</button>
                   <button class="btn primary" onclick="closeSheet();newAgreement()">Create a deal</button></div>`}
          </div>` : `
          <div class="cmfoot col">
            <button class="btn primary block" onclick="CM.placing=true;paintCreative()">Use in a new campaign</button>
          </div>`}
      </div>
    </div>`;
  renderStage($('cmStage'), c.format, c.url, c.file, { bare: true });
}

/* Adding it to a campaign that already exists is one call and one repaint — the sheet never closes,
   because the question "where is this running?" is exactly what it just answered. */

async function attachHere(campaignId) {
  const { c } = CM;
  const cur = await API.campaigns.get(campaignId);
  const existing = cur.ok ? (cur.body.creatives || []) : [];
  const r = await API.campaigns.update(campaignId, { creatives: [...existing, { creative_id: c.id }] });
  if (!r.ok) return toast(r.body?.hint || 'Could not add it', true);
  toast('Added to the campaign');
  await refresh();
  const again = await API.creatives.get(c.id);
  if (again.ok) { CM.c = again.body; CM.placing = false; paintCreative(); }
}

/* A deal, glanced at without leaving the screen you are on. Minimal on purpose: whose it is, when it
   runs, and what is already booked on it — the three things a clash makes you wonder. */
/* The deal, whole, in the sheet — everything a clash or a question makes you wonder, so nothing
   forces a navigation away from the work in hand. */
