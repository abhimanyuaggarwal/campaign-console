/* The two kinds of file v2 accepts, and the rules each is checked against.
   Everything here lives INSIDE the player. Page inventory belongs to the display stack —
   two systems booking the same slot would make our availability check a liar.
   Specs come from the IAB Ad Format Guidelines for Digital Video and CTV v2.0
   and the CTV Ad Portfolio. Where a number is ours rather than theirs, it says so. */

/* Both formats run OVER content that keeps playing — neither stops the picture. So there is no
   "where in the video" to choose: the format decides the placement, and what a campaign actually
   configures is the SCHEDULE below — how long it holds, how often it comes back. */
export const PLACEMENTS = [
  { id: 'around', name: 'Squeeze-back', what: 'The picture shrinks; the ad fills the L', accepts: ['lband'] },
  { id: 'over', name: 'Overlay', what: 'A strip across the bottom while it plays', accepts: ['band'] },
  { id: 'crawl', name: 'Crawl', what: 'A line of moving text under the picture', accepts: ['ticker'] },
  /* 30 Nov 2026, user call: video spots are bookable on pre-roll now. 9 Dec 2026 (user call): a campaign
     may also take the stream's OWN break markers — mid-roll where the stream carries one (SCTE-35),
     post-roll when a Special Live event ends (FAST and loop lives never end). The console never invents
     a break: the player asks when the stream says so (BREAKS below). */
  { id: 'preroll', name: 'Pre-roll', what: 'Plays once, with sound, as a viewer arrives', accepts: ['spot'] },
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
    platforms: ['desktop', 'mweb', 'amp', 'android', 'ios', 'ctv'],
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
    platforms: ['desktop', 'mweb', 'amp', 'android', 'ios', 'ctv'],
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
    what: 'A strip of the client\'s own words, sliding along the bottom',
    /* Every other format is a file. This one is a sentence, because the point of a ticker is that
       the words move — a picture of moving words is just a banner. So there is nothing to upload,
       nothing to condition, and nothing that can arrive at the wrong size. */
    asset: 'text',
    max_chars: 90,
    min_chars: 8,
    ideal: '1920 × 120 strip',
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
    platforms: ['desktop', 'mweb', 'amp', 'android', 'ios', 'ctv'],
    streams: ['fast', 'special', 'loop'],
    preview: { kind: 'ticker', band_h: 11.11 },
    requirements: [
      'A strip 120 px tall — or type the line and the console draws it',
      'PNG or JPG, RGB — no GIF, no CMYK',
      '1920 to 7680 px wide, under 350 KB',
    ],
  },
  {
    /* THE VIDEO SPOT (30 Nov 2026, user call). Not an overlay: it takes the whole picture, with
       sound, before the live stream starts — the player's pre-roll break, whose Special line points
       at this console. Any length from 5 to 30 s (no fixed cuts — user call). We host the master the
       agency sends; Slike's video pipeline makes the smaller copies and evens the loudness (user
       call), so these checks ask only whether the master is one Slike can work from. The numbers are
       the common ones across Ad Manager, Campaign Manager, Amazon and FreeWheel (see
       docs/CREATIVE-INTAKE.md): H.264, 16:9 at 1280 wide or more, a constant broadcast frame rate,
       a sound track. Loudness is measured and shown, never refused — Slike brings it to −24. */
    id: 'spot',
    name: 'Video spot',
    what: 'A film with sound that plays before the live stream starts',
    asset: 'video',
    slot: 'preroll',
    accepts: ['video/mp4', 'video/quicktime'],
    max_bytes: 500 * 1024 * 1024,
    media: {
      video: { accepts: ['video/mp4', 'video/quicktime'], max_bytes: 500 * 1024 * 1024, min_seconds: 5, max_seconds: 30 },
    },
    codecs: { avc1: 'H.264', avc3: 'H.264' },
    frame_rates: [23.976, 24, 25, 29.97, 30],
    exact_ratio: 16 / 9,
    min_width: 1280,
    ideal: '1920 × 1080',
    needs_sound: true,
    loudness_target: -24,
    platforms: ['desktop', 'mweb', 'amp', 'android', 'ios', 'ctv'],
    streams: ['fast', 'special', 'loop'],
    preview: { kind: 'video' },
    requirements: [
      'MP4 or MOV with sound — H.264 (HEVC or ProRes is re-encoded by Slike)',
      '16:9 — 1920 × 1080 (1280 × 720 at least)',
      'Any length from 5 to 30 seconds',
      '23.976, 24, 25, 29.97 or 30 frames a second',
      'Under 500 MB — Slike makes the smaller copies and evens the sound',
    ],
  },
];

/* Which of the player's ad moments a format lives in. Overlays ride the out-stream slot; a spot is
   the pre-roll break. Each slot is wired separately in the Player Console, so "placed" is per slot. */
export const SLOTS = [
  { id: 'outstream', name: 'Overlay' },
  { id: 'preroll', name: 'Pre-roll' },
  { id: 'midroll', name: 'Mid-roll' },
  { id: 'postroll', name: 'Post-roll' },
];
export const slotOf = formatId => byId(formatId)?.slot || 'outstream';
/* THE BREAKS A SPOT MAY TAKE (9 Dec 2026, user call: "only on the stream's own markers"). Pre-roll is
   always on — it is what a spot is. Mid-roll and post-roll are the campaign's choice (its schedule
   dials `midroll` · `postroll`), each wired as its own line in the Player Console, and each answered
   only when the stream itself carries the marker: the console never times a break. */
export const BREAKS = [
  { id: 'preroll', name: 'Pre-roll', when: 'As the viewer arrives', always: true },
  { id: 'midroll', name: 'Mid-roll', when: 'On the stream’s markers', dial: 'midroll' },
  { id: 'postroll', name: 'Post-roll', when: 'When the event ends', dial: 'postroll', streams: ['special'] },
];
/* Every slot a campaign is answered in: an overlay's one slot, or a spot's pre-roll plus the breaks it took. */
export const slotsOf = c => {
  const base = slotOf(c.format);
  if (base !== 'preroll') return [base];
  return BREAKS.filter(b => b.always || c.exposure?.[b.dial]).map(b => b.id);
};

/* WHAT A CREATIVE CARRIES BEYOND ITS FILE (30 Nov 2026, user call): the language it speaks, free
   labels, a note for whoever traffics it, and the date an offer in it ends. None of these change what
   a viewer sees, so editing them never makes a new version. */
export const LANGUAGES = [
  { id: 'hi', name: 'Hindi' }, { id: 'en', name: 'English' }, { id: 'mr', name: 'Marathi' },
  { id: 'bn', name: 'Bengali' }, { id: 'ta', name: 'Tamil' }, { id: 'te', name: 'Telugu' },
  { id: 'kn', name: 'Kannada' }, { id: 'ml', name: 'Malayalam' }, { id: 'gu', name: 'Gujarati' },
  { id: 'pa', name: 'Punjabi' }, { id: 'or', name: 'Odia' },
];

/* WHAT THE PLAYER CAN DRAW — its display slots, by the keys the Player Console carries on the wire
   (`l_50` · `player_bottom` · `player_top`). User call, 1 Nov 2026: a layout is the player's, never
   sold — a seller choosing corners would have one channel behave differently every eight minutes —
   so the console shows the one a format is drawn in, with a preview, and this list grows as the
   player builds more. The numbers below are the console's drawing of each slot; the player owns the
   real sizes ("the display slot owns its size set on the player side"). */
export const LAYOUTS = [
  { id: 'l_50', name: 'L-band 50', draws: ['lband'],
    what: 'The programme keeps the top-left; the ad fills the L',
    geometry: { corner: 'tl', content_w: 75, content_h: 75 } },
  { id: 'player_bottom', name: 'Player bottom', draws: ['band', 'ticker'],
    what: 'A strip along the bottom of the picture',
    geometry: { edge: 'bottom', band_h: 120, speed_px_s: 200 } },
  { id: 'player_top', name: 'Player top', draws: ['band', 'ticker'],
    what: 'A strip along the top of the picture',
    geometry: { edge: 'top', band_h: 120, speed_px_s: 200 } },
];
export const layoutById = id => LAYOUTS.find(l => l.id === id);
/* The one a format is drawn in today — the first slot that draws it. When the player can draw more
   than one for a format, the surface's line in the Player Console will say which, and the console
   will show it per surface — still never as a thing a seller picks. */
export const layoutFor = format => LAYOUTS.find(l => l.draws.includes(format)) || null;
export const layoutsFor = format => LAYOUTS.filter(l => l.draws.includes(format));
/* What a player and a campaign record carry: the layout by name, with the console's drawing of it. */
export const layoutPayload = format => {
  const l = layoutFor(format);
  return l ? { id: l.id, name: l.name, what: l.what, geometry: l.geometry } : null;
};

/* The formats as the console should see them: the fixed spec, the player's layout folded into the
   preview, and every layout the player can draw for it. */
export function formatsPayload() {
  return FORMATS.map(f => {
    const L = layoutFor(f.id)?.geometry || {};
    const out = { ...f, layout: layoutPayload(f.id),
      layouts: layoutsFor(f.id).map(l => ({ id: l.id, name: l.name, what: l.what, geometry: l.geometry, drawn: l.id === layoutFor(f.id)?.id })) };
    if (f.slot === 'preroll') {
      // a spot takes the whole picture — there is no display slot to draw, and nothing to fold in
      out.preview = { ...f.preview };
    } else if (f.id === 'lband') {
      out.preview = { ...f.preview, corner: L.corner, content: { w: L.content_w, h: L.content_h } };
    } else if (f.id === 'ticker') {
      out.preview = { ...f.preview, edge: L.edge, band_h: +(L.band_h / 1080 * 100).toFixed(2) };
      out.artwork = { ...f.artwork, height: L.band_h, speed_px_s: L.speed_px_s };
      out.requirements = [`A strip ${L.band_h} px tall — or type the line and the console draws it`,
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
  { id: 'first_at_s', group: 'when', name: 'First at', unit: 's',
    what: 'Counted from when the viewer arrives — never over an ad break.' },
  { id: 'hold_s', group: 'when', name: 'On screen', unit: 's',
    what: 'It disappears on its own.',
    what_for: { ticker: 'How long the strip stays up; the line repeats.' } },
  { id: 'gap_s', group: 'when', name: 'Repeats every', unit: 's',
    what: 'Counted from the first showing.' },
  { id: 'on_cue', group: 'when', name: 'On cue', kind: 'choice',
    labels: { false: 'Timed only', true: 'Also on cue' },
    what: 'Live ops can show it at a moment, on top of its timed showings.' },
  { id: 'flip_s', group: 'how', name: 'Each for', unit: 's', with_rotation: 'carousel',
    what: 'How long each creative holds inside one carousel showing.' },

  // ---- how it behaves ----
  { id: 'motion', group: 'how', name: 'Motion', kind: 'choice', only: ['ticker'],
    labels: { crawl: 'Crawl', flip: 'Flip' },
    what: 'A line that holds still is easier to read.' },
  // 9 Dec 2026 (UAT O6): the spec always carried it; now it is a dial — only a crawl has one
  { id: 'direction', group: 'how', name: 'Direction', kind: 'choice', only: ['ticker'],
    labels: { rtl: 'Right to left', ltr: 'Left to right' },
    what: 'A crawl travels right to left, the way a line is read; left to right for a script read that way.' },

  /* ---- a spot's breaks and skip (9 Dec 2026, user call) ----
     Mid-roll and post-roll are taken on the stream's own markers, never timed by the console; post-roll
     exists only where a stream ends (Special Live). Skippable is a setting of the campaign, not of the
     file or the player's break (Ad Manager keeps it on the creative; here ad-ops is the only user and
     sets it where the campaign is set): the house default is not skippable, and the VAST carries
     `skipoffset` when it is. */
  { id: 'midroll', group: 'when', name: 'Mid-roll', kind: 'choice', only: ['spot'],
    labels: { false: 'No', true: 'On the stream’s markers' },
    what: 'Where the stream carries a break marker, the player asks and the spot plays.' },
  { id: 'postroll', group: 'when', name: 'Post-roll', kind: 'choice', only: ['spot'],
    labels: { false: 'No', true: 'When the event ends' },
    what: 'Only a Special Live event ends; FAST and loop lives never do.' },
  { id: 'skip_after_s', group: 'how', name: 'Skippable', kind: 'choice', only: ['spot'],
    labels: { 0: 'Not skippable', 5: 'After 5 s' },
    what: 'A viewer may skip it after five seconds; the start still counts.' },
];

export const DIAL_GROUPS = [
  { id: 'when', name: 'When it shows' },
  { id: 'how', name: 'How it behaves' },
];

/* WHEN THE FIRST ONE SHOWS (1 Nov 2026, user call: a dial, not a constant). The old rule was "one gap
   in" — eight minutes for an L-band — on streams whose average view runs two and a half; it now has
   its own row, counted from the viewer's arrival, and the gap counts from it. 30 s is a starting
   point a seller changes, not a promise. */
const TIMING = {
  first_at_s: { def: 30, min: 5, max: 600, options: [10, 30, 60, 120, 300] },
  /* MOMENT TRIGGER (8 Dec 2026, user call): live ops may also show it on cue — a wicket, a timeout, a
     goal — on top of the timed cadence. Off unless asked for; a campaign that takes cues says so. */
  on_cue: { def: false, options: [false, true] },
};
/* How long each creative holds inside one carousel showing (rotation `carousel`). Five seconds is the
   least a frame can be read in; a ticker's strip needs a pass. */
const FLIP = { def: 10, min: 5, max: 60, options: [5, 10, 15] };

export const EXPOSURE = {
  lband: {
    ...TIMING,
    hold_s: { def: 15, min: 5, max: 120, options: [10, 15, 20, 30, 45] },
    gap_s: { def: 480, min: 60, max: 3600, options: [180, 300, 480, 720, 1200, 1800] },
    flip_s: FLIP,
  },
  band: {
    ...TIMING,
    hold_s: { def: 10, min: 5, max: 120, options: [5, 10, 15, 20, 30] },
    gap_s: { def: 300, min: 60, max: 3600, options: [120, 180, 300, 480, 720, 1200] },
    flip_s: FLIP,
  },
  ticker: {
    ...TIMING,
    hold_s: { def: 60, min: 10, max: 300, options: [30, 45, 60, 90, 120] },
    gap_s: { def: 600, min: 60, max: 3600, options: [300, 480, 600, 900, 1200, 1800] },
    flip_s: { def: 20, min: 10, max: 60, options: [15, 20, 30] },
    motion: { def: 'crawl', options: ['crawl', 'flip'] },
    direction: { def: 'rtl', options: ['rtl', 'ltr'] },
  },
  /* A spot has no clock — it plays when the stream gives it a moment — so its schedule is which moments
     it takes and whether it can be skipped. Discrete, like the rest: a skip at 5 s is the one every
     player and every viewer knows; another number would be ours to defend. */
  spot: {
    midroll: { def: false, options: [false, true] },
    postroll: { def: false, options: [false, true] },
    skip_after_s: { def: 0, options: [0, 5] },
  },
};

export const dialsFor = format => EXPOSURE_DIALS.filter(d =>
  (!d.only || d.only.includes(format)) && EXPOSURE[format]?.[d.id]);

/* A campaign starts from the spec's default; campaigns already booked keep the numbers they were
   sold on. Where it sits is not in here — that is the player's layout (LAYOUTS). */
export const defaultExposure = format => {
  const spec = EXPOSURE[format];
  if (!spec) return null;
  const out = {};
  for (const d of dialsFor(format)) {
    const sp = spec[d.id];
    out[d.id] = sp.def;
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

/* A break the stream cannot give (9 Dec 2026): post-roll plays when an event ends, so a campaign bought
   on no Special Live has nowhere to play one. Refused by name, with the way out; the editor greys the
   option where it sits with the same words. */
export function breakRefusal(format, e = {}, targeting = {}) {
  if (slotOf(format) !== 'preroll') return null;
  const streams = targeting.streams || [];
  for (const b of BREAKS) {
    if (b.dial && e[b.dial] && b.streams && !b.streams.some(s => streams.includes(s))) {
      return ['BREAK_NOT_POSSIBLE', `${b.name} plays ${b.when.toLowerCase()} — only Special Live ends, and this campaign is not bought on it`];
    }
  }
  return null;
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
  { id: 'complete', name: 'Complete', what: 'Played to the end — the billable moment' },
  { id: 'click', name: 'Click', what: 'The viewer opened the website' },
];
/* An agency's own pixels ride a video spot only (30 Nov 2026, user call: pixels were not picked for
   overlays). The overlay keeps the impression pixel it always took, so records already on file stay
   valid; nothing on screen offers one. */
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

  if (f.slot === 'preroll') return checkSpot(f, file || {});

  /* A ticker is always a strip on the wire (1 Nov 2026: strips only — the player draws no type). Since
     9 Dec 2026 (user call) a typed line is drawn INTO a strip by the console at upload, in the house
     font, so the record carries the line (`text`, for reading and search) beside the strip it became —
     and is checked as the strip it is. A line with no strip is still refused by name: nothing can air. */
  if (f.asset === 'text' && file && (file.name || file.width)) return checkArtwork(f, file);

  if (f.asset === 'text') {
    return [{ ok: false, label: 'Typed text',
      detail: 'no strip — type the line in Upload › Type a ticker, and the console draws it' }];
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

/* A video spot's master, read by the browser from the file itself (container, codec, frame rate,
   whether there is a sound track, and the sound's loudness measured to ITU-R BS.1770) and checked
   here. Every refusal names the number found beside the number needed; anything the browser could
   not read is refused as unread — never assumed to be fine. */
const CODEC_NAMES = { avc1: 'H.264', avc3: 'H.264', hvc1: 'HEVC', hev1: 'HEVC', apcn: 'ProRes', apch: 'ProRes',
  apcs: 'ProRes', apco: 'ProRes', ap4h: 'ProRes', vp09: 'VP9', av01: 'AV1', mp4v: 'MPEG-4' };
const fpsLabel = v => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : v.toFixed(3).replace(/0+$/, ''));

function checkSpot(f, file) {
  const m = f.media.video;
  const out = [];
  const type = (file.type || '').toLowerCase();
  if (!m.accepts.includes(type)) {
    out.push({ ok: false, label: 'File type', detail: `${type || 'unknown'} — a spot is an MP4 or MOV` });
    return out;
  }
  out.push({ ok: true, label: 'File type', detail: type === 'video/quicktime' ? 'MOV' : 'MP4' });

  const size = Number(file.bytes) || 0;
  out.push(size && size <= m.max_bytes
    ? { ok: true, label: 'File size', detail: mb(size) }
    : { ok: false, label: 'File size', detail: `${mb(size)} — the limit is ${mb(m.max_bytes)}` });

  /* THE CODEC (9 Dec 2026, user call: warn, do not refuse). Slike re-encodes every copy a player gets,
     so a master in HEVC or ProRes is one it can work from — said as a note on the check, never a
     refusal that starts an email thread over a file that would have played. A codec nobody has named
     is still refused: "it will probably work" is not a check. */
  const codec = String(file.codec || '').toLowerCase();
  out.push(f.codecs[codec]
    ? { ok: true, label: 'Codec', detail: 'H.264' }
    : CODEC_NAMES[codec]
      ? { ok: true, warn: true, label: 'Codec', detail: `${CODEC_NAMES[codec]} — Slike re-encodes it to H.264` }
      : { ok: false, label: 'Codec', detail: codec
          ? `${codec} — not a codec Slike can work from; send H.264`
          : 'could not read the video codec — send an H.264 MP4' });

  // half a second of slack: encoders pad a 30-second cut to 30.04 more often than not
  const d = Number(file.duration_s) || 0;
  out.push(d >= m.min_seconds && d <= m.max_seconds + 0.5
    ? { ok: true, label: 'Length', detail: `${d.toFixed(1)}s` }
    : { ok: false, label: 'Length', detail: d
        ? `${d.toFixed(1)}s — a spot runs ${m.min_seconds} to ${m.max_seconds} seconds`
        : 'could not read the length' });

  const w = Number(file.width) || 0, h = Number(file.height) || 0;
  const ratioOk = h && Math.abs(w / h - f.exact_ratio) < 0.02;
  out.push(ratioOk && w >= f.min_width
    ? { ok: true, label: 'Size', detail: `${w} × ${h}` }
    : { ok: false, label: 'Size', detail: ratioOk
        ? `${w} × ${h} — 16:9 is right, but we need ${f.min_width} wide or more`
        : `${w} × ${h} — a spot fills the picture: 16:9, ${f.ideal}` });

  const fps = Number(file.fps) || 0;
  const known = f.frame_rates.find(r => Math.abs(r - fps) < 0.02);
  out.push(file.fps_constant === false
    ? { ok: false, label: 'Frame rate', detail: 'the frame rate varies — a spot needs a constant rate' }
    : known
      ? { ok: true, label: 'Frame rate', detail: `${fpsLabel(known)} fps` }
      : { ok: false, label: 'Frame rate', detail: fps
          ? `${fpsLabel(fps)} fps — we take ${f.frame_rates.map(fpsLabel).join(', ')}`
          : 'could not read the frame rate' });

  // the sound: there has to be some; how loud it is gets measured and shown, and Slike evens it
  const lufs = file.loudness_lufs == null ? null : Number(file.loudness_lufs);
  out.push(!file.audio
    ? { ok: false, label: 'Sound', detail: 'no sound track — a spot plays with sound' }
    : lufs != null && lufs < -60
      ? { ok: false, label: 'Sound', detail: `${lufs.toFixed(1)} LUFS — the sound track is silent` }
      : { ok: true, label: 'Sound', detail: lufs != null
          ? `${lufs.toFixed(1)} LUFS — Slike evens it to ${f.loudness_target}`
          : 'sound track — Slike measures and evens it' });
  return out;
}

/* One pass of a strip, in seconds — width over speed. Arithmetic, so it can be quoted at a client. */
export const passSeconds = (f, file) =>
  f?.artwork && file?.width ? Math.round((file.width / layoutFor('ticker').geometry.speed_px_s) * 10) / 10 : null;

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
  const bandH = layoutFor('ticker').geometry.band_h;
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

/* WHICH AD TYPE A FILE IS — asked of the file before anyone is asked (30 Nov 2026). Every format's
   checks are run against it; the one it passes is the answer. When two pass (a short 16:9 clip is
   both an L-band and a spot) the sound decides: a sound track means a spot, because an overlay
   plays muted. When none pass, the nearest is the one with the fewest failures — a wrong file type
   counts as far — so the uploader shows the fixes for the type the file was most likely meant as.
   Every other type comes back too, with its reasons, so the screen can grey it out where it sits. */
export function fitsOf(file) {
  return FORMATS.map(f => {
    const checks = check(f.id, file || {});
    const bad = checks.filter(c => !c.ok);
    return { format: f.id, ok: !bad.length, checks,
      weight: bad.reduce((t, c) => t + (c.label === 'File type' || c.label === 'Typed text' ? 100 : 1), 0) };
  });
}

/* How far a file's shape is from what a format is drawn at — the tie-break when nothing passes, so a
   1920 × 300 strip reads as a banner with the wrong height, not an L-band with the wrong everything. */
const shapeOf = f => f.exact_ratio || (f.sizes ? f.sizes[0][0] / f.sizes[0][1] : f.artwork ? f.artwork.min_width / f.artwork.height : 16 / 9);
const shapeGap = (f, file) => file?.width && file?.height ? Math.abs(Math.log((file.width / file.height) / shapeOf(f))) : 0;

export function guessFormat(file) {
  const fits = fitsOf(file);
  const prefer = file?.audio ? ['spot', 'lband', 'band', 'ticker'] : ['lband', 'band', 'ticker', 'spot'];
  const rank = x => prefer.indexOf(x.format);
  const gap = x => shapeGap(byId(x.format), file);
  const passing = fits.filter(x => x.ok).sort((a, b) => rank(a) - rank(b));
  const best = passing[0] || fits.slice().sort((a, b) => a.weight - b.weight || gap(a) - gap(b) || rank(a) - rank(b))[0];
  return { format: best.format, sure: passing.length === 1, fits: fits.map(({ weight, ...x }) => x) };
}

/* Where a creative of this format may run. Anything the format cannot physically do is
   returned as unavailable WITH a reason, never silently dropped. */
export function reachOf(formatId) {
  const f = byId(formatId);
  if (!f) return null;
  return { platforms: f.platforms, streams: f.streams };
}
