/* ═════ probe.js — what a file really is, read by the browser from its own bytes. ═════

   Every fact the checks are run on comes from the file, never from its name or what someone typed:
   the pixels, the length, the codec, the frame rate, whether there is a sound track, how loud it is,
   a fingerprint to spot a file already in the library. Nothing here is estimated — a fact the file
   does not say is left out, and the checks then refuse it as unread.

     probeFile(file) → { name, type, bytes, kind, width, height, duration_s, poster, components,
                         codec, fps, fps_constant, audio, audio_codec, loudness_lufs, sha256 }          */

/* ---------- the MP4 / MOV box walk ----------
   ISO base media files are nested boxes: size, type, body. The facts live in `moov` — each track's
   handler (video or sound), its sample description (the codec), its timescale and sample durations
   (the frame rate). `moov` can sit after the media itself, so the top level is walked by headers
   only — reading 16 bytes per box, never the media — and only `moov` is read whole. */

const fourcc = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

function mp4Boxes(v, from, to) {
  const out = [];
  for (let o = from; o + 8 <= to; ) {
    let size = v.getUint32(o), head = 8;
    const type = fourcc(v, o + 4);
    if (size === 1) { size = Number(v.getBigUint64(o + 8)); head = 16; }
    else if (size === 0) size = to - o;
    if (size < head || o + size > to) break;
    out.push({ type, start: o + head, end: o + size });
    o += size;
  }
  return out;
}
const mp4Child = (v, box, type) => mp4Boxes(v, box.start, box.end).find(b => b.type === type);
const mp4Path = (v, box, ...types) => types.reduce((b, t) => b && mp4Child(v, b, t), box);

async function findMoov(file) {
  for (let o = 0; o + 8 <= file.size; ) {
    const h = new DataView(await file.slice(o, o + 16).arrayBuffer());
    let size = h.getUint32(0), head = 8;
    const type = fourcc(h, 4);
    if (size === 1) { size = Number(h.getBigUint64(8)); head = 16; }
    else if (size === 0) size = file.size - o;
    if (size < head) return null;
    if (type === 'moov') {
      const buf = await file.slice(o, o + size).arrayBuffer();
      return { v: new DataView(buf), box: { type, start: head, end: size } };
    }
    o += size;
  }
  return null;
}

function readTrack(v, trak) {
  const mdia = mp4Child(v, trak, 'mdia');
  if (!mdia) return null;
  const hdlr = mp4Child(v, mdia, 'hdlr');
  const handler = hdlr ? fourcc(v, hdlr.start + 8) : '';
  const mdhd = mp4Child(v, mdia, 'mdhd');
  let timescale = 0, duration = 0;
  if (mdhd) {
    const ver = v.getUint8(mdhd.start);
    timescale = ver === 1 ? v.getUint32(mdhd.start + 20) : v.getUint32(mdhd.start + 12);
    duration = ver === 1 ? Number(v.getBigUint64(mdhd.start + 24)) : v.getUint32(mdhd.start + 16);
  }
  const stbl = mp4Path(v, mdia, 'minf', 'stbl');
  const stsd = stbl && mp4Child(v, stbl, 'stsd');
  const codec = stsd && v.getUint32(stsd.start + 4) > 0 ? fourcc(v, stsd.start + 12) : '';
  // the frame rate: the timescale over the commonest sample duration; constant when there is one
  let fps = null, constant = null;
  const stts = stbl && mp4Child(v, stbl, 'stts');
  if (stts && handler === 'vide' && timescale) {
    const n = v.getUint32(stts.start + 4);
    let best = 0, bestCount = 0, total = 0;
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const count = v.getUint32(stts.start + 8 + i * 8), delta = v.getUint32(stts.start + 12 + i * 8);
      total += count;
      if (count > bestCount) { best = delta; bestCount = count; }
      seen.add(delta);
    }
    if (best) fps = Math.round((timescale / best) * 1000) / 1000;
    // one duration for every frame, or all but the last (encoders often stretch the final frame)
    constant = seen.size === 1 || (seen.size === 2 && bestCount >= total - 1);
  }
  let width = 0, height = 0;
  const tkhd = mp4Child(v, trak, 'tkhd');
  if (tkhd) {
    const ver = v.getUint8(tkhd.start);
    const o = tkhd.start + (ver === 1 ? 88 : 76);
    width = Math.round(v.getUint32(o) / 65536); height = Math.round(v.getUint32(o + 4) / 65536);
  }
  return { handler, codec, timescale, duration_s: timescale ? duration / timescale : 0, fps, constant, width, height };
}

async function readMp4(file) {
  const m = await findMoov(file);
  if (!m) return null;
  const tracks = mp4Boxes(m.v, m.box.start, m.box.end).filter(b => b.type === 'trak').map(t => readTrack(m.v, t)).filter(Boolean);
  const vid = tracks.find(t => t.handler === 'vide');
  const snd = tracks.find(t => t.handler === 'soun');
  return {
    codec: vid?.codec || null, fps: vid?.fps || null, fps_constant: vid ? vid.constant : null,
    width: vid?.width || null, height: vid?.height || null, duration_s: vid?.duration_s || null,
    audio: !!snd, audio_codec: snd?.codec || null,
  };
}

/* ---------- loudness, to ITU-R BS.1770-4 ----------
   Decoded at 48 kHz, so the K-weighting filters take their published 48 kHz coefficients; 400 ms
   blocks stepping 100 ms; gated at −70 LUFS absolute and −10 LU relative. This is the number Slike
   then evens out to −24 — we measure it so the uploader sees what was sent, not to refuse it. */

function kWeight(x) {
  const out = new Float32Array(x.length);
  const stage = (inp, o, b, a) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < inp.length; i++) {
      const y = b[0] * inp[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
      x2 = x1; x1 = inp[i]; y2 = y1; y1 = y; o[i] = y;
    }
  };
  const mid = new Float32Array(x.length);
  stage(x, mid, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]);
  stage(mid, out, [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
  return out;
}

async function loudnessOf(file) {
  if (file.size > 250 * 1048576) return null;            // too big to decode in a tab; Slike measures it
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) return null;
  const buf = await new Ctx(2, 48000, 48000).decodeAudioData(await file.arrayBuffer());
  const rate = buf.sampleRate, block = Math.round(rate * 0.4), step = Math.round(rate * 0.1);
  const chans = Array.from({ length: Math.min(buf.numberOfChannels, 2) }, (_, i) => kWeight(buf.getChannelData(i)));
  const z = [];
  for (let s = 0; s + block <= buf.length; s += step) {
    let sum = 0;
    for (const ch of chans) { let e = 0; for (let i = s; i < s + block; i++) e += ch[i] * ch[i]; sum += e / block; }
    z.push(sum);
  }
  const lk = ms => -0.691 + 10 * Math.log10(ms);
  const abs = z.filter(v => v > 0 && lk(v) > -70);
  if (!abs.length) return -99;                            // silence: nothing above the absolute gate
  const rel = lk(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter(v => lk(v) > rel);
  return Math.round(lk(gated.reduce((a, b) => a + b, 0) / gated.length) * 10) / 10;
}

/* ---------- the rest ---------- */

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

/* One frame of a clip, captured to a canvas, kept as the list thumbnail and as the still a player
   falls back to if it cannot decode the video. Scaled down, because it rides in the creative record. */
async function posterFrame(url) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 8000); });
  try { v.currentTime = Math.min(1.5, (v.duration || 1) / 2); } catch { /* some clips refuse a seek */ }
  await new Promise(ok => { v.onseeked = ok; setTimeout(ok, 1500); });
  const scale = Math.min(1, 960 / (v.videoWidth || 960));
  const cv = document.createElement('canvas');
  cv.width = Math.round((v.videoWidth || 1920) * scale);
  cv.height = Math.round((v.videoHeight || 1080) * scale);
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.72);
}

async function sha256Of(file) {
  if (!crypto?.subtle || file.size > 250 * 1048576) return null;
  const d = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const kindOfType = t => /^video\//i.test(t) ? 'video' : /gif/i.test(t) ? 'gif' : 'image';
/* Browsers leave .mov files untyped often enough to matter; the extension is only a fallback. */
const typeOf = file => file.type || ({ mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' })[(file.name.split('.').pop() || '').toLowerCase()] || '';

async function probeFile(file) {
  const type = typeOf(file);
  const meta = { name: file.name, type, bytes: file.size, kind: kindOfType(type) };
  const url = URL.createObjectURL(file);
  if (meta.kind === 'video') {
    const box = await readMp4(file).catch(() => null);
    if (box) Object.assign(meta, Object.fromEntries(Object.entries(box).filter(([, v]) => v != null)));
    // the element is the second opinion on size and length, and the only one for a file with no moov
    await new Promise(ok => {
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true; v.src = url;
      v.onloadedmetadata = () => {
        meta.width ||= v.videoWidth; meta.height ||= v.videoHeight;
        if (!meta.duration_s && Number.isFinite(v.duration)) meta.duration_s = v.duration;
        ok();
      };
      v.onerror = ok; setTimeout(ok, 8000);
    });
    meta.poster = await posterFrame(url).catch(() => null);
    if (meta.audio) meta.loudness_lufs = await loudnessOf(file).catch(() => null);
  } else {
    await new Promise(ok => {
      const i = new Image(); i.src = url;
      i.onload = () => { meta.width = i.naturalWidth; meta.height = i.naturalHeight; ok(); };
      i.onerror = ok; setTimeout(ok, 8000);
    });
    const comp = await jpegComponents(file);
    if (comp) meta.components = comp;
  }
  meta.sha256 = await sha256Of(file).catch(() => null);
  if (meta.duration_s) meta.duration_s = Math.round(meta.duration_s * 1000) / 1000;
  return { meta, url };
}
