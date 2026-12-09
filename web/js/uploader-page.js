/* ═════ uploader-page.js — Creatives › Upload: the grid a trafficker works a delivery in. ═════

   8 Dec 2026 (user review: "the upload creative option feels too weird … not maturely and sleekly
   designed for enterprise"; call: the enterprise grid). The same uploader (uploader.js reads, checks and
   saves); this is only how the page lays it out:
     · the advertiser is a field, with the campaign to add them to beside it — or none;
     · one table row per file: tick · picture · name · type · checks · language · website · offer ends;
     · tick rows and one bar fills them all — language, website, offer end, a label — or removes them;
     · a row opens in the side sheet: the file in the player, every check, its labels, note and pixels;
     · Save approves (decision 2); with a campaign chosen the page ends on that campaign's Creatives &
       rotation card with them on it, else on the step that offers the advertiser's campaigns.
   Painted in parts — setup, bar, head, rows — and nothing repaints the field being typed in.       */

const I_TICK = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2 5 8.6l4.5-5"/></svg>';
const I_DASH = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h6"/></svg>';

// a box is for a checklist — ticking files for one bar to fill is one
const ckbHtml = (state, onclick, label) => `<button class="ckb" role="checkbox" aria-checked="${state}" aria-label="${esc(label)}"
  onclick="event.stopPropagation();${onclick}">${state === 'true' ? I_TICK : state === 'mixed' ? I_DASH : ''}</button>`;

const MIME_WORD = { 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/gif': 'GIF', 'video/mp4': 'MP4', 'video/quicktime': 'MOV' };

/* ---------- the page ---------- */

function upPaintPage(u) {
  const host = $(`up-${u.id}`);
  if (!host) return;
  if (u.stage === 'done') { host.innerHTML = doneHtml(u); return; }
  host.innerHTML = `<div class="ul m-page" id="ul-${u.id}">
    <input type="file" id="fi-${u.id}" multiple accept="${esc(upAccept(u))}" hidden>
    <section class="card ul-setup" id="setup-${u.id}"></section>
    ${u.rows.length ? `<section class="card ul-files">
        <div class="ul-bar" id="bar-${u.id}"></div>
        <div class="ul-table" role="table" aria-label="Files">
          <div class="ul-hd" id="hd-${u.id}" role="row"></div>
          ${u.rows.map(r => `<div class="ul-row" id="row-${u.id}-${r.key}" role="row" data-peek="up-${r.key}"></div>`).join('')}
        </div>
      </section>` : upDropHtml(u)}
  </div>`;
  upWire(u);
  upPaintSetup(u);
  upPaintBar(u, true);
  upPaintHd(u);
  u.rows.forEach(r => upPaintRow(u, r));
  upPaintFoot(u);
}

/* Empty: the drop, and what each ad type takes — its size, its files, its template. Facts, no prose. */
function upDropHtml(u) {
  const spec = f => {
    const m = f.media ? Object.values(f.media) : [f.artwork || f];
    const types = [...new Set(m.flatMap(x => x.accepts || []).map(t => MIME_WORD[t]).filter(Boolean))];
    const v = f.media?.video;
    const len = v?.max_seconds ? (v.min_seconds ? `${v.min_seconds}–${v.max_seconds} s` : `≤ ${v.max_seconds} s`) : '';
    return `<div class="ul-spec"><b>${esc(f.name)}</b><span>${esc(f.ideal || '')}</span>
      <span>${esc(types.join(' · '))}${len ? ` · ${len}` : ''}</span>
      <a href="${API.formats.templateUrl(f.id)}" download onclick="event.stopPropagation()">${f.id === 'spot' ? 'Safe-area guide' : 'Template'}</a></div>`;
  };
  return `<div class="ul-drop" id="dz-${u.id}" tabindex="0" role="button">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>
      <b>Drop the creatives</b>
      <span class="ul-dropacts"><span class="btn ghost small">Choose files</span>
        <button class="btn ghost small" onclick="event.stopPropagation();upTypeTicker('${u.id}')">Type a ticker</button></span>
      <span class="ul-max">Up to ${MAX_FILES} at a time</span>
    </div>
    <div class="ul-specs">${S.formats.map(spec).join('')}</div>`;
}

/* THE SETUP — whose they are, and where they go. The campaign is optional: none keeps them in the
   library. Only that advertiser's campaigns that have not ended are offered. */
function upPaintSetup(u) {
  const host = $(`setup-${u.id}`);
  if (!host) return;
  const camps = upCampsFor(u);
  const campCtl = !u.advertiser_id
    ? `<div class="picker"><button class="pickbtn" disabled title="Choose the advertiser first"><span class="lbl">None</span><span class="ch">▾</span></button></div>`
    : selectHtml('upCamp', [{ value: '', label: 'None' }, ...camps.map(c => ({ value: c.id, label: c.name,
        note: `${formatName(c.format)} · ${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}` }))],
      { value: u.campaign_id, search: 'Search campaigns', onPick: v => { u.campaign_id = v; upPaintSetupHint(u); } });
  host.innerHTML = `
    <div class="field ul-f ${u.advertiser_id ? '' : 'unset'}"><label>Advertiser</label>${selectHtml('adv-page',
      S.advertisers.map(a => ({ value: a.id, label: a.name })),
      { value: u.advertiser_id, placeholder: 'Choose', search: 'Search advertisers', onPick: v => upSetAdvertiser(u.id, v) })}</div>
    <div class="field ul-f"><label>Add to campaign</label>${campCtl}<span class="hint" id="upCampHint"></span></div>`;
  upPaintSetupHint(u);
}

function upCampsFor(u) {
  return (u.allCamps || []).filter(c => c.advertiser_id === u.advertiser_id && c.phase !== 'ended')
    .sort((a, b) => (a.flight.starts < b.flight.starts ? -1 : 1));
}

// which of the files the chosen campaign will take — it plays one ad type
function upPaintSetupHint(u) {
  const el = $('upCampHint');
  if (!el) return;
  const c = u.campaign_id && (u.allCamps || []).find(x => x.id === u.campaign_id);
  const ok = saveable(u);
  const fits = c ? ok.filter(r => r.format === c.format).length : 0;
  el.textContent = c && ok.length ? `Takes ${fits} of ${ok.length} — ${typeWord(formatName(c.format))}s only` : '';
  el.classList.toggle('warn', !!c && ok.length > 0 && fits === 0);
}

async function upLoadAllCamps(u) {
  const r = await API.campaigns.list();
  u.allCamps = r.ok ? r.body.campaigns : [];
  if (UPLOADERS[u.id] === u && u.stage !== 'done') upPaintSetup(u);
}

/* THE BAR — the files counted by state; with rows ticked, the one place that fills them all. It paints
   when the ticks change and otherwise only its count moves, so the website being typed keeps its caret. */
function upPaintBar(u, force) {
  const host = $(`bar-${u.id}`);
  if (!host) return;
  const ticked = u.rows.filter(r => u.ticked.has(r.key));
  const mode = ticked.length ? 'bulk' : 'count';
  if (!force && mode === 'bulk' && host.dataset.mode === 'bulk') { $('bk-n').textContent = `${ticked.length} selected`; return; }
  host.dataset.mode = mode;
  if (mode === 'count') {
    const pass = saveable(u).length, reading = u.rows.filter(r => r.state === 'reading').length;
    const fix = u.rows.filter(r => problemsOf(u, r)).length;
    host.innerHTML = `<b class="ul-n">${u.rows.length} ${u.rows.length === 1 ? 'file' : 'files'}</b>
      ${reading ? `<span class="pill"><i class="spin"></i>Reading ${reading}</span>` : ''}
      ${pass ? `<span class="pill green"><i class="dot"></i>${pass} ready to save</span>` : ''}
      ${fix ? `<span class="pill red"><i class="dot"></i>${fix} to fix</span>` : ''}
      <span class="grow"></span>
      <button class="btn ghost small" onclick="upTypeTicker('${u.id}')">Type a ticker</button>
      <button class="btn ghost small" onclick="upPick('${u.id}')">Add files</button>`;
    return;
  }
  const ok = ticked.filter(rowPasses);
  const langs = (S.languages || []).map(l => l.id).filter(l => ok.length && ok.every(r => r.details.language.includes(l)));
  const ends = ok.length && ok.every(r => r.details.ends_on === ok[0].details.ends_on) ? ok[0].details.ends_on : null;
  const off = ok.length ? '' : 'disabled title="None of these passes its checks"';
  host.innerHTML = `<b class="ul-n" id="bk-n">${ticked.length} selected</b>
    <span class="ul-bk ${ok.length ? '' : 'off'}">
      <span class="ul-bkf"><span class="k">Language</span>${langPickerHtml('bk-lang', langs, `upBulkLang('${u.id}','{v}')`)}</span>
      <span class="ul-bkf"><span class="k">Website</span><input id="bk-url" class="ul-bkin" placeholder="https://" ${off}
        onkeydown="if(event.key==='Enter'){event.preventDefault();upBulkUrl('${u.id}')}"><button class="btn ghost small" ${off} onclick="upBulkUrl('${u.id}')">Set</button></span>
      <span class="ul-bkf"><span class="k">Offer ends</span>${offerPickerHtml(`bulk-${u.id}`, () => ends, v => upBulkEnds(u.id, v), () => { closePickers(); upPaintBar(u, true); })}</span>
      <span class="ul-bkf"><span class="k">Label</span><input id="bk-lbl" class="ul-bkin sm" placeholder="Add" maxlength="24" ${off}
        onkeydown="if(event.key==='Enter'||event.key===','){event.preventDefault();upBulkLabel('${u.id}')}"></span>
    </span>
    <span class="grow"></span>
    <button class="link danger" onclick="upBulkRemove('${u.id}')">Remove ${ticked.length}</button>
    <button class="ul-clear" aria-label="Clear the selection" onclick="upTickNone('${u.id}')">${I_X}</button>`;
}

/* ---------- ticking ---------- */

const tickState = u => (!u.ticked.size ? 'false' : u.ticked.size === u.rows.length ? 'true' : 'mixed');

function upTick(id, key) {
  const u = UPLOADERS[id];
  if (u.ticked.has(key)) u.ticked.delete(key); else u.ticked.add(key);
  upAfterTick(u);
}
function upTickAll(id) {
  const u = UPLOADERS[id];
  u.ticked = tickState(u) === 'true' ? new Set() : new Set(u.rows.map(r => r.key));
  upAfterTick(u);
}
function upTickNone(id) { const u = UPLOADERS[id]; u.ticked = new Set(); upAfterTick(u); }
function upAfterTick(u) {
  u.rows.forEach(r => {
    const row = $(`row-${u.id}-${r.key}`);
    row?.classList.toggle('ticked', u.ticked.has(r.key));
    const b = row?.querySelector('.ckb');
    if (b) { const on = u.ticked.has(r.key); b.setAttribute('aria-checked', String(on)); b.innerHTML = on ? I_TICK : ''; }
  });
  upPaintHd(u);
  upPaintBar(u, true);
}

/* ---------- the bar's acts: on the ticked files that pass ---------- */

const bulkRows = u => u.rows.filter(r => u.ticked.has(r.key) && rowPasses(r));

function upBulkLang(id, l) {
  const u = UPLOADERS[id], ok = bulkRows(u);
  const on = ok.every(r => r.details.language.includes(l));
  ok.forEach(r => { r.details.language = on ? r.details.language.filter(x => x !== l) : [...new Set([...r.details.language, l])]; upPaintRow(u, r); });
  syncLangPicker('bk-lang', (S.languages || []).map(x => x.id).filter(x => ok.every(r => r.details.language.includes(x))));
}
function upBulkUrl(id) {
  const u = UPLOADERS[id], el = $('bk-url');
  let v = (el?.value || '').trim();
  if (!v) return;
  if (!/^[a-z]+:\/\//i.test(v)) v = `https://${v}`;
  if (badUrl(v)) { toast('A website needs a full https:// address', true); return; }
  bulkRows(u).forEach(r => { r.details.landing_url = v; upPaintRow(u, r); });
  el.value = '';
  upPaintFoot(u);
}
function upBulkEnds(id, v) {
  const u = UPLOADERS[id];
  bulkRows(u).forEach(r => { r.details.ends_on = v; upPaintRow(u, r); });
}
// labels show only in a file's sheet, so the receipt says where it went
function upBulkLabel(id) {
  const u = UPLOADERS[id], el = $('bk-lbl');
  const v = (el?.value || '').trim().toLowerCase().replace(/,/g, '');
  el.value = '';
  if (!v) return;
  const ok = bulkRows(u).filter(r => !r.details.labels.includes(v) && r.details.labels.length < 12);
  ok.forEach(r => r.details.labels.push(v));
  toast(`Label “${v}” on ${ok.length} ${ok.length === 1 ? 'file' : 'files'}`);
}
function upBulkRemove(id) {
  const u = UPLOADERS[id];
  u.rows = u.rows.filter(r => !u.ticked.has(r.key));
  u.ticked = new Set();
  upPaint(u);
}

/* ---------- the head and the rows ---------- */

function upPaintPageHd(u) {
  const host = $(`hd-${u.id}`);
  if (!host) return;
  host.innerHTML = `<span>${ckbHtml(tickState(u), `upTickAll('${u.id}')`, 'Select every file')}</span><span></span>
    ${['Name', 'Type', 'Checks', 'Language', 'Website', 'Offer ends'].map(h => `<span class="ul-h plain" role="columnheader">${h}</span>`).join('')}<span></span>`;
}

function upPaintPageRow(u, r) {
  const host = $(`row-${u.id}-${r.key}`);
  if (!host) return;
  const p = problemsOf(u, r);
  const busy = u.saving || r.state === 'saving' || r.state === 'saved';
  host.className = `ul-row ${u.ticked.has(r.key) ? 'ticked' : ''} ${p ? 'bad' : ''} ${r.state} ${u.peek === r.key && !$('side').hidden ? 'peeked' : ''}`;
  host.onclick = e => upSelect(u.id, r.key, e);
  const on = u.ticked.has(r.key);
  const ck = busy ? '<span></span>' : `<span>${ckbHtml(String(on), `upTick('${u.id}','${r.key}')`, `Select ${r.name}`)}</span>`;
  const still = r.meta.kind === 'video' ? r.meta.poster : r.url;
  const thumb = `<span class="ul-thumb ${r.format === 'ticker' ? 'strip' : ''}">${still ? `<img src="${still}" alt="">` : ''}</span>`;
  /* the row's acts in words, like the campaign page's rows (walkthrough, 8 Dec 2026: a bare × and a
     clickable row hid that a file opens) — Open shows its checks and details in the side sheet */
  const x = busy ? '<span></span>'
    : `<span class="ul-acts">${r.state === 'reading' ? '' : `<button class="link" onclick="event.stopPropagation();upOpenSide('${u.id}','${r.key}')">Open</button>`}
        <button class="link danger" onclick="event.stopPropagation();upRemove('${u.id}','${r.key}')">Remove</button></span>`;
  const name = busy ? `<b class="ell">${esc(r.name)}</b>`
    : `<input class="qv nm" value="${esc(r.name)}" maxlength="60" aria-label="Name" oninput="upRowName('${u.id}','${r.key}',this.value)">`;
  if (r.state === 'reading') {
    host.innerHTML = `${ck}${thumb}<div class="ul-name"><b class="ell">${esc(r.name)}</b></div><span></span>
      <span class="pill"><i class="spin"></i>Reading</span><span class="span3"></span>${x}`;
    return;
  }
  const f = upFormat(r.format);
  const dims = [r.meta.duration_s ? `${(+r.meta.duration_s).toFixed(1)} s` : '', r.meta.width ? `${r.meta.width} × ${r.meta.height}` : '',
    r.format === 'spot' ? '' : { image: 'Still', gif: 'GIF', video: 'Video' }[r.meta.kind] || ''].filter(Boolean).join(' · ');
  const dup = r.duplicate_of && r.state === 'checked' ? `<div class="ul-dup">In the library as “${esc(r.duplicate_of.name)}”</div>` : '';
  const alt = (r.fits || []).filter(x => x.ok);
  const type = alt.length > 1 && !busy
    ? selectHtml(`ty-${u.id}-${r.key}`, alt.map(x => ({ value: x.format, label: upFormat(x.format).name })),
      { value: r.format, onPick: v => upSetType(u.id, r.key, v) })
    : `<span class="ul-type">${esc(f?.name || '—')}</span>`;
  const bad = (r.checks || []).filter(c => !c.ok).length;
  // a check that passed with a note (a codec Slike re-encodes) is said on the row, in the warning colour
  const notes = (r.checks || []).filter(c => c.ok && c.warn);
  const checks = r.state === 'saving'
    ? `<span class="upbar"><i id="pg-${u.id}-${r.key}" style="width:${Math.round(r.progress * 100)}%"></i></span>`
    : r.state === 'saved' ? '<span class="pill green"><i class="dot"></i>Saved</span>'
    : r.state === 'unreadable' ? '<span class="pill red"><i class="dot"></i>Unreadable</span>'
    : r.state === 'failed' ? '<span class="pill red"><i class="dot"></i>Not saved</span>'
    : p ? `<span class="pill red"><i class="dot"></i>${bad > 1 ? `${bad} to fix` : 'To fix'}</span>`
    : notes.length ? `<span class="pill amber" title="${esc(notes.map(c => c.detail).join(' · '))}"><i class="dot"></i>Passed · ${esc(notes.map(c => c.label).join(', '))}</span>`
    : '<span class="pill green"><i class="dot"></i>Passed</span>';
  const lead = `${ck}${thumb}<div class="ul-name">${name}${dims ? `<div class="ul-meta">${esc(dims)}</div>` : ''}${dup}</div>
    <div class="ul-c">${p && r.state !== 'checked' ? '' : type}</div><div class="ul-c">${checks}</div>`;
  if (p) {
    host.innerHTML = `${lead}<div class="ul-c span3 ul-fixcell"><span class="ul-problem ell">${esc(p.line)}</span>
      ${busy ? '' : `<button class="btn ghost small" onclick="event.stopPropagation();upReplaceRow('${u.id}','${r.key}')">Replace</button>`}</div>${x}`;
    return;
  }
  const d = r.details;
  host.innerHTML = `${lead}
    <div class="ul-c ${d.language.length ? '' : 'unset'}" id="lc-${u.id}-${r.key}">${langPickerHtml(`ln-${u.id}-${r.key}`, d.language, `upRowLang('${u.id}','${r.key}','{v}')`)}</div>
    <div class="ul-c"><input class="qv ${d.landing_url ? '' : 'unset'} ${badUrl(d.landing_url) ? 'badline' : ''}" placeholder="None"
      value="${esc(shortUrl(d.landing_url))}" aria-label="Website" ${busy ? 'disabled' : ''}
      onfocus="upUrlFocus(this,'${u.id}','${r.key}')" oninput="UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.landing_url=this.value"
      onblur="upUrlBlur('${u.id}','${r.key}')"></div>
    <div class="ul-c ${d.ends_on ? '' : 'unset'}">${offerPickerHtml(`${u.id}-${r.key}`, () => r.details.ends_on,
      v => { r.details.ends_on = v; }, () => { closePickers(); upPaintRow(u, r); })}</div>
    ${x}`;
}

/* ---------- the side sheet: one file, looked at before it is approved ---------- */

function upOpenSide(id, key) {
  const u = UPLOADERS[id];
  u.peek = key;
  // the house's side sheet: its head and its scrolling body, filled here
  openSide(`<div class="sh" id="upSideHead"></div><div class="sb ul-sideb" id="upSideBody"></div>`, `up-${key}`);
  upPaintSide(u);
}

function upPaintSide(u) {
  const body = $('upSideBody'), r = u.rows.find(x => x.key === u.peek);
  if (!body || $('side').hidden) return;
  if (!r) { closeSheet(); return; }
  $('upSideHead').innerHTML = `<h2 class="ell">${esc(r.name)}</h2><button class="x" onclick="closeSheet()" aria-label="Close">✕</button>`;
  if (r.state === 'reading') { body.innerHTML = `<div class="ul-wait"><i class="spin"></i>Reading</div>`; return; }
  const p = problemsOf(u, r);
  const f = upFormat(r.format);
  const alt = (r.fits || []).filter(x => x.ok);
  const fact = (k, v) => (v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '');
  const facts = `<div class="ul-facts">
      ${alt.length > 1 ? `<div class="kv"><span>Ad type</span><div class="seg small">${alt.map(x => `<button class="${x.format === r.format ? 'on' : ''}"
        onclick="upSetType('${u.id}','${r.key}','${x.format}')">${esc(upFormat(x.format).name)}</button>`).join('')}</div></div>` : fact('Ad type', esc(f?.name || ''))}
      ${fact('Size', r.meta.width ? `${r.meta.width} × ${r.meta.height}` : '')}
      ${fact('Length', r.meta.duration_s ? `${(+r.meta.duration_s).toFixed(1)} s` : '')}
      ${fact('File', r.meta.bytes ? (r.meta.bytes > 1048576 ? `${(r.meta.bytes / 1048576).toFixed(1)} MB` : `${Math.round(r.meta.bytes / 1024)} KB`) : '')}
    </div>`;
  const checks = (r.checks || []).length ? `<section class="ul-sec"><h4>Checks</h4><ul class="ul-checks">${r.checks.map(c => `
      <li class="${c.ok ? (c.warn ? 'warn' : 'ok') : 'no'}"><i>${c.ok ? I_TICK : I_X}</i><b>${esc(c.label)}</b><span>${esc(c.detail)}</span></li>`).join('')}</ul></section>` : '';
  if (p) {
    const still = r.meta.kind === 'video' ? r.meta.poster : r.url;
    const sample = SAMPLES[`${r.format}:${r.meta.kind}`] || SAMPLES[`${r.format}:image`];
    body.innerHTML = `<div class="ul-raw">${still ? `<img src="${still}" alt="${esc(r.name)} as sent">` : ''}</div>
      ${r.state === 'checked' ? '' : `<div class="ul-problem">${esc(p.line)}</div>`}
      ${facts}${checks}
      <div class="ul-fixacts">
        <button class="btn small" onclick="upReplaceRow('${u.id}','${r.key}')">Replace</button>
        ${r.format ? `<a href="${API.formats.templateUrl(r.format)}" download>${r.format === 'spot' ? 'Safe-area guide' : 'Template'}</a>` : ''}
        ${sample ? `<a href="/samples/${sample}" download>A file that passes</a>` : ''}
      </div>`;
    return;
  }
  const d = r.details;
  body.innerHTML = `<div class="ul-stage" id="sst-${r.key}"></div>
    ${facts}
    <section class="ul-sec"><h4>Details</h4><div class="ul-kv">
      <div class="kv"><span>Language</span>${langPickerHtml(`sl-${r.key}`, d.language, `upSideLang('${u.id}','${r.key}','{v}')`)}</div>
      <div class="kv"><span>Website</span><input class="qv ${badUrl(d.landing_url) ? 'badline' : ''}" value="${esc(d.landing_url)}" placeholder="None" aria-label="Website"
        oninput="UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.landing_url=this.value"
        onblur="upUrlBlur('${u.id}','${r.key}');this.value=UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.landing_url"></div>
      <div class="kv"><span>Offer ends</span>${offerPickerHtml(`side-${r.key}`, () => r.details.ends_on, v => { r.details.ends_on = v; },
        () => { closePickers(); upPaintRow(u, r); upPaintSide(u); })}</div>
      <div class="kv"><span>Labels</span>${labelsHtml(`slb-${r.key}`, d.labels, 'None')}</div>
      <div class="kv"><span>Note</span><textarea class="qv" rows="2" maxlength="600" placeholder="None"
        oninput="UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.notes=this.value">${esc(d.notes)}</textarea></div>
      ${r.format === 'spot' ? `<div class="kv"><span>Pixels</span>${pixelsHtml(`${u.id}:${r.key}`, r.trackers)}</div>` : ''}
    </div></section>
    ${checks}`;
  renderStage($(`sst-${r.key}`), r.format, r.url, r.meta, { bare: true });
}

function upSideLang(id, key, v) {
  const u = UPLOADERS[id], r = u.rows.find(x => x.key === key), d = r.details;
  d.language = d.language.includes(v) ? d.language.filter(x => x !== v) : [...d.language, v];
  syncLangPicker(`sl-${key}`, d.language);
  upPaintRow(u, r);
}

/* ---------- after saving: onto the campaign ----------
   Chosen before saving, or picked on the step after: the campaign takes the files of its ad type, and
   the page it opens on is that campaign's Creatives & rotation card with them in it. */

async function upAttach(id, cid) {
  const u = UPLOADERS[id];
  const r = await API.campaigns.get(cid);
  if (!r.ok) { toast('Could not open that campaign', true); return false; }
  const before = attachmentList(r.body);
  const fits = u.saved.filter(c => c.format === r.body.format);
  const add = fits.filter(c => !before.some(a => a.creative_id === c.id)).map(c => blankAttach(c.id));
  // set weights keep coming to 100: the new ones take an even share (run.js fitShares)
  const p = await API.campaigns.update(cid, { creatives: fitShares([...before, ...add], add.map(a => a.creative_id)) });
  if (!p.ok) { toast(p.body?.hint || 'Could not put them on it', true); return false; }
  const rest = u.saved.length - fits.length;
  delete UPLOADERS[id];
  await refresh();
  openCampaign(cid, 'book', 'rotation');
  toast(`${add.length} added to ${r.body.name}${rest ? ` · ${rest} more in the library` : ''}`);
  return true;
}
