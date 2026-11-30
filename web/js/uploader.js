/* ═════ uploader.js — Creative intake: many files at once, each one read, typed and checked by itself. ═════

   30 Nov 2026 (user calls, after a study of Ad Manager, Campaign Manager, DV360 and Meta): ad-ops
   drops a client's whole delivery in one go — L-bands, banners, strips and video spots mixed — and the
   console works out which file is which from the file itself (probe.js reads it, the server's checks
   decide), so nobody answers "what kind of ad is it?" before they can drop anything. Each file is a
   row: what it is, whether it passes, and — opened — the player preview and every check. The details
   a delivery shares (language, labels, website, offer end, a note) are said once for the batch.

   One component, three doors:
     · page     — Creatives › Upload: choose the advertiser, drop, save;
     · inline   — inside the campaign builder: advertiser and ad type are the campaign's, saving attaches;
     · replace  — inside a creative's sheet: one file, the creative's ad type, saved as its next version.

   Rows repaint one at a time, and the shared details never repaint while they are being typed in —
   so an answer arriving for one file never takes the caret away from another field.               */

const UPLOADERS = {};
const MAX_FILES = 50;      // Ad Manager's bulk ceiling; a delivery bigger than this is two deliveries

/* A file that is known to pass, for anyone who wants to see the journey work before an agency sends
   anything. Served from /samples — the same files the demo library was built from. */
const SAMPLES = {
  'lband:image': 'spare_lband_image.png', 'lband:gif': 'lband_gif.gif', 'lband:video': 'spare_lband_video.mp4',
  'band:image': 'banner_image.png', 'band:gif': 'spare_banner_gif.gif', 'band:video': 'banner_video.mp4',
  'ticker:image': 'ticker_artwork.png', 'spot:video': 'spot_tata_punch_15s.mp4',
};

const upFormat = id => S.formats.find(f => f.id === id);

function makeUploader(opts) {
  const u = {
    id: opts.id, mode: opts.mode || 'page',
    lockFormat: opts.format || null, creative: opts.creative || null,
    advertiser_id: opts.advertiser_id || '',
    rows: [], open: null, seq: 0, saving: false, done: false, specOpen: false,
    details: { language: [], labels: [], landing_url: '', ends_on: null, notes: '' },
    onSaved: opts.onSaved, onCancel: opts.onCancel,
  };
  UPLOADERS[u.id] = u;
  return u;
}

/* ---------- reading a file ---------- */

async function upAdd(id, files) {
  const u = UPLOADERS[id];
  const list = [...files];
  if (u.mode === 'replace') { u.rows = []; list.length = Math.min(list.length, 1); }
  const room = MAX_FILES - u.rows.length;
  if (list.length > room) toast(`Up to ${MAX_FILES} files at a time — the first ${room} were taken`, true);
  for (const file of list.slice(0, room)) {
    const r = { key: `r${++u.seq}`, raw: file, url: null, meta: { name: file.name, bytes: file.size },
      name: file.name.replace(/\.[a-z0-9]+$/i, ''), state: 'reading', format: null, fits: null, checks: null,
      trackers: [], progress: 0 };
    u.rows.push(r);
  }
  u.done = false;
  upPaint(u);
  // read them one after another: a tab decoding six videos at once helps nobody
  for (const r of u.rows.filter(x => x.state === 'reading')) await upRead(u, r);
}

async function upRead(u, r) {
  try {
    const { meta, url } = await probeFile(r.raw);
    r.meta = meta; r.url = url;
  } catch { r.state = 'unreadable'; upPaintRow(u, r); upPaintFoot(u); return; }
  const res = await API.creatives.preview(u.lockFormat || undefined, r.meta);
  if (!res.ok) { r.state = 'unreadable'; r.error = res.body?.hint; upPaintRow(u, r); upPaintFoot(u); return; }
  r.fits = res.body.fits || [];
  r.duplicate_of = res.body.duplicate_of || null;
  r.guess = u.lockFormat ? (res.body.fits || []).find(x => x.ok)?.format || null : res.body.format;
  r.format = u.lockFormat || res.body.format;
  r.checks = u.lockFormat ? res.body.checks : res.body.checks;
  r.state = 'checked';
  if (u.rows.length === 1 && !u.open) u.open = r.key;     // a single file opens itself
  upPaintRow(u, r);
  upPaintFoot(u);
}

const rowPasses = r => r.state === 'checked' && r.checks?.every(c => c.ok);
const saveable = u => u.rows.filter(rowPasses);

/* ---------- painting ---------- */

function upPaint(u) {
  const host = $(`up-${u.id}`);
  if (!host) return;
  const f = u.lockFormat && upFormat(u.lockFormat);
  const page = u.mode === 'page';
  host.innerHTML = `<div class="upage m-${u.mode}">
    ${page ? `<section class="upsec upadv">
      <div class="field"><label>Advertiser</label>
        ${selectHtml(`adv-${u.id}`, [{ value: '', label: 'Choose the advertiser…' },
          ...S.advertisers.map(a => ({ value: a.id, label: a.name, note: a.category || '' }))],
          { value: u.advertiser_id, search: 'Search advertisers', onPick: v => upSetAdvertiser(u.id, v) })}
        <span class="hint">Every file in this upload is theirs — a creative only ever runs on its own advertiser’s deals.</span>
      </div>
    </section>` : ''}
    <section class="upsec">
      <div class="updrop" id="dz-${u.id}" tabindex="0" role="button">
        <input type="file" id="fi-${u.id}" ${u.mode === 'replace' ? '' : 'multiple'}
          accept="${esc(upAccept(u))}" hidden>
        <b>${u.mode === 'replace' ? `Drop the corrected ${esc(f.name.toLowerCase())}`
          : f ? `Drop ${esc(f.name.toLowerCase())} files` : 'Drop the files — any mix of ad types'}</b>
        <span>${u.mode === 'replace' ? 'It becomes the next version; the one on air keeps airing until it is approved'
          : f ? 'or click to choose' : 'We read each file and work out whether it is an L-band, a banner, a ticker strip or a video spot'}</span>
        <button class="btn ghost small" onclick="event.stopPropagation();$('fi-${u.id}').click()">Choose files</button>
      </div>
      ${u.mode === 'replace' ? '' : `<button class="link upspec" onclick="upToggleSpec('${u.id}')">${u.specOpen ? 'Hide' : 'What each ad type takes'} ${u.specOpen ? '▴' : '▾'}</button>
      <div id="spec-${u.id}">${u.specOpen ? specHtml(u) : ''}</div>`}
    </section>
    <section class="upsec uplist" id="rows-${u.id}" ${u.rows.length ? '' : 'hidden'}>
      <div class="uplisthd"><span id="tally-${u.id}"></span></div>
      ${u.rows.map(r => `<div class="uprow" id="row-${u.id}-${r.key}"></div>`).join('')}
    </section>
    ${u.mode === 'replace' ? '' : `<section class="upsec updet" id="det-${u.id}" ${u.rows.length ? '' : 'hidden'}>
      ${detailsHtml(u)}
    </section>`}
  </div>`;
  upWireDrop(u);
  u.rows.forEach(r => upPaintRow(u, r));
  upPaintFoot(u);
}

function upAccept(u) {
  const fmts = u.lockFormat ? [upFormat(u.lockFormat)] : S.formats;
  const types = new Set(fmts.flatMap(f => f.artwork ? f.artwork.accepts
    : f.media ? Object.values(f.media).flatMap(m => m.accepts) : f.accepts || []));
  return [...types, '.mov'].join(',');
}

function upWireDrop(u) {
  const dz = $(`dz-${u.id}`), input = $(`fi-${u.id}`);
  if (!dz) return;
  dz.onclick = () => input.click();
  dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
  input.onchange = e => { if (e.target.files.length) upAdd(u.id, e.target.files); e.target.value = ''; };
  ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', e => e.dataTransfer.files.length && upAdd(u.id, e.dataTransfer.files));
}

/* WHAT EACH AD TYPE TAKES — the spec sheet an agency would otherwise have to ask for, with the
   template to design against and a file that passes, per type. */
function specHtml(u) {
  const list = u.lockFormat ? [upFormat(u.lockFormat)] : S.formats;
  return `<div class="specgrid">${list.map(f => {
    const kinds = f.media ? Object.keys(f.media) : ['image'];
    return `<div class="speccard">
      <b>${esc(f.name)}</b><span class="sw">${esc(f.what)}</span>
      <ul>${(f.requirements || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="speclinks">
        <a href="${API.formats.templateUrl(f.id)}" download>${f.slot === 'preroll' ? 'Safe-area guide' : 'Artwork template'}</a>
        ${kinds.map(k => SAMPLES[`${f.id}:${k}`] ? `<a href="/samples/${SAMPLES[`${f.id}:${k}`]}" download>Sample ${kinds.length > 1 ? esc({ image: 'still', gif: 'GIF', video: 'clip' }[k]) : ''} that passes</a>` : '').join('')}
      </div></div>`;
  }).join('')}</div>`;
}
function upToggleSpec(id) {
  const u = UPLOADERS[id];
  u.specOpen = !u.specOpen;
  $(`spec-${id}`).innerHTML = u.specOpen ? specHtml(u) : '';
  const b = $(`spec-${id}`).previousElementSibling;
  if (b) b.textContent = `${u.specOpen ? 'Hide' : 'What each ad type takes'} ${u.specOpen ? '▴' : '▾'}`;
}

/* ONE ROW — what the file is, whether it passes, and (opened) the player and every check. */
function upPaintRow(u, r) {
  const host = $(`row-${u.id}-${r.key}`);
  if (!host) return;
  const f = r.format && upFormat(r.format);
  const open = u.open === r.key && r.state !== 'reading';
  const bad = (r.checks || []).filter(c => !c.ok);
  const kind = r.meta.kind === 'video' ? (r.format === 'spot' ? 'Film' : 'Clip') : r.meta.kind === 'gif' ? 'GIF' : 'Still';
  const facts = [r.meta.width ? `${r.meta.width} × ${r.meta.height}` : '', r.meta.duration_s ? `${(+r.meta.duration_s).toFixed(1)}s` : '',
    r.meta.bytes ? kb(r.meta.bytes) : ''].filter(Boolean).join(' · ');
  // the one other ad type this file also passes as, if any — offered, never assumed
  const alsoPasses = (r.fits || []).filter(x => x.ok && x.format !== r.format && !u.lockFormat);
  /* inside a campaign, a file of another type is named for what it is rather than "failing" */
  const wrongType = u.lockFormat && !rowPasses(r) && r.guess && r.guess !== u.lockFormat;

  let verdict;
  if (r.state === 'reading') verdict = '<span class="upv wait"><i class="spin"></i>Reading the file…</span>';
  else if (r.state === 'unreadable') verdict = `<span class="upv no">Could not read this file${r.error ? ` — ${esc(r.error)}` : ''}</span>`;
  else if (r.state === 'saving') verdict = `<span class="upv wait"><span class="upbar"><i id="pg-${u.id}-${r.key}" style="width:${Math.round(r.progress * 100)}%"></i></span>Uploading</span>`;
  else if (r.state === 'saved') verdict = `<span class="upv">${statusPill(r.saved?.status || 'in review')}
    ${u.mode === 'page' ? `<button class="link" onclick="event.stopPropagation();peekCreative('${r.saved?.id}')">Open</button>` : ''}</span>`;
  else if (r.state === 'failed') verdict = `<span class="upv no">Not saved — ${esc(r.error || 'try again')}</span>`;
  else if (wrongType) verdict = `<span class="upv no">This is ${/^[AEIOU]/.test(upFormat(r.guess).name) ? 'an' : 'a'} ${esc(upFormat(r.guess).name)} — ${u.mode === 'replace' ? 'this creative is' : 'this campaign plays'} ${esc(upFormat(u.lockFormat).name)}</span>`;
  else if (!bad.length) verdict = `<span class="upv ok">✓ Passes</span>`;
  else verdict = `<span class="upv no">${bad.length === 1 ? `${esc(bad[0].label)}: ${esc(bad[0].detail)}` : `${bad.length} things to fix`}</span>`;

  const editable = r.state === 'checked' || r.state === 'unreadable' || r.state === 'failed';
  host.className = `uprow ${open ? 'open' : ''} ${r.state}`;
  host.innerHTML = `
    <div class="uphead" onclick="upToggleRow('${u.id}','${r.key}', event)">
      <span class="upthumb">${r.state === 'reading' ? '' : r.meta.kind === 'video'
        ? (r.meta.poster ? `<img src="${r.meta.poster}" alt="">` : '') : r.url ? `<img src="${r.url}" alt="">` : ''}</span>
      <span class="upname">
        ${editable && u.mode !== 'replace' && rowPasses(r)
          ? `<input value="${esc(r.name)}" maxlength="60" aria-label="Name" onclick="event.stopPropagation()"
              oninput="upRowName('${u.id}','${r.key}',this.value)">`
          : `<b class="ell">${esc(r.name)}</b>`}
        <span class="ell">${esc(r.meta.name)}${facts ? ` · ${esc(facts)}` : ''}</span>
      </span>
      <span class="uptype">${f ? `${esc(f.name)}<small>${kind}${alsoPasses.length ? ' · or ' + alsoPasses.map(x => esc(upFormat(x.format).name)).join(', ') : ''}</small>` : ''}</span>
      ${verdict}
      ${r.duplicate_of && r.state === 'checked' ? `<span class="updup" title="The same file is already in the library">Already in the library as “${esc(r.duplicate_of.name)}”</span>` : ''}
      ${['saving', 'saved'].includes(r.state) || u.saving ? '<span class="upx"></span>'
        : `<button class="upx" title="Remove this file" onclick="event.stopPropagation();upRemove('${u.id}','${r.key}')">${I_X}</button>`}
    </div>
    ${open ? `<div class="uppanel">
      <div class="upstage" id="st-${u.id}-${r.key}"></div>
      <div class="upside">
        ${!u.lockFormat && (r.fits || []).length ? `<div class="upgroup"><h5>It is ${r.fits.filter(x => x.ok).length > 1 ? 'one of' : 'a'}</h5>
          <div class="typechips">${r.fits.map(x => {
            const fx = upFormat(x.format);
            const why = x.checks.find(c => !c.ok);
            return `<button class="tchip ${x.format === r.format ? 'on' : ''}" ${x.ok ? `onclick="upSetType('${u.id}','${r.key}','${x.format}')"` : 'disabled'}
              ${why ? `title="${esc(`${why.label}: ${why.detail}`)}"` : ''}>
              <b>${esc(fx.name)}</b><span>${x.ok ? (x.format === r.format ? 'chosen' : 'also passes') : esc(why.label + ' — ' + why.detail)}</span></button>`;
          }).join('')}</div></div>` : ''}
        <div class="upgroup"><h5>${bad.length ? 'What to fix' : 'Checks'}</h5>
          <ul class="upchecks">${(r.checks || []).slice().sort((a, b) => a.ok - b.ok).map(c => `<li class="${c.ok ? 'ok' : 'no'}">
            <i>${c.ok ? '✓' : '✗'}</i><b>${esc(c.label)}</b><span>${esc(c.detail)}</span></li>`).join('')}</ul>
          ${bad.length && SAMPLES[`${r.format}:${r.meta.kind}`] ? `<a class="sample" href="/samples/${SAMPLES[`${r.format}:${r.meta.kind}`]}" download>↓ A sample that passes</a>` : ''}
        </div>
        ${f?.slot === 'preroll' && rowPasses(r) && u.mode !== 'replace' ? `<div class="upgroup"><h5>The agency’s pixels <small>optional</small></h5>
          ${pixelsHtml(`${u.id}:${r.key}`, r.trackers)}</div>` : ''}
      </div>
    </div>` : ''}`;
  if (open) renderStage($(`st-${u.id}-${r.key}`), r.format, r.url, r.meta, { bare: true });
  const tally = $(`tally-${u.id}`);
  if (tally) tally.textContent = tallyLine(u);
}

const tallyLine = u => {
  const n = u.rows.length, ok = saveable(u).length, reading = u.rows.filter(r => r.state === 'reading').length;
  const saved = u.rows.filter(r => r.state === 'saved').length;
  if (saved) return `${saved} of ${n} saved`;
  return `${n} file${n === 1 ? '' : 's'}${reading ? ` · reading ${reading}` : ''}${ok ? ` · ${ok} pass` : ''}${n - ok - reading ? ` · ${n - ok - reading} need${n - ok - reading === 1 ? 's' : ''} fixing` : ''}`;
};

function upToggleRow(id, key, e) {
  if (e?.target.closest('input,button,a,.picker')) return;
  const u = UPLOADERS[id];
  const was = u.open;
  u.open = was === key ? null : key;
  const prev = was && u.rows.find(r => r.key === was);
  if (prev) upPaintRow(u, prev);
  const r = u.rows.find(x => x.key === key);
  if (r && was !== key) upPaintRow(u, r);
}

function upSetType(id, key, format) {
  const u = UPLOADERS[id], r = u.rows.find(x => x.key === key);
  const fit = (r.fits || []).find(x => x.format === format);
  if (!fit?.ok) return;
  r.format = format; r.checks = fit.checks;
  upPaintRow(u, r); upPaintFoot(u);
}

function upRowName(id, key, v) { UPLOADERS[id].rows.find(r => r.key === key).name = v; }

function upRemove(id, key) {
  const u = UPLOADERS[id];
  u.rows = u.rows.filter(r => r.key !== key);
  if (u.open === key) u.open = null;
  $(`row-${id}-${key}`)?.remove();
  if (!u.rows.length) { upPaint(u); return; }
  const tally = $(`tally-${id}`); if (tally) tally.textContent = tallyLine(u);
  upPaintFoot(u);
}

function upSetAdvertiser(id, v) { UPLOADERS[id].advertiser_id = v; upPaintFoot(UPLOADERS[id]); }

/* ---------- the shared details ----------
   Said once for the whole delivery. None of them changes what a viewer sees except the website, so
   none of them except the website sends a creative back to review when edited later. */
function detailsHtml(u) {
  const d = u.details;
  const spotOnly = u.rows.length && u.rows.every(r => r.format === 'spot');
  return `<div class="updethd"><b>Details</b><span>for every file in this upload — each can be changed later on its own</span></div>
    <div class="detgrid">
      <div class="field"><label>Language</label>${langPickerHtml(`lang-${u.id}`, d.language, `upLang('${u.id}', '{v}')`)}</div>
      <div class="field"><label>Offer ends <small>optional</small></label>${offerPickerHtml(`up-${u.id}`, () => d.ends_on, v => { d.ends_on = v; })}
        <span class="hint">It stops airing by itself after this day</span></div>
      <div class="field wide"><label>Website <small>optional</small></label>
        <input id="url-${u.id}" type="url" value="${esc(d.landing_url)}" placeholder="https://"
          oninput="UPLOADERS['${u.id}'].details.landing_url=this.value" onblur="upCheckUrl('${u.id}')">
        <span class="hint" id="urlh-${u.id}">${spotOnly ? 'Where a tap on the spot takes the viewer' : 'Where a tap on the ad takes the viewer, while the stream keeps playing'}</span></div>
      <div class="field wide"><label>Labels <small>optional</small></label>${labelsHtml(`lb-${u.id}`, d.labels)}</div>
      <div class="field full"><label>Note for whoever traffics it <small>optional</small></label>
        <textarea rows="2" maxlength="600" oninput="UPLOADERS['${u.id}'].details.notes=this.value">${esc(d.notes)}</textarea></div>
    </div>`;
}

function upCheckUrl(id) {
  const v = UPLOADERS[id].details.landing_url.trim();
  const h = $(`urlh-${id}`);
  if (!h) return;
  const bad = v && !/^https:\/\/\S+$/i.test(v);
  h.classList.toggle('err', !!bad);
  if (bad) h.textContent = 'A full https:// address — the player will not open anything else';
  else h.textContent = 'Where a tap on the ad takes the viewer, while the stream keeps playing';
  upPaintFoot(UPLOADERS[id]);
}

function upLang(id, v) {
  const d = UPLOADERS[id].details;
  d.language = d.language.includes(v) ? d.language.filter(x => x !== v) : [...d.language, v];
  syncLangPicker(`lang-${id}`, d.language);
}

/* ---------- the foot: what will happen, and the one button that does it ---------- */

function upPaintFoot(u) {
  const ok = saveable(u).length;
  const reading = u.rows.some(r => r.state === 'reading');
  const badUrl = u.details.landing_url.trim() && !/^https:\/\/\S+$/i.test(u.details.landing_url.trim());
  const needAdv = u.mode === 'page' && !u.advertiser_id;
  const left = u.rows.length - ok;
  const why = u.saving ? 'Saving — keep this page open until the files are up'
    : !u.rows.length ? ''
    : reading ? 'Reading the files…'
    : needAdv ? 'Choose the advertiser to save'
    : badUrl ? 'The website needs a full https:// address'
    : !ok ? 'Nothing here passes yet — open a file to see what to fix'
    : u.mode === 'replace' ? 'Saved as the next version — ad-ops approves it before it airs'
    : `${left ? `${left} that do${left === 1 ? 'es' : ''} not pass ${left === 1 ? 'is' : 'are'} left out · ` : ''}each one waits for ad-ops approval before it airs`;
  const can = ok && !reading && !needAdv && !badUrl && !u.saving;
  const label = u.mode === 'replace' ? 'Save as the next version'
    : u.mode === 'inline' ? `Add ${ok > 1 ? ok : ''} to the campaign`.replace('  ', ' ')
    : `Save ${ok || ''} creative${ok === 1 ? '' : 's'}`.replace('  ', ' ');

  if (u.mode === 'page') {
    const bar = $('upActbar');
    if (!bar) return;
    bar.hidden = !u.rows.length;
    bar.innerHTML = u.done
      ? `<span class="grow"></span><span class="ctx">${u.rows.filter(r => r.state === 'saved').length} saved · they wait in <b>Needs review</b> until ad-ops approves them</span>
         <button class="btn ghost" onclick="uploadCreative()">Upload more</button>
         <button class="btn" onclick="FL.creatives.status='review';go('creatives')">Go to the review queue</button>`
      : `<span class="grow"></span><span class="ctx">${esc(why)}</span>
         <button class="btn" onclick="upSave('${u.id}')" ${can ? '' : 'disabled'}>${u.saving ? 'Saving…' : esc(label)}</button>`;
    return;
  }
  const foot = $(`upfoot-${u.id}`);
  if (foot) foot.innerHTML = `<span class="ctx">${esc(why)}</span>
    <button class="btn ghost" onclick="upCancel('${u.id}')">Cancel</button>
    <button class="btn" onclick="upSave('${u.id}')" ${can ? '' : 'disabled'}>${u.saving ? 'Saving…' : esc(label)}</button>`;
}

function upCancel(id) { UPLOADERS[id].onCancel?.(); }

/* ---------- saving ----------
   Record first (the server re-runs every check and is the authority), then the bytes, with
   progress. A spot's bytes go on to Slike; the row then reads Processing until Slike answers. */

async function upSave(id) {
  const u = UPLOADERS[id];
  const list = saveable(u);
  if (!list.length || u.saving) return;
  u.saving = true; upPaintFoot(u);
  const d = u.details;
  const details = { language: d.language, labels: d.labels, notes: d.notes.trim(), ends_on: d.ends_on,
    landing_url: d.landing_url.trim() || null };
  const saved = [];
  for (const r of list) {
    r.state = 'saving'; r.progress = 0; upPaintRow(u, r);
    let rec, version = 1;
    if (u.mode === 'replace') {
      const res = await API.creatives.replace(u.creative.id, { file: r.meta });
      if (!res.ok) { upFailed(u, r, res); continue; }
      rec = res.body; version = res.body.new_version;
    } else {
      const res = await API.creatives.create({ format: r.format, name: r.name.trim() || r.meta.name,
        file: r.meta, advertiser_id: u.advertiser_id, trackers: r.trackers.filter(t => t.url.trim()), ...details });
      if (!res.ok) { upFailed(u, r, res); continue; }
      rec = res.body;
    }
    const put = await API.creatives.putFileProgress(rec.id, r.raw, r.meta.type, version, p => {
      r.progress = p; const bar = $(`pg-${u.id}-${r.key}`); if (bar) bar.style.width = `${Math.round(p * 100)}%`;
    });
    if (!put.ok) { upFailed(u, r, put); continue; }
    r.state = 'saved'; r.saved = rec;
    saved.push(rec);
    upPaintRow(u, r);
  }
  u.saving = false;
  await refresh();
  // the status may have moved on while the bytes went up (a spot to processing, say) — read it back
  for (const r of u.rows.filter(x => x.state === 'saved')) {
    const now = S.creatives.find(c => c.id === r.saved.id);
    if (now) { r.saved = now; upPaintRow(u, r); }
  }
  if (u.mode !== 'page') { if (saved.length) u.onSaved?.(saved); else upPaintFoot(u); return; }
  u.done = saved.length > 0;
  upPaintFoot(u);
  if (saved.length) toast(`${saved.length} saved · waiting for approval`);
}

function upFailed(u, r, res) {
  r.state = 'failed';
  r.error = res.body?.hint || res.body?.error || 'the server did not take it';
  if (res.body?.checks) { r.checks = res.body.checks; r.state = 'checked'; }   // the server is the authority
  upPaintRow(u, r);
}

/* ---------- small controls the details and the sheet share ---------- */

/* LANGUAGES — a checklist (boxes are for checklists only); the panel stays open while you tick. */
const LANG_CB = {};
function langPickerHtml(id, chosen, onToggle) {
  LANG_CB[id] = onToggle;
  const label = chosen.length ? chosen.map(l => (S.languages.find(x => x.id === l) || {}).name || l).join(', ') : 'Not said';
  return pickerHtml(id, label, 0, null, S.languages.map(l => `
    <button class="opt ${chosen.includes(l.id) ? 'on' : ''}" data-v="${l.id}"
      onclick="${LANG_CB[id].replace('{v}', l.id)}"><span class="bx">✓</span><span class="nm">${esc(l.name)}</span></button>`).join(''));
}
function syncLangPicker(id, chosen) {
  const root = $(id);
  if (!root) return;
  root.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', chosen.includes(b.dataset.v)));
  root.querySelector('.pickbtn .lbl').textContent = chosen.length
    ? chosen.map(l => (S.languages.find(x => x.id === l) || {}).name || l).join(', ') : 'Not said';
}

/* LABELS — free words for finding things later. Enter or a comma adds one; × takes it away. The chips
   repaint, the input never does, so typing carries on uninterrupted. */
const LABELS = {};
function labelsHtml(id, list) {
  LABELS[id] = list;
  return `<div class="lblbox" onclick="$('${id}-in').focus()">
    <span id="${id}-chips">${lblChips(id)}</span>
    <input id="${id}-in" placeholder="${list.length ? '' : 'e.g. diwali, launch week'}" maxlength="24"
      onkeydown="lblKey('${id}', event)" onblur="lblAdd('${id}', this)"></div>`;
}
const lblChips = id => LABELS[id].map((l, i) => `<span class="lblchip">${esc(l)}<button onclick="event.stopPropagation();lblDrop('${id}',${i})">${I_X}</button></span>`).join('');
function lblKey(id, e) {
  if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); lblAdd(id, e.target); }
  else if (e.key === 'Backspace' && !e.target.value && LABELS[id].length) lblDrop(id, LABELS[id].length - 1);
}
function lblAdd(id, input) {
  const v = input.value.trim().toLowerCase().replace(/,/g, '');
  input.value = '';
  if (!v || LABELS[id].includes(v) || LABELS[id].length >= 12) return;
  LABELS[id].push(v);
  $(`${id}-chips`).innerHTML = lblChips(id);
}
function lblDrop(id, i) { LABELS[id].splice(i, 1); $(`${id}-chips`).innerHTML = lblChips(id); }

/* THE OFFER'S LAST DAY — one day, picked on the one calendar (rangeCalHtml in single-day mode). */
function offerPickerHtml(key, get, set, done) {
  const ctx = `offer-${key}`;
  RANGE_CTX[ctx] = {
    id: `pk-${ctx}`, single: true,
    get: () => ({ starts: get(), ends: get() }),
    set: v => set(v.ends), cal: () => RANGE_CTX[ctx]._cal, setCal: v => { RANGE_CTX[ctx]._cal = v; },
    clear: () => { set(null); },
    done: () => { done?.(); },
  };
  return pickerHtml(`pk-${ctx}`, get() ? fmtDate(get()) : 'No end date', 0, null, rangeCalHtml(ctx));
}

/* THE AGENCY'S PIXELS — video spots only (user call, 30 Nov 2026). Several impression pixels, one per
   progress event, one click tracker; each a full https:// address. */
const PIXEL_ROWS = {};
function pixelsHtml(key, list) {
  PIXEL_ROWS[key] = list;
  const evs = S.trackEvents || [];
  return `<div class="pxlist" id="px-${key.replace(':', '-')}">${list.map((t, i) => `
    <div class="pxrow">
      ${selectHtml(`pxe-${key.replace(':', '-')}-${i}`, evs.map(e => ({ value: e.id, label: e.name, note: e.what })),
        { value: t.event, onPick: v => { PIXEL_ROWS[key][i].event = v; } })}
      <input value="${esc(t.url)}" placeholder="https://" oninput="PIXEL_ROWS['${key}'][${i}].url=this.value">
      <button class="upx" title="Remove" onclick="pxDrop('${key}',${i})">${I_X}</button>
    </div>`).join('')}
    <button class="link" onclick="pxAdd('${key}')">+ Add a pixel</button></div>`;
}
function pxRepaint(key) {
  const host = $(`px-${key.replace(':', '-')}`);
  if (host) host.outerHTML = pixelsHtml(key, PIXEL_ROWS[key]);
}
function pxAdd(key) {
  const used = PIXEL_ROWS[key].map(t => t.event);
  const next = ['impression', 'start', 'complete', 'click'].find(e => e === 'impression' || !used.includes(e)) || 'impression';
  PIXEL_ROWS[key].push({ event: next, url: '' });
  pxRepaint(key);
}
function pxDrop(key, i) { PIXEL_ROWS[key].splice(i, 1); pxRepaint(key); }

/* ---------- the doors ---------- */

/* the standalone page */
function uploadCreative() {
  makeUploader({ id: 'page', mode: 'page' });
  S.view = 'upload'; renderUpload();
}

function renderUpload() {
  const u = UPLOADERS.page || makeUploader({ id: 'page', mode: 'page' });
  // this view enters without going through render(), so it reserves its own room for the sticky bar
  document.body.classList.add('has-actbar');
  $('main').innerHTML = `
    <div class="ehead"><button class="eh-back" onclick="go('creatives')">←</button><h1>Upload creatives</h1></div>
    <div id="up-page"></div>
    <div class="actbar" id="upActbar" hidden></div>`;
  upPaint(u);
}

/* From a creative straight into a booking — the journey runs both ways. The deal chooser lives in
   the creative sheet; the builder opens with the format and the creative already in place. */
