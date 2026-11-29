/* In-memory stores. Advertiser → Agreement → Campaign → Creative.
   An agreement is the commercial object and never delivers anything itself.

   Nothing invented lives here — the demo records are in mock/, and this file only holds the shape
   they go into and the rules for normalising one. */

import { defaultExposure, EXPOSURE, dialsFor } from './formats.js';
import { PROPERTIES, OVERLAY_PLATFORMS } from './inventory.js';

export const db = {
  advertisers: [],
  agreements: [],
  campaigns: [],
  creatives: [],
  reports: [],
  placements: [],   // the live surfaces whose ad setup carries this console's line — see surfacesOf
};

let n = 1000;
export const nextId = prefix => `${prefix}_${++n}`;
/* Re-issuing from the same number is what makes a scenario reset reproducible: the same record
   always gets the same id, so tests can address it and seeded delivery never shifts. */
export const resetIds = () => { n = 1000; };

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);

export const advertiser = id => db.advertisers.find(a => a.id === id);
export const agreement = id => db.agreements.find(a => a.id === id);
export const campaign = id => db.campaigns.find(c => c.id === id);
export const creative = id => db.creatives.find(c => c.id === id);
export const campaignsOf = agId => db.campaigns.filter(c => c.agreement_id === agId);

/* WHERE THE PLAYER CONSOLE ASKS US.
   A surface is a property × platform whose live ad setup carries the line that points at this
   console. Ops wires it once; every campaign booked afterwards flows through it without anyone
   touching the setup again (user call, 1 Nov 2026). Mirrored from the Player Console — a seeded
   list today, its publish plane later. A campaign with no wired surface under its targeting holds
   its zone and cannot air, which the status says out loud (`not placed`) rather than a quiet zero. */
export function surfacesOf(t = {}) {
  const props = t.properties?.length ? t.properties : PROPERTIES.map(p => p.id);
  const on = [], off = [];
  for (const property of props) {
    for (const platform of OVERLAY_PLATFORMS) {
      const w = db.placements.find(p => p.property === property && p.platform === platform);
      if (w) on.push({ property, platform, setup: w.setup }); else off.push({ property, platform });
    }
  }
  return { on, off };
}

/* Targeting is properties, then the kinds of live viewing on them (FAST · Special Live · loop
   lives), then time. Never a named stream (1 Nov 2026, user call): events enter the Slike catalogue
   minutes before they air, so a campaign buys the kind on a property. Screens are not in here —
   with a stitcher, the device signal is whatever the stitcher passes on, so we report it and never
   sell it. An empty list means "all of it". */
export const EMPTY_TARGETING = () => ({
  streams: ['fast', 'special', 'loop'],
  properties: [],
  countries: [], daypart: 'all', daypart_by: {}, days: [],
});

const arr = v => Array.isArray(v) ? v : [];

/* Anything a request tries to buy by name — a channel, an event, a loop. Refused at the door with
   the reason, never silently trimmed to the property. */
export function namedFeedsIn(t = {}) {
  const n = [];
  if (arr(t.fast?.channels).length) n.push('a FAST channel');
  if (arr(t.special?.events ?? t.event?.events ?? t.events).length) n.push('a Special Live event');
  if (arr(t.loop?.loops).length) n.push('a live stream');
  return n.length ? n.join(', ') : null;
}

/* How the platform chooses between creatives that are equally eligible for a slot.
   "In order" needs to know where a viewer is in the sequence, which we only know where we hold a
   session — so it falls back to even rotation on a stitched live or FAST stream, and says so. */
/* Named for what a viewer gets, not for what the code does. "Rotate evenly" and "In turn" sound
   like the same thing until someone explains the difference; a hat and a queue do not. */
export const ROTATIONS = [
  { id: 'even', name: 'Any one, at random',
    what: 'Picked fresh each time, so one can come up twice before another appears at all' },
  { id: 'share', name: 'By a set split',
    what: 'Still at random, but you set the odds — 60 / 25 / 15' },
  { id: 'order', name: 'One after another',
    what: 'Each in its turn, then round again — nobody is skipped', needs_session: true },
];

/* The schedule is a property of the campaign, not of the file — the same L-band can hold for
   fifteen seconds in one campaign and thirty in another. Anything out of range is snapped rather
   than silently kept, so a stored campaign can never describe a schedule we would not run. */
export function normaliseExposure(c = {}) {
  const spec = EXPOSURE[c.format];
  if (!spec) return null;
  let raw = c.exposure || {};
  const out = defaultExposure(c.format);
  // a campaign stored before the gap moved to seconds still means what it meant
  if (raw.gap_min != null && raw.gap_s == null) raw = { ...raw, gap_s: Number(raw.gap_min) * 60 };
  for (const d of dialsFor(c.format)) {
    const sp = spec[d.id];
    if (d.kind === 'choice') { if (sp.options.includes(raw[d.id])) out[d.id] = raw[d.id]; continue; }
    const v = Math.round(Number(raw[d.id]));
    if (Number.isFinite(v) && v >= sp.min && v <= sp.max) out[d.id] = v;
  }
  return out;
}

/* A creative sits IN a campaign with its own settings — so the same file in two campaigns can have
   two different shares. The settings belong to the attachment, never to the file. */
/* A campaign's state is derived from what it holds, never typed in: nothing attached and it cannot
   run; no live player wired to ask for it and it cannot run either; a goal already met and it is done. Draft and paused are the two states a person chooses —
   everything else follows from the record, so no fixture and no patch can claim a state the
   platform would not produce itself. */
export const deriveStatus = c => !(c.creatives || []).length ? 'no creative'
  : !surfacesOf(c.targeting).on.length ? 'not placed'
  : (c.goal && c.delivered >= c.goal) ? 'complete' : 'live';

export function normaliseCreatives(c = {}) {
  const list = Array.isArray(c.creatives) && c.creatives.length
    ? c.creatives
    : arr(c.creative_ids).map(id => ({ creative_id: id }));
  return list.filter(x => x && x.creative_id).map(x => ({
    creative_id: x.creative_id,
    share: Number(x.share) > 0 ? Number(x.share) : null,
    properties: arr(x.properties),
    platforms: arr(x.platforms),
    starts: x.starts || null,
    ends: x.ends || null,
  }));
}

/* Accepts either shape. Anything stored the old flat way is folded into its branch, so an existing
   campaign keeps meaning what it meant. */
export function normaliseTargeting(t = {}) {
  const out = EMPTY_TARGETING();
  /* Viewing was split three ways; "broadcast events" is what is now called Special Live, and FAST
     stopped being bought channel by channel. A stored campaign keeps meaning what it meant. */
  out.streams = arr(t.streams).filter(x => x !== 'vod').map(x => x === 'event' ? 'special' : x);
  if (!out.streams.length) out.streams = ['fast', 'special', 'loop'];
  out.properties = arr(t.properties);
  out.countries = arr(t.countries);
  out.daypart = t.daypart || 'all';
  // a daypart may differ by kind of viewing — evening on FAST, all day on the loops
  out.daypart_by = {};
  for (const [k, v] of Object.entries(t.daypart_by || {})) {
    if (out.streams.includes(k) && v && v !== out.daypart) out.daypart_by[k] = v;
  }
  out.days = arr(t.days);
  return out;
}

/* How much ran in a zone, measured. Used as the base for the availability forecast —
   the forecast is labelled as one; this part is not a guess. */
/* There was a seeded run-rate here that produced a "free to promise" number. It was invented, and a
   made-up figure sitting next to counted ones is exactly what this platform is not allowed to do. It
   comes back the day we actually measure overlay opportunities per zone. */
