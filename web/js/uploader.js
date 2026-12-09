/* ═════ uploader.js — Creative intake: drop the files, check each one, save — and saving approves. ═════

   30 Nov 2026 (user calls, after a study of Ad Manager, Campaign Manager, DV360 and Meta): ad-ops
   drops a client's delivery in one go and the console works out which file is which from the file
   itself (probe.js reads it, the server's checks decide) — nobody answers "what kind of ad is it?" first.

   1 Dec 2026, the round-2 screen with the ad-ops decisions applied:
     · the advertiser is the title — "Upload for Freshfizz ▾", read from the file names when they say it;
     · one row per file: name, what it is, and its own language, website and offer end — set on one
       file, or for every file from the column head (the heading row was already there);
     · the player beside the list shows the chosen file, with its labels and note under it;
     · a file that fails is one red line and Replace; it is left out of the save;
     · Save is the approval (decision 2) — a still airs at once, a spot when Slike has made its copies;
     · then the page becomes "Put them on a campaign": that advertiser's campaigns of the type, one
       button each.

   One component, three doors:
     · page     — Creatives › Upload, ending on the campaign step;
     · inline   — inside the builder and the campaign page: advertiser and ad type fixed, saving attaches;
     · replace  — inside a creative's sheet: one file, saved as its next version.

   Rows repaint one at a time; nothing repaints the field being typed in.                         */

const UPLOADERS = {};
const MAX_FILES = 50;      // Ad Manager's bulk ceiling; a delivery bigger than this is two deliveries

/* A file that is known to pass, per ad type — offered beside a file that fails, with the template. */
const SAMPLES = {
  'lband:image': 'spare_lband_image.png', 'lband:gif': 'lband_gif.gif', 'lband:video': 'spare_lband_video.mp4',
  'band:image': 'banner_image.png', 'band:gif': 'spare_banner_gif.gif', 'band:video': 'banner_video.mp4',
  'ticker:image': 'ticker_artwork.png', 'spot:video': 'spot_tata_punch_15s.mp4',
};

const upFormat = id => S.formats.find(f => f.id === id);
const blankDetails = () => ({ language: [], landing_url: '', ends_on: null, labels: [], notes: '' });
const shortUrl = u => (u || '').replace(/^https:\/\//, '');
const badUrl = u => !!u && !/^https:\/\/\S+\.\S+$/i.test(u);

function makeUploader(opts) {
  const u = {
    id: opts.id, mode: opts.mode || 'page',
    lockFormat: opts.format || null, creative: opts.creative || null,
    advertiser_id: opts.advertiser_id || '', advChosen: !!opts.advertiser_id,
    rows: [], sel: null, seq: 0, saving: false, replacing: null,
    stage: 'files', saved: [], camps: null,
    ticked: new Set(), peek: null, campaign_id: '', allCamps: null,   // the page's grid (uploader-page.js)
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
  for (const file of list.slice(0, room)) u.rows.push(newRow(u, file));
  if (!u.sel && u.rows.length) u.sel = u.rows[0].key;
  if (upGuessAdvertiser(u)) upPaintHead(u);
  upPaint(u);
  // read them one after another: a tab decoding six videos at once helps nobody
  for (const r of u.rows.filter(x => x.state === 'reading')) await upRead(u, r);
}

const newRow = (u, file) => ({ key: `r${++u.seq}`, raw: file, url: null, meta: { name: file.name, bytes: file.size },
  // a long file name is cut to the 60 a creative's name may hold — shown in its field, with its count;
  // a strip the console drew from a typed line is named by the line
  name: u.mode === 'replace' ? u.creative.name : (file.tickerText || file.name.replace(/\.[a-z0-9]+$/i, '')).slice(0, 60).trim(),
  text: file.tickerText || null,
  state: 'reading', format: null, fits: null, checks: null, trackers: [], progress: 0, details: blankDetails() });

// Replace on a failing row: the new file takes its place and keeps whatever was already said about it
function upSwapFile(u, key, file) {
  const r = u.rows.find(x => x.key === key);
  if (!r || !file) return;
  Object.assign(r, { raw: file, url: null, meta: { name: file.name, bytes: file.size }, state: 'reading',
    format: null, fits: null, checks: null, error: null, duplicate_of: null, progress: 0 });
  u.sel = key;
  upPaintRow(u, r); upPaintInsp(u); upPaintFoot(u);
  upRead(u, r);
}

async function upRead(u, r) {
  try {
    const { meta, url } = await probeFile(r.raw);
    r.meta = meta; r.url = url;
    if (r.text) r.meta.text = r.text;   // the line the strip was drawn from rides the record (9 Dec 2026)
  } catch { r.state = 'unreadable'; upAfterRead(u, r); return; }
  const res = await API.creatives.preview(u.lockFormat || undefined, r.meta);
  if (!res.ok) { r.state = 'unreadable'; r.error = res.body?.hint; upAfterRead(u, r); return; }
  r.fits = res.body.fits || [];
  r.duplicate_of = res.body.duplicate_of || null;
  r.guess = u.lockFormat ? (res.body.fits || []).find(x => x.ok)?.format || null : res.body.format;
  r.format = u.lockFormat || res.body.format;
  r.checks = res.body.checks;
  r.state = 'checked';
  upAfterRead(u, r);
}

function upAfterRead(u, r) {
  upPaintRow(u, r);
  if (u.sel === r.key) upPaintInsp(u);
  upPaintHd(u);
  upPaintFoot(u);
}

const rowPasses = r => r.state === 'checked' && r.checks?.every(c => c.ok);
const saveable = u => u.rows.filter(rowPasses);

/* The advertiser, read from the file names: "freshfizz_diwali_lband.png" is Freshfizz's. Only when every
   name that says one says the same one, and never once a person has chosen. */
const squash = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function upGuessAdvertiser(u) {
  if (u.mode !== 'page' || u.advChosen) return false;
  const keys = S.advertisers.map(a => ({ id: a.id,
    keys: [squash(a.name), squash(a.name.split(/\s+/)[0])].filter(k => k.length >= 4) }));
  const hits = new Set();
  for (const r of u.rows) {
    const f = squash(r.meta.name);
    const a = keys.find(x => x.keys.some(k => f.includes(k)));
    if (a) hits.add(a.id);
  }
  const next = hits.size === 1 ? [...hits][0] : '';
  if (next === u.advertiser_id) return false;
  u.advertiser_id = next;
  return true;
}

/* What is wrong with a row, as one line for the row and the full list for the side — or null. */
function problemsOf(u, r) {
  if (r.state === 'unreadable') return { line: `Could not read this file${r.error ? ` — ${r.error}` : ''}`, lines: [] };
  if (r.state === 'failed') return { line: `Not saved — ${r.error || 'try again'}`, lines: [] };
  if (r.state !== 'checked' || rowPasses(r)) return null;
  if (u.lockFormat && r.guess && r.guess !== u.lockFormat) {
    const is = upFormat(r.guess).name, wants = upFormat(u.lockFormat).name;
    return { line: `This is ${anA(is)} — ${u.mode === 'replace' ? `this creative is ${anA(wants)}` : `this campaign plays ${typeWord(wants)}s`}`, lines: [] };
  }
  const bad = (r.checks || []).filter(c => !c.ok);
  const first = bad[0].detail.split('. ')[0];
  return { line: bad.length > 1 ? `${first} · and ${bad.length - 1} more` : first,
    lines: bad.map(c => `${c.label}: ${c.detail}`) };
}

/* ---------- painting ---------- */

const hasCols = u => u.mode !== 'replace';
const hasInsp = u => u.mode !== 'replace';

function upPaint(u) {
  if (u.mode === 'page') return upPaintPage(u);
  const host = $(`up-${u.id}`);
  if (!host) return;
  const f = u.lockFormat && upFormat(u.lockFormat);
  const drop = u.mode === 'replace' ? 'Drop the new file' : f ? `Drop ${typeWord(f.name)} files` : 'Drop files';
  host.innerHTML = `<div class="ul m-${u.mode} ${hasCols(u) ? 'cols' : ''}" id="ul-${u.id}">
    <input type="file" id="fi-${u.id}" ${u.mode === 'replace' ? '' : 'multiple'} accept="${esc(upAccept(u))}" hidden>
    ${u.rows.length ? `
      <div class="ul-grid">
        <section class="ul-files">
          <div class="ul-table">
            ${hasCols(u) ? `<div class="ul-hd" id="hd-${u.id}"></div>` : ''}
            ${u.rows.map(r => `<div class="ul-row" id="row-${u.id}-${r.key}"></div>`).join('')}
          </div>
          ${u.mode === 'replace' ? '' : `<button class="ul-add" onclick="upPick('${u.id}')">+ Add files</button>`}
        </section>
        ${hasInsp(u) ? `<section class="ul-insp" id="insp-${u.id}"></section>` : ''}
      </div>`
    : `<div class="ul-drop" id="dz-${u.id}" tabindex="0" role="button">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>
        <b>${esc(drop)}</b>
        ${u.mode === 'page' ? '<span>L-band · banner · ticker · video spot</span>' : ''}
        <span class="ul-dropacts"><span class="btn ghost small">${u.mode === 'replace' ? 'Choose file' : 'Choose files'}</span>
          ${u.mode !== 'replace' && (!u.lockFormat || u.lockFormat === 'ticker') ? `<button class="btn ghost small" onclick="event.stopPropagation();upTypeTicker('${u.id}')">Type a ticker</button>` : ''}</span>
      </div>`}
  </div>`;
  upWire(u);
  upPaintHd(u);
  u.rows.forEach(r => upPaintRow(u, r));
  upPaintInsp(u);
  upPaintFoot(u);
}

function upAccept(u) {
  const fmts = u.lockFormat ? [upFormat(u.lockFormat)] : S.formats;
  const types = new Set(fmts.flatMap(f => f.artwork ? f.artwork.accepts
    : f.media ? Object.values(f.media).flatMap(m => m.accepts) : f.accepts || []));
  return [...types, '.mov'].join(',');
}

// the whole uploader takes a drop — onto the empty zone or onto the list of files already there
function upWire(u) {
  const root = $(`ul-${u.id}`), input = $(`fi-${u.id}`), dz = $(`dz-${u.id}`);
  if (!root) return;
  if (dz) {
    dz.onclick = () => upPick(u.id);
    dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); upPick(u.id); } };
  }
  input.onchange = e => {
    const files = e.target.files;
    if (files.length) { if (u.replacing) upSwapFile(u, u.replacing, files[0]); else upAdd(u.id, files); }
    u.replacing = null; e.target.value = '';
  };
  ['dragenter', 'dragover'].forEach(t => root.addEventListener(t, e => { e.preventDefault(); root.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => root.addEventListener(t, e => { e.preventDefault(); root.classList.remove('over'); }));
  root.addEventListener('drop', e => e.dataTransfer.files.length && upAdd(u.id, e.dataTransfer.files));
}

function upPick(id) { UPLOADERS[id].replacing = null; $(`fi-${id}`)?.click(); }

/* ---------- a typed ticker (9 Dec 2026, user call: the console draws the strip) ----------
   The player draws no type (1 Nov 2026), so a ticker is always a strip on the wire. Ad-ops types the
   line here and the console draws it into the band's 120-px strip in the house font — the system's
   Devanagari and Tamil faces included — repeated to fill one frame so the loop never shows a gap, with
   the clear ends the strip check asks for. The PNG then goes through the same checks, the same save
   and the same Slike hand-off as a strip an agency drew; the record keeps the line beside it. */
const TICKER_FONT = '600 64px "Noto Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Kohinoor Devanagari", "Devanagari MT", "Tamil MN", "Nirmala UI", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const TK = { id: null, text: '', url: null, canvas: null, t: null };
const tickerSpec = () => {
  const f = (S.formats || []).find(x => x.id === 'ticker');
  return { min_chars: f?.min_chars || 8, max_chars: f?.max_chars || 90,
    height: 120, min_width: 1920, max_width: 7680, clear_ends: 40, speed_px_s: 200, ...(f?.artwork || {}) };
};
function tickerStrip(text) {
  const a = tickerSpec();
  const GAP = 120, H = a.height, PAD = a.clear_ends;
  const m = document.createElement('canvas').getContext('2d');
  m.font = TICKER_FONT;
  const tw = Math.ceil(m.measureText(text).width);
  // the line, a gap, again — until one frame is filled, so the seam of the loop reads as more of the line
  const unit = tw + GAP;
  const copies = Math.max(1, Math.ceil((a.min_width - PAD * 2 + GAP) / unit));
  const W = Math.min(a.max_width, PAD * 2 + copies * unit - GAP);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.font = TICKER_FONT; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  for (let i = 0; i < copies; i++) ctx.fillText(text, PAD + i * unit, H / 2 + 2);
  return { canvas: c, width: W, height: H, copies };
}
const tkLine = v => String(v || '').replace(/\s+/g, ' ').trim();
function upTypeTicker(id) {
  const a = tickerSpec();
  TK.id = id; TK.text = ''; TK.canvas = null;
  if (TK.url) { URL.revokeObjectURL(TK.url); TK.url = null; }
  openSheet(`
    <div class="sh"><h2>Type a ticker</h2><button class="x" onclick="closeSheet()" aria-label="Close">✕</button></div>
    <div class="sb">
      <div class="field"><label>The line <span class="hint" id="tkCount">${a.min_chars}–${a.max_chars} characters</span></label>
        <textarea id="tkText" rows="2" maxlength="${a.max_chars}" aria-label="The line" oninput="tkType(this.value)"></textarea></div>
      <div class="ul-stage tk-stage" id="tkStage"></div>
      <div class="smallnote" id="tkFact"></div>
    </div>
    <div class="sf"><button class="btn ghost" onclick="closeSheet()">Cancel</button>
      <button class="btn" id="tkAdd" disabled onclick="tkAdd()">Add</button></div>`);
  $('tkText').focus();
  tkType('');
}
function tkType(v) {
  const a = tickerSpec(), text = tkLine(v), n = text.length;
  TK.text = text;
  const ok = n >= a.min_chars && n <= a.max_chars;
  const count = $('tkCount'), add = $('tkAdd');
  if (count) { count.textContent = n ? `${n} of ${a.max_chars}${n < a.min_chars ? ` — at least ${a.min_chars}` : ''}` : `${a.min_chars}–${a.max_chars} characters`; count.classList.toggle('warn', n > 0 && !ok); }
  if (add) add.disabled = !ok;
  clearTimeout(TK.t);
  TK.t = setTimeout(() => tkDraw(text), 120);
}
function tkDraw(text) {
  const stage = $('tkStage'), fact = $('tkFact');
  if (!stage) return;
  if (!text) { TK.canvas = null; renderStage(stage, 'ticker', null, null, { bare: true }); if (fact) fact.textContent = ''; return; }
  const strip = tickerStrip(text);
  TK.canvas = strip.canvas;
  strip.canvas.toBlob(blob => {
    if (TK.text !== text || !$('tkStage')) return;
    if (TK.url) URL.revokeObjectURL(TK.url);
    TK.url = URL.createObjectURL(blob);
    renderStage($('tkStage'), 'ticker', TK.url, { type: 'image/png', kind: 'image', width: strip.width, height: strip.height, text }, { bare: true });
    const a = tickerSpec();
    if ($('tkFact')) $('tkFact').textContent = `${strip.width} × ${strip.height} · one pass ${Math.round((strip.width / a.speed_px_s) * 10) / 10} s`;
  }, 'image/png');
}
function tkAdd() {
  const text = TK.text, id = TK.id;
  if (!text || !TK.canvas || !UPLOADERS[id]) return;
  const slug = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ticker';
  TK.canvas.toBlob(blob => {
    const file = new File([blob], `${slug}.png`, { type: 'image/png' });
    file.tickerText = text;
    closeSheet();
    upAdd(id, [file]);
  }, 'image/png');
}
function upReplaceRow(id, key) { UPLOADERS[id].replacing = key; $(`fi-${id}`)?.click(); }

/* THE HEADING ROW — Name · Language · Website · Offer ends. With two or more files that pass, each of
   the last three is a menu that sets it for every one of them. */
function upPaintHd(u) {
  if (u.mode === 'page') return upPaintPageHd(u);
  const host = $(`hd-${u.id}`);
  if (!host) return;
  const ok = saveable(u), many = ok.length > 1;
  const all = `<div class="phint">For all ${ok.length} files</div>`;
  const head = (key, label, panel) => many
    ? `<span class="ul-h">${pickerHtml(`h${key}-${u.id}`, label, 0, null, all + panel)}</span>` : `<span class="ul-h plain">${label}</span>`;
  // the websites already typed are what "for all" offers — nothing is invented
  u.urls = [...new Set(ok.map(r => r.details.landing_url).filter(x => x && !badUrl(x)))];
  const common = ok.length && ok.every(r => r.details.ends_on === ok[0].details.ends_on) ? ok[0].details.ends_on : null;
  RANGE_CTX[`offer-all-${u.id}`] = {
    id: `hends-${u.id}`, single: true, label: 'Offer ends',
    get: () => ({ starts: common, ends: common }), set: v => upAllEnds(u.id, v.ends),
    cal: () => RANGE_CTX[`offer-all-${u.id}`]._cal, setCal: v => { RANGE_CTX[`offer-all-${u.id}`]._cal = v; },
    clear: () => upAllEnds(u.id, null), done: () => { closePickers(); upPaintHd(u); },
  };
  host.innerHTML = `<span></span><span class="ul-h plain">Name</span>
    ${head('lang', 'Language', (S.languages || []).map(l => `
      <button class="opt ${ok.length && ok.every(r => r.details.language.includes(l.id)) ? 'on' : ''}" data-v="${l.id}"
        onclick="upAllLang('${u.id}','${l.id}')"><span class="bx">✓</span><span class="nm">${esc(l.name)}</span></button>`).join(''))}
    ${head('url', 'Website', u.urls.length
      ? u.urls.map((x, i) => `<button class="opt" onclick="closePickers();upAllUrl('${u.id}',${i})"><span class="nm">Use ${esc(shortUrl(x))}</span></button>`).join('')
      : '<div class="phint">Type it on one file first</div>')}
    ${head('ends', 'Offer ends', rangeCalHtml(`offer-all-${u.id}`))}
    <span></span>`;
}

function upAllLang(id, l) {
  const u = UPLOADERS[id], ok = saveable(u);
  const on = ok.every(r => r.details.language.includes(l));
  ok.forEach(r => { r.details.language = on ? r.details.language.filter(x => x !== l) : [...new Set([...r.details.language, l])]; });
  // the checklist stays open: its ticks change in place, the rows repaint under it
  $(`hlang-${id}`)?.querySelector(`.opt[data-v="${l}"]`)?.classList.toggle('on', !on);
  ok.forEach(r => upPaintRow(u, r));
}
function upAllUrl(id, i) {
  const u = UPLOADERS[id], v = u.urls[i];
  saveable(u).forEach(r => { r.details.landing_url = v; upPaintRow(u, r); });
  upPaintFoot(u);
}
function upAllEnds(id, v) {
  const u = UPLOADERS[id];
  saveable(u).forEach(r => { r.details.ends_on = v; upPaintRow(u, r); });
}

/* ONE ROW — a file that passes: picture, name, what it is, and its own details as quiet text that turns
   into a field when touched. A file that fails: its name and one red line, with Replace. */
function upPaintRow(u, r) {
  if (u.mode === 'page') return upPaintPageRow(u, r);
  const host = $(`row-${u.id}-${r.key}`);
  if (!host) return;
  const p = problemsOf(u, r);
  const busy = u.saving || r.state === 'saving' || r.state === 'saved';
  host.className = `ul-row ${u.sel === r.key ? 'on' : ''} ${p ? 'bad' : ''} ${r.state}`;
  host.onclick = e => upSelect(u.id, r.key, e);
  const still = r.meta.kind === 'video' ? r.meta.poster : r.url;
  const thumb = `<span class="ul-thumb">${still ? `<img src="${still}" alt="">` : ''}</span>`;
  const x = busy || u.mode === 'replace' ? '<span></span>'
    : `<button class="ul-x" aria-label="Remove this file" onclick="event.stopPropagation();upRemove('${u.id}','${r.key}')">${I_X}</button>`;
  if (r.state === 'reading') {
    host.innerHTML = `${thumb}<div class="ul-name span"><b class="ell">${esc(r.name)}</b>
      <div class="ul-meta"><i class="spin"></i>Reading</div></div>${x}`;
    return;
  }
  if (p) {
    host.innerHTML = `${thumb}<div class="ul-name span"><b class="ell">${esc(r.name)}</b>
        <div class="ul-problem">${esc(p.line)}</div>
        ${!hasInsp(u) && p.lines.length > 1 ? `<ul class="ul-fix">${p.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>
      <div class="ul-c end">${busy ? '' : `<button class="btn ghost small" onclick="event.stopPropagation();upReplaceRow('${u.id}','${r.key}')">Replace</button>`}</div>${x}`;
    return;
  }
  const meta = r.state === 'saving'
    ? `<span class="upbar"><i id="pg-${u.id}-${r.key}" style="width:${Math.round(r.progress * 100)}%"></i></span>Uploading`
    : r.state === 'saved' ? '✓ Saved' : esc(metaLine(r));
  // the same bytes are already in the library — named, never refused
  const dup = r.duplicate_of && r.state === 'checked' ? `<div class="ul-dup">In the library as “${esc(r.duplicate_of.name)}”</div>` : '';
  const d = r.details;
  host.innerHTML = `${thumb}
    <div class="ul-name">${u.mode === 'replace' || busy ? `<b class="ell">${esc(r.name)}</b>`
      : `<input class="qv nm" value="${esc(r.name)}" maxlength="60" aria-label="Name" oninput="upRowName('${u.id}','${r.key}',this.value)">`}
      <div class="ul-meta">${meta}</div>${dup}</div>
    ${hasCols(u) ? `
      <div class="ul-c ${d.language.length ? '' : 'unset'}" id="lc-${u.id}-${r.key}">${langPickerHtml(`ln-${u.id}-${r.key}`, d.language, `upRowLang('${u.id}','${r.key}','{v}')`)}</div>
      <div class="ul-c"><input class="qv ${d.landing_url ? '' : 'unset'} ${badUrl(d.landing_url) ? 'badline' : ''}" placeholder="None"
        value="${esc(shortUrl(d.landing_url))}" aria-label="Website" ${busy ? 'disabled' : ''}
        onfocus="upUrlFocus(this,'${u.id}','${r.key}')" oninput="UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.landing_url=this.value"
        onblur="upUrlBlur('${u.id}','${r.key}')"></div>
      <div class="ul-c ${d.ends_on ? '' : 'unset'}">${offerPickerHtml(`${u.id}-${r.key}`, () => r.details.ends_on,
        v => { r.details.ends_on = v; }, () => { closePickers(); upPaintRow(u, r); upPaintHd(u); })}</div>` : '<span></span>'}
    ${x}`;
}

// "L-band · GIF · 1920 × 1080" — what tells the still and the animated cut apart, nothing more
function metaLine(r) {
  const f = upFormat(r.format);
  const kind = r.format === 'spot' ? '' : { image: 'Still', gif: 'GIF', video: 'Video' }[r.meta.kind] || '';
  return [f?.name, kind, r.meta.duration_s ? `${(+r.meta.duration_s).toFixed(1)} s` : '',
    r.meta.width ? `${r.meta.width} × ${r.meta.height}` : ''].filter(Boolean).join(' · ');
}

function upSelect(id, key, e) {
  if (e?.target.closest('input,textarea,button,a,.picker')) return;
  const u = UPLOADERS[id];
  if (u.mode === 'page') return upOpenSide(id, key);
  if (!hasInsp(u) || u.sel === key) return;
  u.sel = key;
  u.rows.forEach(r => $(`row-${id}-${r.key}`)?.classList.toggle('on', r.key === key));
  upPaintInsp(u);
}

function upRowName(id, key, v) { UPLOADERS[id].rows.find(r => r.key === key).name = v; }
function upRowLang(id, key, v) {
  const u = UPLOADERS[id], r = u.rows.find(x => x.key === key), d = r.details;
  d.language = d.language.includes(v) ? d.language.filter(x => x !== v) : [...d.language, v];
  syncLangPicker(`ln-${id}-${key}`, d.language);
  $(`lc-${id}-${key}`)?.classList.toggle('unset', !d.language.length);
}
// the website reads short ("freshfizz.example/diwali") until touched; a bare address gains https://
function upUrlFocus(el, id, key) { el.value = UPLOADERS[id].rows.find(r => r.key === key).details.landing_url; }
function upUrlBlur(id, key) {
  const u = UPLOADERS[id], r = u.rows.find(x => x.key === key);
  let v = (r.details.landing_url || '').trim();
  if (v && !/^[a-z]+:\/\//i.test(v)) v = `https://${v}`;
  r.details.landing_url = v;
  upPaintRow(u, r); upPaintHd(u); upPaintFoot(u);
}

function upRemove(id, key) {
  const u = UPLOADERS[id];
  u.ticked?.delete(key);
  u.rows = u.rows.filter(r => r.key !== key);
  if (u.sel === key) u.sel = u.rows[0]?.key || null;
  if (!u.rows.length) { upPaint(u); return; }
  $(`row-${id}-${key}`)?.remove();
  u.rows.forEach(r => $(`row-${id}-${r.key}`)?.classList.toggle('on', r.key === u.sel));
  upPaintHd(u); upPaintInsp(u); upPaintFoot(u);
}

function upSetType(id, key, format) {
  const u = UPLOADERS[id], r = u.rows.find(x => x.key === key);
  const fit = (r.fits || []).find(x => x.format === format);
  if (!fit?.ok) return;
  r.format = format; r.checks = fit.checks;
  upPaintRow(u, r); upPaintInsp(u); upPaintFoot(u);
}

function upSetAdvertiser(id, v) {
  const u = UPLOADERS[id];
  u.advertiser_id = v; u.advChosen = true;
  // the campaign belongs to the advertiser: another advertiser's is let go
  if (u.campaign_id && !upCampsFor(u).some(c => c.id === u.campaign_id)) u.campaign_id = '';
  upPaintSetup(u);
  upPaintFoot(u);
}

/* THE SIDE — the chosen file in the player, because saving approves what you have just looked at; its
   labels and note under it (rare, so they live here, not on every row). A file that fails shows itself
   as sent, every check it missed, Replace, and the template and a file that passes for its type. */
function upPaintInsp(u) {
  if (u.mode === 'page') return upPaintSide(u);
  const host = $(`insp-${u.id}`);
  if (!host) return;
  const r = u.rows.find(x => x.key === u.sel);
  if (!r) { host.innerHTML = ''; return; }
  if (r.state === 'reading') { host.innerHTML = `<div class="ul-wait"><i class="spin"></i>Reading ${esc(r.meta.name)}</div>`; return; }
  const p = problemsOf(u, r);
  if (p) {
    const still = r.meta.kind === 'video' ? r.meta.poster : r.url;
    const sample = SAMPLES[`${r.format}:${r.meta.kind}`] || SAMPLES[`${r.format}:image`];
    host.innerHTML = `
      <div class="ul-raw">${still ? `<img src="${still}" alt="${esc(r.name)} as sent">` : ''}</div>
      <div class="ul-probs"><b>${esc(r.name)}</b>
        ${(p.lines.length ? p.lines : [p.line]).map(l => `<div class="ul-problem">${esc(l)}</div>`).join('')}</div>
      <div class="ul-fixacts">
        <button class="btn ghost small" onclick="upReplaceRow('${u.id}','${r.key}')">Replace</button>
        ${r.format ? `<a href="${API.formats.templateUrl(r.format)}" download>${r.format === 'spot' ? 'Safe-area guide' : 'Template'}</a>` : ''}
        ${sample ? `<a href="/samples/${sample}" download>A file that passes</a>` : ''}
      </div>`;
    return;
  }
  const d = r.details;
  const alt = !u.lockFormat ? (r.fits || []).filter(x => x.ok) : [];
  host.innerHTML = `
    <div class="ul-stage" id="st-${u.id}-${r.key}"></div>
    <div class="ul-kv">
      ${alt.length > 1 ? `<div class="kv"><span>Ad type</span><div class="seg">${alt.map(x => `
        <button class="${x.format === r.format ? 'on' : ''}" onclick="upSetType('${u.id}','${r.key}','${x.format}')">${esc(upFormat(x.format).name)}</button>`).join('')}</div></div>` : ''}
      <div class="kv"><span>Labels</span>${labelsHtml(`lb-${u.id}-${r.key}`, d.labels, 'None')}</div>
      <div class="kv"><span>Note</span><textarea class="qv" rows="1" maxlength="600" placeholder="None"
        oninput="UPLOADERS['${u.id}'].rows.find(x=>x.key==='${r.key}').details.notes=this.value">${esc(d.notes)}</textarea></div>
      ${r.format === 'spot' ? `<div class="kv"><span>Pixels</span>${pixelsHtml(`${u.id}:${r.key}`, r.trackers)}</div>` : ''}
    </div>`;
  renderStage($(`st-${u.id}-${r.key}`), r.format, r.url, r.meta, { bare: true });
}

/* ---------- the one button ---------- */

const nextVersionOf = c => Math.max(c.version || 1, c.pending?.version || 0, ...(c.versions || []).map(v => v.version || 0)) + 1;

// why Save is off — said on the button's hover, never as a sentence on the page
function upBlock(u) {
  if (!u.rows.length) return 'Drop files first';
  if (u.rows.some(r => r.state === 'reading')) return 'Reading the files';
  if (u.mode === 'page' && !u.advertiser_id) return 'Choose the advertiser';
  const ok = saveable(u);
  if (!ok.length) return 'No file passes yet';
  if (ok.some(r => badUrl(r.details.landing_url))) return 'A website needs a full https:// address';
  return '';
}

function upPaintFoot(u) {
  const n = saveable(u).length, why = upBlock(u);
  const label = u.saving ? 'Saving…'
    : u.mode === 'replace' ? `Save as version ${nextVersionOf(u.creative)}`
    : u.mode === 'inline' ? `Add ${n || ''}`.trim() : `Save ${n || ''}`.trim();
  const off = !!why || u.saving;
  if (u.mode === 'page') {
    upPaintBar(u);           // the counts move; a selection's bar keeps its fields
    upPaintSetupHint(u);
    const b = $('upSaveBtn');
    if (!b) return;
    b.hidden = !u.rows.length;
    b.textContent = label; b.disabled = off; b.title = why;
    return;
  }
  const foot = $(`upfoot-${u.id}`);
  if (foot) foot.innerHTML = `<span class="grow"></span>
    <button class="btn ghost" onclick="upCancel('${u.id}')">Cancel</button>
    <button class="btn" onclick="upSave('${u.id}')" ${off ? 'disabled' : ''} title="${esc(why)}">${esc(label)}</button>`;
}

function upCancel(id) { UPLOADERS[id].onCancel?.(); }

/* ---------- saving ----------
   Record first (the server re-runs every check and is the authority), then the bytes, with progress.
   Saving is the approval (decision 2) — there is no other step: a still airs at once, a spot's bytes
   go on to Slike and it airs the moment Slike answers. */

async function upSave(id) {
  const u = UPLOADERS[id];
  const list = saveable(u);
  if (upBlock(u) || u.saving) return;
  u.saving = true;
  // a selection is for editing before Save; once saving starts it would only point at locked rows
  if (u.ticked?.size) { u.ticked.clear(); if (u.mode === 'page') upPaintPageHd(u); }
  upPaintFoot(u);
  u.rows.forEach(r => upPaintRow(u, r));
  const saved = [];
  for (const r of list) {
    r.state = 'saving'; r.progress = 0; upPaintRow(u, r);
    let rec, version = 1;
    if (u.mode === 'replace') {
      const res = await API.creatives.replace(u.creative.id, { file: r.meta });
      if (!res.ok) { upFailed(u, r, res); continue; }
      rec = res.body; version = res.body.new_version;
    } else {
      const d = r.details;
      const res = await API.creatives.create({ format: r.format, name: r.name.trim() || r.meta.name, file: r.meta,
        advertiser_id: u.advertiser_id, trackers: r.trackers.filter(t => t.url.trim()),
        language: d.language, labels: d.labels, notes: d.notes.trim(), ends_on: d.ends_on, landing_url: d.landing_url || null });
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
  if (u.mode !== 'page') { if (saved.length) u.onSaved?.(saved); else { upPaintFoot(u); u.rows.forEach(r => upPaintRow(u, r)); } return; }
  if (!saved.length) { upPaintFoot(u); u.rows.forEach(r => upPaintRow(u, r)); return; }
  u.saved = saved.map(c => S.creatives.find(x => x.id === c.id) || c);
  // a campaign chosen up front takes them now and the page ends on it; else the campaign step
  if (u.campaign_id && await upAttach(u.id, u.campaign_id)) return;
  u.ticked = new Set();
  u.stage = 'done';
  upPaintHead(u); upPaint(u);
  upLoadCamps(u);
}

function upFailed(u, r, res) {
  r.state = 'failed';
  r.error = res.body?.hint || res.body?.error || 'the server did not take it';
  if (res.body?.checks) { r.checks = res.body.checks; r.state = 'checked'; }   // the server is the authority
  upPaintRow(u, r);
}

/* ---------- after saving: put them on a campaign ----------
   That advertiser's campaigns that play what was saved and have not ended, one button each — Attach
   where nothing is on it yet, Add to rotation beside what is. Undo takes it back off. */

async function upLoadCamps(u) {
  const r = await API.campaigns.list();
  const fmts = new Set(u.saved.map(c => c.format));
  u.camps = (r.ok ? r.body.campaigns : [])
    .filter(c => c.advertiser_id === u.advertiser_id && fmts.has(c.format) && c.phase !== 'ended')
    .sort((a, b) => (a.flight.starts < b.flight.starts ? -1 : 1));
  if (UPLOADERS[u.id] === u && u.stage === 'done') upPaint(u);
}

function doneHtml(u) {
  const adv = S.advertisers.find(a => a.id === u.advertiser_id)?.name || '';
  const types = [...new Set(u.saved.map(c => formatName(c.format)))];
  const left = u.rows.filter(r => r.state !== 'saved');
  const camps = u.camps;
  const row = c => `<div class="ul-camp">
      <div class="grow"><b>${esc(c.name)}</b>
        <div class="smallnote">${campPill(c)} · ${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}${types.length > 1 ? ` · ${esc(formatName(c.format))}` : ''}</div></div>
      <button class="btn ghost small" onclick="upAttach('${u.id}','${c.id}')">${c.creatives ? 'Add to rotation' : 'Attach'}</button>
    </div>`;
  return `<div class="ul-done">
    <div class="ul-dh"><h2>Put them on a campaign</h2><span class="smallnote">${esc(adv)} · ${esc(types.join(', '))}</span></div>
    <section class="card ul-camps">${camps === null ? '<div class="smallnote">Loading…</div>'
      : camps.length ? camps.map(row).join('')
      : `<div class="smallnote">No ${esc(adv)} campaign plays ${esc(types.map(t => `${typeWord(t)}s`).join(' or '))}.</div>`}</section>
    ${left.length ? `<div class="smallnote">Not saved: ${esc(left.map(r => `${r.meta.name} (${problemsOf(u, r)?.line || 'not saved'})`).join(', '))}</div>` : ''}
  </div>`;
}

const attachmentList = c => (c.creatives || []).map(({ creative_id, share, properties, platforms, starts, ends }) =>
  ({ creative_id, share, properties, platforms, starts, ends }));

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
function labelsHtml(id, list, placeholder = 'e.g. diwali, launch week') {
  LABELS[id] = list;
  return `<div class="lblbox" onclick="$('${id}-in').focus()">
    <span id="${id}-chips">${lblChips(id)}</span>
    <input id="${id}-in" placeholder="${list.length ? '' : esc(placeholder)}" maxlength="24"
      onkeydown="lblKey('${id}', event)" onblur="lblAdd('${id}', this)"></div>`;
}
const lblChips = id => LABELS[id].map((l, i) => `<span class="lblchip">${esc(l)}<button onclick="event.stopPropagation();lblDrop('${id}',${i})" aria-label="Remove label ${esc(l)}">${I_X}</button></span>`).join('');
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
      ${selectHtml(`pxe-${key.replace(':', '-')}-${i}`, evs.map(e => ({ value: e.id, label: e.name })),
        { value: t.event, onPick: v => { PIXEL_ROWS[key][i].event = v; } })}
      <input value="${esc(t.url)}" placeholder="https://" oninput="PIXEL_ROWS['${key}'][${i}].url=this.value">
      <button class="upx" aria-label="Remove this pixel" onclick="pxDrop('${key}',${i})">${I_X}</button>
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

/* the standalone page: Creatives › Upload */
function uploadCreative() {
  makeUploader({ id: 'page', mode: 'page' });
  S.view = 'upload'; render();
}

function renderUpload() {
  const u = UPLOADERS.page || makeUploader({ id: 'page', mode: 'page' });
  $('main').innerHTML = `<div class="ehead ul-head" id="upHead"></div><div id="up-page"></div>`;
  upPaintHead(u);
  upPaint(u);
  if (!u.allCamps) upLoadAllCamps(u);
}

/* The head: the advertiser is the title ("Upload for Freshfizz ▾"), Save beside it. After saving it
   says what was saved, with the files' pictures, then Upload more and Done. */
function upPaintHead(u) {
  const host = $('upHead');
  if (!host || u.mode !== 'page') return;
  const back = `<button class="eh-back" onclick="go('creatives')">←</button>`;
  if (u.stage === 'done') {
    const adv = S.advertisers.find(a => a.id === u.advertiser_id)?.name || '';
    host.innerHTML = `${back}<span class="ul-tick">✓</span>
      <h1>${u.saved.length} saved for ${esc(adv)}</h1>
      <span class="ul-minis">${u.saved.map(c => thumb(c, 40)).join('')}</span>
      <span class="eh-gap"></span>
      <button class="btn ghost" onclick="uploadCreative()">Upload more</button>
      <button class="btn" onclick="go('creatives')">Done</button>`;
    return;
  }
  host.innerHTML = `${back}<h1>Upload creatives</h1>
    <span class="eh-gap"></span>
    <button class="btn" id="upSaveBtn" onclick="upSave('${u.id}')" hidden></button>`;
  upPaintFoot(u);
}

/* From a creative straight into a booking — the journey runs both ways. The deal chooser lives in
   the creative sheet; the builder opens with the format and the creative already in place. */
