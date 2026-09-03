/* The two kinds of file v2 accepts, and the rules each is checked against.
   Everything here lives INSIDE the player. Page inventory belongs to the display stack —
   two systems booking the same slot would make our availability check a liar.
   Specs come from the IAB Ad Format Guidelines for Digital Video and CTV v2.0
   and the CTV Ad Portfolio. Where a number is ours rather than theirs, it says so. */

/* Both formats run OVER content that keeps playing — neither stops the picture. So there is no
   "where in the video" to choose: the format decides the placement, and what a campaign actually
   configures is the SCHEDULE below — how long it holds, how often it comes back. */
export const PLACEMENTS = [
  { id: 'around', name: 'Around the picture', what: 'The picture shrinks; the ad fills the L', accepts: ['lband'] },
  { id: 'over', name: 'Over the picture', what: 'A strip across the bottom while it plays', accepts: ['band'] },
  { id: 'crawl', name: 'Along the bottom', what: 'A line of moving text under the picture', accepts: ['ticker'] },
];
export const placementById = id => PLACEMENTS.find(p => p.id === id);
export const placementsFor = creativeType => PLACEMENTS.filter(p => p.accepts.includes(creativeType));

export const FORMATS = [
  {
    id: 'lband',
    name: 'L-band',
    what: 'A full frame; we cut the window the programme plays in',
    asset: 'image',
    accepts: ['image/png', 'image/jpeg'],
    max_bytes: 350 * 1024,
    /* The window is ours to cut, so the media inside it can be a still, a looping GIF or a muted
       clip — the frame and the mask are identical either way. A clip loops to fill the booked hold,
       so we cap its length rather than fix it to a slot; the ceilings rise with the weight motion
       carries. */
    media: {
      image: { accepts: ['image/png', 'image/jpeg'], max_bytes: 350 * 1024 },
      gif: { accepts: ['image/gif'], max_bytes: 2 * 1024 * 1024 },
      video: { accepts: ['video/mp4'], max_bytes: 6 * 1024 * 1024, max_seconds: 15 },
    },
    exact_ratio: 16 / 9,
    min_width: 1280,
    ideal: '1920 × 1080',
    min_seconds: 10,
    platforms: ['desktop', 'mweb', 'android', 'ios', 'ctv'],
    streams: ['fast', 'special', 'loop'],
    /* The see-through corner is OUR geometry, not the agency's — it comes from the squeeze ratio,
       which is a platform decision they cannot know and which we may change. So we take a whole
       16:9 frame and mask the window ourselves; artwork under it is simply never seen. An asset
       that already carries an alpha window still works, because the mask lands in the same place. */
    preview: { kind: 'squeeze', content: { w: 75, h: 75 } },
    requirements: [
      'A full 16:9 frame — 1920 × 1080',
      'PNG, JPG, GIF or MP4 (H.264, muted, ≤ 15s — it loops to fill the hold)',
      'Keep artwork out of the top-left three quarters',
      'Stills under 350 KB · GIF under 2 MB · clips under 6 MB',
    ],
  },
  {
    id: 'band',
    name: 'Banner',
    what: 'A strip across the bottom, over the playing picture',
    asset: 'image',
    accepts: ['image/png', 'image/jpeg'],
    max_bytes: 350 * 1024,
    // a banner takes motion too — same strip sizes, a still / GIF / muted clip fills it
    media: {
      image: { accepts: ['image/png', 'image/jpeg'], max_bytes: 350 * 1024 },
      gif: { accepts: ['image/gif'], max_bytes: 2 * 1024 * 1024 },
      video: { accepts: ['video/mp4'], max_bytes: 6 * 1024 * 1024, max_seconds: 15 },
    },
    sizes: [[1920, 320], [1280, 214], [728, 90]],
    ideal: '1920 × 320',
    min_seconds: 10,
    platforms: ['desktop', 'mweb', 'android', 'ios', 'ctv'],
    streams: ['fast', 'special', 'loop'],
    preview: { kind: 'lower_third', band_h: 30 },
    requirements: [
      'PNG, JPG, GIF or MP4 (H.264, muted, ≤ 15s)',
      '1920 × 320, 1280 × 214 or 728 × 90',
      'Stills under 350 KB · GIF under 2 MB · clips under 6 MB',
      'Holds the screen for 10 seconds; a clip loops to fill it',
    ],
  },
  {
    id: 'ticker',
    name: 'Ticker',
    what: 'A line of the client\'s own words, sliding along the bottom',
    /* Every other format is a file. This one is a sentence, because the point of a ticker is that
       the words move — a picture of moving words is just a banner. So there is nothing to upload,
       nothing to condition, and nothing that can arrive at the wrong size. */
    asset: 'text',
    max_chars: 90,
    min_chars: 8,
    ideal: 'one line, under 90 characters',
    /* Artwork is the other way in, and in practice the commoner one: a brand font, a logo lockup,
       small-print legals, or Devanagari and Tamil — none of which survive being typed into a box and
       rendered in whatever font the device happens to have. So a ticker is EITHER a line we set or a
       strip they drew, and the checks differ completely between the two. */
    artwork: {
      accepts: ['image/png', 'image/jpeg'],
      height: 120,                 // the band is 120 of 1080 — an exact match, never scaled
      min_width: 1920,             // narrower than the frame leaves a gap at the loop seam
      max_width: 7680,             // four frames; beyond that no one reaches the end of the message
      max_bytes: 350 * 1024,
      speed_px_s: 200,             // a comfortable broadcast crawl on a 1920 frame
      clear_ends: 40,              // so the message does not butt against itself as it loops
    },
    platforms: ['desktop', 'mweb', 'android', 'ios', 'ctv'],
    streams: ['fast', 'special', 'loop'],
    preview: { kind: 'ticker', band_h: 11.11 },
    requirements: [
      'Type one line, or upload a strip 120 px tall',
      'PNG or JPG, RGB — no GIF, no CMYK',
      '1920 to 7680 px wide, under 350 KB',
    ],
  },
];

/* WHERE EACH FORMAT SITS ON THE SCREEN.

   Position belongs to the platform, not to a deal — it has to coexist with subtitles, scoreboards and
   our own graphics, and two clients choosing "top" would collide. But belonging to the platform is
   not the same as being buried in source: this is the one place it is set, and everything downstream
   reads it — the previews, the artwork templates we hand to agencies, the size checks, and the
   arithmetic on how long a strip takes to pass. Move a number here and all of those move with it. */
export const LAYOUT = {
  lband: { corner: 'tl', content_w: 75, content_h: 75 },
  band: { edge: 'bottom' },
  ticker: { edge: 'bottom', band_h: 120, speed_px_s: 200 },
};

export const LAYOUT_SPEC = [
  { format: 'lband', name: 'L-band', fields: [
    { id: 'corner', name: 'The programme sits', kind: 'choice',
      options: [['tl', 'Top left'], ['tr', 'Top right']] },
    { id: 'content_w', name: 'Width it keeps', unit: '%', options: [65, 70, 75, 80] },
    { id: 'content_h', name: 'Height it keeps', unit: '%', options: [65, 70, 75, 80] },
  ] },
  { format: 'band', name: 'Banner', fields: [
    { id: 'edge', name: 'Sits along the', kind: 'choice',
      options: [['bottom', 'Bottom'], ['top', 'Top']] },
  ] },
  { format: 'ticker', name: 'Ticker', fields: [
    { id: 'edge', name: 'Sits along the', kind: 'choice',
      options: [['bottom', 'Bottom'], ['top', 'Top']] },
    { id: 'band_h', name: 'Band height', unit: 'px of 1080', options: [96, 120, 144],
      breaks: 'strips already uploaded at another height' },
    { id: 'speed_px_s', name: 'Scroll speed', unit: 'px a second', options: [150, 200, 250],
      note: 'changes how long a strip takes to pass' },
  ] },
];

export function setLayout(next = {}) {
  const bad = [];
  for (const g of LAYOUT_SPEC) {
    for (const f of g.fields) {
      const v = next[g.format]?.[f.id];
      if (v === undefined) continue;
      const allowed = f.kind === 'choice' ? f.options.map(o => o[0]) : f.options;
      if (!allowed.includes(f.kind === 'choice' ? v : Number(v))) {
        bad.push(`${g.format}.${f.id} (found ${v}, allowed ${allowed.join(', ')})`);
      } else {
        LAYOUT[g.format][f.id] = f.kind === 'choice' ? v : Number(v);
      }
    }
  }
  return bad;
}

/* The formats as the console should see them: the fixed spec, with the geometry folded in. */
export function formatsPayload() {
  return FORMATS.map(f => {
    const L = LAYOUT[f.id] || {};
    const out = { ...f };
    if (f.id === 'lband') {
      out.preview = { ...f.preview, corner: L.corner, content: { w: L.content_w, h: L.content_h } };
    } else if (f.id === 'ticker') {
      out.preview = { ...f.preview, edge: L.edge, band_h: +(L.band_h / 1080 * 100).toFixed(2) };
      out.artwork = { ...f.artwork, height: L.band_h, speed_px_s: L.speed_px_s };
      out.requirements = [`Type one line, or upload a strip ${L.band_h} px tall`,
        'PNG or JPG, RGB — no GIF, no CMYK',
        `${f.artwork.min_width} to ${f.artwork.max_width} px wide, under 350 KB`];
    } else {
      out.preview = { ...f.preview, edge: L.edge };
    }
    return out;
  });
}

/* HOW OFTEN AN OVERLAY SHOWS.

   An overlay is not a break — it has no natural start, so somebody has to say when it appears, for
   how long, and how often it comes back. Every player plugin and ad server that carries overlays
   exposes the same four dials under different names (IMA calls the hold minSuggestedDuration; the
   player plugins call the gap an interval), so these are those four, named in the words a seller
   would use.

   Discrete choices, not free numbers: a 7-second hold and an 11-minute gap are not decisions anyone
   is making on purpose, and each one is a value we would then have to defend to a client. */
/* EVERY DIAL A CAMPAIGN CAN TURN.

   The platform sets a house default in Settings; a campaign starts from it and may override any of
   it, because different direct clients ask for different things and a default that cannot be argued
   with is a deal you cannot close. Grouped so the step can show the three or four that are asked for
   every time and keep the rest one click away — nothing is removed to make room.

   `group`     which block it belongs to: when · where · how
   `advanced`  true = behind "More", still fully editable
   `only`      formats that offer it (absent = all three) */
export const EXPOSURE_DIALS = [
  // ---- when it shows ----
  { id: 'hold_s', group: 'when', name: 'Stays on screen for', unit: 's',
    what: 'It disappears on its own.',
    what_for: { ticker: 'How long the strip stays up; the line repeats.' } },
  { id: 'gap_s', group: 'when', name: 'Comes back every', unit: 's',
    what: 'The first showing is one gap in, not on arrival.' },

  // ---- where it sits ----
  { id: 'corner', group: 'where', name: 'The programme sits', kind: 'choice', only: ['lband'],
    labels: { tl: 'Top left', tr: 'Top right' } },
  { id: 'content_w', group: 'where', name: 'Width it keeps', unit: '%', only: ['lband'] },
  { id: 'content_h', group: 'where', name: 'Height it keeps', unit: '%', only: ['lband'] },
  { id: 'edge', group: 'where', name: 'Sits along the', kind: 'choice', only: ['band', 'ticker'],
    labels: { bottom: 'Bottom', top: 'Top' } },

  // ---- how it behaves ----
  { id: 'motion', group: 'how', name: 'How it moves', kind: 'choice', only: ['ticker'],
    labels: { crawl: 'Slides across', flip: 'Holds and flips' },
    what: 'A line that holds still is easier to read.' },
];

export const DIAL_GROUPS = [
  { id: 'when', name: 'When it shows' },
  { id: 'where', name: 'Where it sits' },
  { id: 'how', name: 'How it behaves' },
];

const TIMING = {
};

export const EXPOSURE = {
  lband: {
    ...TIMING,
    hold_s: { def: 15, min: 5, max: 120, options: [10, 15, 20, 30, 45] },
    gap_s: { def: 480, min: 60, max: 3600, options: [180, 300, 480, 720, 1200, 1800] },
    corner: { def: 'tl', options: ['tl', 'tr'], from_layout: true },
    content_w: { def: 75, min: 50, max: 90, options: [65, 70, 75, 80], from_layout: true },
    content_h: { def: 75, min: 50, max: 90, options: [65, 70, 75, 80], from_layout: true },
  },
  band: {
    ...TIMING,
    hold_s: { def: 10, min: 5, max: 120, options: [5, 10, 15, 20, 30] },
    gap_s: { def: 300, min: 60, max: 3600, options: [120, 180, 300, 480, 720, 1200] },
    edge: { def: 'bottom', options: ['bottom', 'top'], from_layout: true },
  },
  ticker: {
    ...TIMING,
    hold_s: { def: 60, min: 10, max: 300, options: [30, 45, 60, 90, 120] },
    gap_s: { def: 600, min: 60, max: 3600, options: [300, 480, 600, 900, 1200, 1800] },
    edge: { def: 'bottom', options: ['bottom', 'top'], from_layout: true },
    motion: { def: 'crawl', options: ['crawl', 'flip'] },
    direction: { def: 'rtl', options: ['rtl', 'ltr'] },
  },
};

export const dialsFor = format => EXPOSURE_DIALS.filter(d =>
  (!d.only || d.only.includes(format)) && EXPOSURE[format]?.[d.id]);

/* A campaign starts from the house default. Anything the platform sets in Settings wins over the
   spec's own default, so changing the house geometry changes what new campaigns inherit — and only
   what they inherit. Campaigns already booked keep the numbers they were sold on. */
export const defaultExposure = format => {
  const spec = EXPOSURE[format];
  if (!spec) return null;
  const out = {};
  for (const d of dialsFor(format)) {
    const sp = spec[d.id];
    out[d.id] = sp.from_layout && LAYOUT[format]?.[d.id] !== undefined ? LAYOUT[format][d.id] : sp.def;
  }
  return out;
};

/* Same house style as the file checks: name the value we got next to the ones we take. */
export function checkExposure(format, e = {}) {
  const spec = EXPOSURE[format];
  if (!spec) return [];
  const bad = [];
  for (const d of dialsFor(format)) {
    const sp = spec[d.id];
    if (d.kind === 'choice') {
      if (!sp.options.includes(e[d.id])) bad.push(`${d.id} (found ${e[d.id]}, allowed ${sp.options.join(', ')})`);
      continue;
    }
    const v = Number(e[d.id]);
    if (!Number.isInteger(v) || v < sp.min || v > sp.max) {
      bad.push(`${d.id} (found ${e[d.id]}, allowed ${sp.min} to ${sp.max} seconds)`);
    }
  }
  return bad;
}

/* Rules a campaign does not get to set, because they belong to the screen rather than to a deal,
   and so are enforced rather than shown: one overlay on screen at a time (another campaign's waits
   for its next turn), never on top of an ad break, and one creative per showing — never two. */

/* Everything a creative record carries beyond the file itself. Taken from what Ad Manager asks for
   when you traffic one — minus the parts that are theirs (SSL auto-detect, internal redirects) and
   minus anything we cannot honour. */
/* The VAST progress events an agency's vendor asks to be pinged on. Images only ever fire the first. */
export const TRACK_EVENTS = [
  { id: 'impression', name: 'Impression', what: 'The ad was served', all: true },
  { id: 'start', name: 'Start', what: 'Playback began' },
  { id: 'firstQuartile', name: 'First quartile', what: '25% watched' },
  { id: 'midpoint', name: 'Midpoint', what: '50% watched' },
  { id: 'thirdQuartile', name: 'Third quartile', what: '75% watched' },
  { id: 'complete', name: 'Complete', what: 'Held its full time on screen — the billable moment' },
];
export const trackEventsFor = format => {
  const f = byId(format);
  return f?.asset === 'video' ? TRACK_EVENTS : TRACK_EVENTS.filter(e => e.all);
};

export const byId = id => FORMATS.find(f => f.id === id);

/* What KIND of file this is, read from its type — a still, an animated GIF, or a muted clip.
   The format decides the frame; the kind decides how it is checked and how it is played back. */
const KIND_BY_TYPE = {
  'image/png': 'image', 'image/jpeg': 'image', 'image/gif': 'gif', 'video/mp4': 'video',
};
export const kindOf = type => KIND_BY_TYPE[(type || '').toLowerCase()] || null;

const kb = b => Math.round(b / 1024) + ' KB';
const mb = b => (b / 1048576).toFixed(1) + ' MB';

/* Every check returns a pass or a refusal that names the number we found next to the one we need.
   "Invalid duration" starts an email thread; "15.36, we need 15.00" gets a fixed file back. */
export function check(format, file) {
  const f = byId(format);
  if (!f) return [{ ok: false, label: 'Format', detail: 'Unknown format' }];
  const out = [];

  if (f.asset === 'text' && file && file.text == null && (file.name || file.width)) {
    return checkArtwork(f, file);
  }

  if (f.asset === 'text') {
    const text = String(file?.text || '').trim();
    const n = [...text].length;
    out.push(n >= f.min_chars && n <= f.max_chars
      ? { ok: true, label: 'Length', detail: `${n} characters` }
      : { ok: false, label: 'Length', detail: n
          ? `${n} characters — a ticker line is ${f.min_chars} to ${f.max_chars}`
          : 'nothing written yet' });
    out.push(!/[\r\n\t]/.test(text)
      ? { ok: true, label: 'One line', detail: 'no breaks' }
      : { ok: false, label: 'One line', detail: 'a ticker cannot carry a line break — write it as one sentence' });
    out.push(!/[<>]/.test(text)
      ? { ok: true, label: 'Plain text', detail: 'no markup' }
      : { ok: false, label: 'Plain text', detail: 'remove the < and > characters' });
    return out;
  }

  const type = (file.type || '').toLowerCase();
  const kind = kindOf(type);
  const media = f.media || { image: { accepts: f.accepts, max_bytes: f.max_bytes } };
  const spec = kind && media[kind];
  const everyType = [...new Set(Object.values(media).flatMap(m => m.accepts))];

  out.push(spec
    ? { ok: true, label: 'File type', detail: type }
    : { ok: false, label: 'File type', detail: `${type || 'unknown'} — we take ${everyType.map(t => t.split('/')[1].toUpperCase()).join(', ')}` });
  if (!spec) return out;   // a rejected type has no meaningful size or dimensions to report

  const lim = spec.max_bytes;
  const size = Number(file.bytes) || 0;
  out.push(size && size <= lim
    ? { ok: true, label: 'File size', detail: lim > 1048576 ? mb(size) : kb(size) }
    : { ok: false, label: 'File size', detail: `${lim > 1048576 ? mb(size) : kb(size)} — the limit is ${lim > 1048576 ? mb(lim) : kb(lim)}` });

  // a moving overlay loops to fill the booked hold, so we cap the clip rather than fix it to a slot
  if (kind === 'video') {
    const d = Number(file.duration_s) || 0;
    out.push(d > 0 && d <= spec.max_seconds
      ? { ok: true, label: 'Length', detail: `${d.toFixed(1)}s — loops to fill the hold` }
      : { ok: false, label: 'Length', detail: d
          ? `${d.toFixed(1)}s — an overlay clip runs up to ${spec.max_seconds}s`
          : 'could not read the length' });
  }

  // geometry is the format's, identical for a still, a GIF or a clip — we cut the same window
  const w = Number(file.width) || 0, h = Number(file.height) || 0;
  if (f.sizes) {
    const hit = f.sizes.find(([sw, sh]) => sw === w && sh === h);
    out.push(hit
      ? { ok: true, label: 'Size', detail: `${w} × ${h}` }
      : { ok: false, label: 'Size', detail: `${w} × ${h} — we accept ${f.sizes.map(s => s.join(' × ')).join(', ')}` });
  } else {
    const ratio = h ? w / h : 0;
    const wide = !f.min_width || w >= f.min_width;
    out.push(Math.abs(ratio - f.exact_ratio) < 0.02 && wide
      ? { ok: true, label: 'Size', detail: `${w} × ${h}` }
      : { ok: false, label: 'Size', detail: !wide && Math.abs(ratio - f.exact_ratio) < 0.02
          ? `${w} × ${h} — 16:9 is right, but we need ${f.min_width} wide or more`
          : `${w} × ${h} — an L-band is a whole 16:9 frame, ${f.ideal}. The see-through corner is cut by us.` });
  }

  // agencies work from print files more often than anyone expects — JPEG stills only
  if (kind === 'image') out.push(file.components === 4
    ? { ok: false, label: 'Colour', detail: 'CMYK — send it as RGB. A print file plays back with the wrong colours.' }
    : { ok: true, label: 'Colour', detail: 'RGB' });

  return out;
}

/* One pass of a strip, in seconds — width over speed. Arithmetic, so it can be quoted at a client. */
export const passSeconds = (f, file) =>
  f?.artwork && file?.width ? Math.round((file.width / LAYOUT.ticker.speed_px_s) * 10) / 10 : null;

/* A strip is refused for the reasons broadcast refuses one: it is the wrong height for the band, it
   is too short to loop or too long to read, it is the wrong colour space, or it is a moving image
   when the movement is ours to control. */
function checkArtwork(f, file) {
  const a = f.artwork;
  const out = [];
  const type = (file.type || '').toLowerCase();
  out.push(a.accepts.includes(type)
    ? { ok: true, label: 'File type', detail: type }
    : { ok: false, label: 'File type', detail: `${type || 'unknown'} — a strip must be PNG or JPG. `
        + 'GIF is refused because the movement of a ticker is set on the campaign, not baked into the file.' });

  const size = Number(file.bytes) || 0;
  out.push(size && size <= a.max_bytes
    ? { ok: true, label: 'File size', detail: kb(size) }
    : { ok: false, label: 'File size', detail: `${kb(size)} — the limit is ${kb(a.max_bytes)}` });

  const w = Number(file.width) || 0, h = Number(file.height) || 0;
  const bandH = LAYOUT.ticker.band_h;
  out.push(h === bandH
    ? { ok: true, label: 'Height', detail: `${h} px` }
    : { ok: false, label: 'Height', detail: `${h} px — the band is exactly ${bandH} px tall. `
        + 'We never scale a strip, because scaled type stops being legible.' });

  out.push(w >= a.min_width && w <= a.max_width
    ? { ok: true, label: 'Width', detail: `${w} px — one pass takes ${passSeconds(f, file)}s` }
    : { ok: false, label: 'Width', detail: w < a.min_width
        ? `${w} px — a strip must be at least ${a.min_width} px, one full frame, or it leaves a gap as it loops`
        : `${w} px — over ${a.max_width} px nobody reaches the end of the message` });

  // agencies work from print files more often than anyone expects
  out.push(file.components === 4
    ? { ok: false, label: 'Colour', detail: 'CMYK — send it as RGB. A print file plays back with the wrong colours.' }
    : { ok: true, label: 'Colour', detail: 'RGB' });

  return out;
}

/* Where a creative of this format may run. Anything the format cannot physically do is
   returned as unavailable WITH a reason, never silently dropped. */
export function reachOf(formatId) {
  const f = byId(formatId);
  if (!f) return null;
  return { platforms: f.platforms, streams: f.streams };
}
