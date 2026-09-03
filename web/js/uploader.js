/* ═════ uploader.js — Creative intake: the guided uploader, file reading, poster capture, save. ═════ */

const UPLOADERS = {};

/* WHAT KIND OF FILE — asked before the drop zone, so the rules shown are the rules that apply.
   An L-band or banner takes three kinds; a ticker only ever takes its strip, so it skips the step. */
const KINDS = [
  { id: 'image', name: 'Image', what: 'A still frame — PNG or JPG' },
  { id: 'gif', name: 'GIF', what: 'Animates on its own loop' },
  { id: 'video', name: 'Video', what: 'Muted MP4, loops to fill the hold' },
];
const kindsFor = f => f?.media ? KINDS.filter(k => f.media[k.id]) : [];
/* The rules for ONE kind, in the order an agency checks them. */
function kindRules(f, kind) {
  const m = f?.media?.[kind];
  if (!m) return f?.requirements || [];
  const size = f.sizes ? f.sizes.map(s => s.join(' × ')).join(', ')
    : `A full 16:9 frame — ${f.ideal}`;
  const types = m.accepts.map(t => t.split('/')[1].toUpperCase().replace('JPEG', 'JPG')).join(' or ');
  return [
    size,
    types + (kind === 'video' ? ' · H.264, muted' : ''),
    kind === 'video' ? `Up to ${m.max_seconds} seconds — it loops to fill the booked hold` : null,
    `Under ${m.max_bytes >= 1048576 ? (m.max_bytes / 1048576) + ' MB' : Math.round(m.max_bytes / 1024) + ' KB'}`,
    f.id === 'lband' ? 'Keep artwork out of the top-left three quarters' : null,
  ].filter(Boolean);
}

function makeUploader(opts) {
  const u = { id: opts.id, format: opts.format || null, kind: null, lock: !!opts.lock, minimal: !!opts.minimal,
    raw: null, file: null, url: null, name: '', checks: null, busy: false,
    advertiser_id: opts.advertiser_id || '',
    onSaved: opts.onSaved, onCancel: opts.onCancel, compact: !!opts.compact };
  UPLOADERS[u.id] = u;
  return u;
}

function deliveryHtml(u, f) {
  return `<div id="drop-${u.id}"></div>${u.file ? '' : templateLink(f)}`;
}

const templateLink = f => !f ? '' : `<a class="tmpl" href="${API.formats.templateUrl(f.id)}" download>
  ↓ Artwork template · ${f.artwork ? `${f.artwork.min_width} × ${f.artwork.height}` : f.ideal}</a>`;

/* A file that is known to pass, for anyone who wants to see the journey work before an agency
   sends anything. Served from /samples — the same files the demo library was built from. */
const SAMPLES = {
  'lband:image': 'spare_lband_image.png', 'lband:gif': 'lband_gif.gif', 'lband:video': 'spare_lband_video.mp4',
  'band:image': 'banner_image.png', 'band:gif': 'spare_banner_gif.gif', 'band:video': 'banner_video.mp4',
  'ticker:image': 'ticker_artwork.png',
};
const sampleFor = (f, kind) => f && SAMPLES[`${f.id}:${kind || 'image'}`];

/* WHAT THE CHECKS SAY.
   A file either flies or it doesn't, and the two need different shapes. Passing: one calm line.
   Failing: only what's wrong, each naming the number found beside the number needed — the passes
   collapse to a count, because nobody debugs a file by reading what already worked. */
function checkPanel(u) {
  if (!u.checks) return '';
  const bad = u.checks.filter(c => !c.ok);
  if (!bad.length) {
    return `<div class="vresult ok">
      <div class="vhead"><i>✓</i>Cleared to air</div>
      <div class="vchips">${u.checks.map(c => `<span>${esc(c.detail)}</span>`).join('')}</div>
    </div>`;
  }
  return `<div class="vresult no">
    <div class="vhead"><i>!</i>${bad.length === 1 ? 'One thing needs fixing' : `${bad.length} things need fixing`}</div>
    <ul class="vfails">${bad.map(c => `<li><b>${esc(c.label)}</b><span>${esc(c.detail)}</span></li>`).join('')}</ul>
    <div class="vpass">${u.checks.length - bad.length} of ${u.checks.length} checks passed · replace the file to try again</div>
  </div>`;
}

function uploaderHtml(u) {
  const f = S.formats.find(x => x.id === u.format);
  const ready = u.checks && u.checks.every(c => c.ok);

  /* Inside a campaign the advertiser is settled by the deal, so the dialog asks for the file and a
     name and nothing else. */
  if (u.minimal) {
    return `<div class="upmin">
      <div id="stage-${u.id}"></div>
      ${deliveryHtml(u, f)}
      ${checkPanel(u)}
      <div class="field"><label>Name</label>
        <input id="name-${u.id}" value="${esc(u.name)}" placeholder="${esc(f?.id === 'lband' ? 'freshfizz_lband' : 'arena_banner')}"
          oninput="upField('${u.id}','name',this.value)"></div>
    </div>`;
  }

  /* The page, one question at a time, each appearing when the one before is answered:
     1 what kind of ad · 2 what kind of file · 3 the file, checked against that kind's rules ·
     4 whose it is, then save. */
  const kinds = kindsFor(f);
  /* A question that has been answered collapses to its answer — the page should not keep asking
     what you already told it, and the file plus its preview deserve the room. */
  const settled = (label, value, back) => `<div class="upsettled">
    <span class="usk">${label}</span><b>${esc(value)}</b>
    <button class="link" onclick="upBackTo('${u.id}','${back}')">Change</button></div>`;

  const stepKind = f && kinds.length ? (u.kind
    ? settled('Uploading', KINDS.find(k => k.id === u.kind)?.name || u.kind, 'kind')
    : `<div class="upstep now">
      <div class="uphead"><b>What are you uploading?</b>
        <span>The checks differ, so we ask before you drop the file.</span></div>
      <div class="kindtiles">${kinds.map(k => `
        <button class="kindtile" onclick="upKind('${u.id}','${k.id}')">
          <i class="kt"></i><b>${esc(k.name)}</b><span>${esc(k.what)}</span></button>`).join('')}</div>
    </div>`) : '';

  /* Whose it is and what it is called sit directly under the file they describe, beside the
     player — not as another step down the page. Nothing here needs a scroll to reach. */
  const details = u.file && ready ? `
    <div class="updetails">
      <div class="uprowline">
        <div class="field"><label>Advertiser</label>
          ${selectHtml(`adv-${u.id}`, [{ value: '', label: 'Choose…' },
            ...S.advertisers.map(a => ({ value: a.id, label: a.name, note: a.category || '' }))],
            { value: u.advertiser_id, search: 'Search advertisers',
              onPick: v => upField(u.id, 'advertiser_id', v) })}</div>
        <div class="field grow"><label>Name</label>
          <input id="name-${u.id}" value="${esc(u.name)}"
            placeholder="${esc({ lband: 'freshfizz_lband', band: 'arena_banner', ticker: 'Arena — 0% interest' }[f.id] || 'creative')}"
            oninput="upField('${u.id}','name',this.value)"></div>
      </div>
      <span class="hint">A creative only ever runs on this advertiser’s deals.</span>
    </div>` : '';

  const stage2 = f && u.kind ? `
    <div class="upstep ${u.file ? 'done' : 'now'}">
      <div class="upgrid2">
        <div class="upleft">
          ${deliveryHtml(u, f)}
          ${checkPanel(u)}
          ${details}
        </div>
        <div class="upright"><div id="stage-${u.id}"></div></div>
      </div>
    </div>` : '';


  const canSave = u.file && ready && u.advertiser_id;
  return `<div class="upflow">
    ${f ? settled('Ad type', f.name, 'format')
      : `<div class="upstep now">
      <div class="uphead"><b>What kind of ad is it?</b>
        <span>This decides where it sits on the screen.</span></div>
      ${formatTiles(u.format, 'upFormat', u.id)}
    </div>`}
    ${stepKind}
    ${stage2}
  </div>
  ${u.file && ready ? `<div class="actbar">
    <span class="grow"></span>
    <span class="ctx">${canSave ? 'Saved to the library — then you can place it on a campaign'
      : 'Choose the advertiser to save it'}</span>
    <button class="btn primary" id="save-${u.id}" onclick="upSave('${u.id}')"
      ${u.busy || !canSave ? 'disabled' : ''}>${u.busy ? 'Saving…' : 'Save creative'}</button>
  </div>` : ''}`;
}

function mountUploader(u) {
  const f = S.formats.find(x => x.id === u.format);
  if (!f) return;
  /* A ticker keeps its rules under `artwork`, because its delivery is a drawn strip. Everything
     else offers ONLY the chosen kind's types — the file picker should never show a file the
     checks are about to refuse. */
  const acc = (f.asset === 'text' ? f.artwork?.accepts
    : f.media ? f.media[u.kind]?.accepts
    : f.accepts) || [];
  const wrap = $(`drop-${u.id}`);
  if (wrap) {
    wrap.innerHTML = u.file
      ? `<div class="filerow"><b class="ell">${esc(u.file.name)}</b>
          <span>${kb(u.file.bytes)}${u.file.width ? ` · ${u.file.width}×${u.file.height}` : ''}</span>
          <button class="link" onclick="upReset('${u.id}')">Replace</button></div>`
      : `<div class="drop" id="dz-${u.id}" tabindex="0" role="button">
          <b>Drop the ${f.artwork ? 'strip' : (u.kind === 'video' ? 'clip' : u.kind === 'gif' ? 'GIF' : 'image')} here</b>
          <span class="dsub">or click to choose</span>
          <ul class="drules">${(f.artwork
            ? [`${f.artwork.height} px tall`, `${f.artwork.min_width}–${f.artwork.max_width} px wide`, 'PNG or JPG, RGB']
            : kindRules(f, u.kind)).map(r => `<li>${esc(r)}</li>`).join('')}</ul>
          <input type="file" id="fi-${u.id}" accept="${acc.join(',')}" hidden></div>
        ${sampleFor(f, u.kind) ? `<a class="sample" href="/samples/${sampleFor(f, u.kind)}" download
          onclick="event.stopPropagation()">↓ Download a sample that passes</a>` : ''}`;
    const dz = $(`dz-${u.id}`);
    if (dz) {
      const input = $(`fi-${u.id}`);
      dz.onclick = () => input.click();
      dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
      input.onchange = e => e.target.files[0] && upTake(u.id, e.target.files[0]);
      ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
      dz.addEventListener('drop', e => e.dataTransfer.files[0] && upTake(u.id, e.dataTransfer.files[0]));
    }
  }
  renderStage($(`stage-${u.id}`), u.format, u.url, u.file, { bare: !!u.minimal });
}

function upRender(u) {
  const host = $(`up-${u.id}`);
  if (!host) return;
  host.innerHTML = uploaderHtml(u);
  mountUploader(u);
  const foot = $('up-foot');
  if (foot && u.minimal) {
    const ready = u.checks && u.checks.every(c => c.ok);
    foot.innerHTML = `<button class="btn" onclick="upCancel('${u.id}')">Cancel</button>
      <button class="btn primary" onclick="upSave('${u.id}')" ${u.busy || !ready ? 'disabled' : ''}>
        ${u.busy ? 'Saving…' : 'Add to campaign'}</button>`;
  }
}

function upFormat(id, fmt) {
  const u = UPLOADERS[id];
  u.format = fmt; u.kind = null; u.file = u.url = u.checks = null;
  // a ticker only ever takes its strip, so it never asks which kind
  if (!kindsFor(S.formats.find(x => x.id === fmt)).length) u.kind = 'image';
  upRender(u);
}
function upKind(id, kind) { const u = UPLOADERS[id]; u.kind = kind; u.file = u.url = u.checks = null; upRender(u); }
/* Going back to a settled question drops the file, because the file only made sense under the
   answer that is being changed. */
function upBackTo(id, step) {
  const u = UPLOADERS[id];
  if (step === 'format') { u.format = null; u.kind = null; }
  else u.kind = null;
  u.raw = u.file = u.url = u.checks = null; u.name = '';
  upRender(u);
}
/* typing must not repaint the form under the cursor */

function upField(id, key, v) {
  const u = UPLOADERS[id];
  u[key] = v;
  if (key === 'advertiser_id') upRender(u);
  else { const b = document.querySelector(`[onclick="upSave('${id}')"]`); if (b) b.disabled = !(u.checks?.every(c => c.ok) && u.advertiser_id); }
}

function upReset(id) { const u = UPLOADERS[id]; u.raw = u.file = u.url = u.checks = null; u.name = ''; upRender(u); }

function upCancel(id) { const u = UPLOADERS[id]; u.onCancel && u.onCancel(); }

/* The browser reads the real file, so the duration and dimensions we check are the file's own. */
/* A JPEG's frame header says how many colour components it carries: 3 is RGB, 4 is CMYK. Browsers
   render a CMYK JPEG with the colours inverted rather than failing, so nothing else would catch it. */

async function jpegComponents(file) {
  if (!/jpe?g/i.test(file.type)) return null;
  const buf = new Uint8Array(await file.slice(0, 200000).arrayBuffer());
  for (let i = 2; i < buf.length - 9; ) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return buf[i + 9];
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD9)) { i += 2; continue; }
    i += 2 + ((buf[i + 2] << 8) | buf[i + 3]);
  }
  return null;
}

const fileKind = t => /^video\//i.test(t) ? 'video' : /gif/i.test(t) ? 'gif' : 'image';

/* One frame of a clip, captured to a canvas, kept as the list thumbnail and as the still we fall
   back to if a device cannot decode the video — so a clip that fails never leaves a hole. Scaled
   down, because it rides in the creative record. The blob URL is same-origin, so the canvas is not
   tainted and can be read back. */

async function posterFrame(url) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 8000); });
  try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch { /* some clips refuse a seek */ }
  await new Promise(ok => { v.onseeked = ok; setTimeout(ok, 1500); });
  const scale = Math.min(1, 960 / (v.videoWidth || 960));
  const cv = document.createElement('canvas');
  cv.width = Math.round((v.videoWidth || 1920) * scale);
  cv.height = Math.round((v.videoHeight || 1080) * scale);
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.72);
}

async function upTake(id, file) {
  const u = UPLOADERS[id];
  const url = URL.createObjectURL(file);
  const meta = { name: file.name, type: file.type, bytes: file.size, kind: fileKind(file.type) };
  try {
    if (meta.kind === 'video') {
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true; v.src = url;
      await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; setTimeout(no, 8000); });
      meta.duration_s = v.duration; meta.width = v.videoWidth; meta.height = v.videoHeight;
      meta.poster = await posterFrame(url).catch(() => null);
    } else {
      const i = new Image(); i.src = url;
      await new Promise((ok, no) => { i.onload = ok; i.onerror = no; setTimeout(no, 8000); });
      meta.width = i.naturalWidth; meta.height = i.naturalHeight;
    }
  } catch { return toast('Could not read that file', true); }
  const comp = await jpegComponents(file);
  if (comp) meta.components = comp;
  u.raw = file; u.file = meta; u.url = url;
  u.name = file.name.replace(/\.[a-z0-9]+$/i, '');
  const r = await API.creatives.preview(u.format, meta);
  u.checks = r.ok ? r.body.checks : null;
  upRender(u);
}

async function upSave(id) {
  const u = UPLOADERS[id];
  const name = $(`name-${u.id}`)?.value.trim() || u.name;
  u.busy = true; upRender(u);
  const r = await API.creatives.create({ format: u.format, name, file: u.file, advertiser_id: u.advertiser_id });
  if (!r.ok) {
    u.busy = false;
    if (r.body?.checks) u.checks = r.body.checks;      // the server is the authority on what may air
    upRender(u);
    return toast(r.body?.hint || 'Could not save it', true);
  }
  // keep the bytes too, so every screen can show it in place from now on
  if (u.raw) {
    await API.creatives.putFile(r.body.id, u.raw, u.file.type);
  }
  u.busy = false;
  await refresh();
  toast('Creative cleared to air');
  u.onSaved ? u.onSaved(r.body) : (go('creatives'), peekCreative(r.body.id));
}

/* the standalone page */

function uploadCreative(preselect) {
  makeUploader({ id: 'page', format: preselect || null, lock: !!preselect });
  S.view = 'upload'; renderUpload();
}

function renderUpload() {
  const u = UPLOADERS.page || makeUploader({ id: 'page' });
  // this view enters without going through render(), so it reserves its own room for the sticky bar
  document.body.classList.add('has-actbar');
  $('main').innerHTML = `
    <div class="head"><button class="back" onclick="go('creatives')">← Creatives</button></div>
    <div class="head"><h1 class="grow">Upload a creative</h1></div>
    <div id="up-page"></div>`;
  upRender(u);
}

/* From a creative straight into a booking — the journey runs both ways. `useCreative` (the deal
   chooser) lives in app.js; this is the hand-off that opens the ordinary builder with the format and
   the creative already in place. Format is locked, because the creative is what fixed it. */
