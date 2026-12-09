/* In-memory stores. Advertiser → Agreement → Campaign → Creative.
   An agreement is the commercial object and never delivers anything itself.

   Nothing invented lives here — the demo records are in mock/, and this file only holds the shape
   they go into and the rules for normalising one. */

import { defaultExposure, EXPOSURE, dialsFor, slotOf, slotsOf } from './formats.js';
import { PROPERTIES, OVERLAY_PLATFORMS } from './inventory.js';

export const db = {
  advertisers: [],
  agreements: [],
  campaigns: [],
  creatives: [],
  reports: [],
  placements: [],   // the live surfaces whose ad setup carries this console's line — see surfacesOf
  cues: [],         // overlays live ops showed on cue (8 Dec 2026) — see POST /v2/campaigns/:id/cue
};

let n = 1000;
export const nextId = prefix => `${prefix}_${++n}`;
/* Re-issuing from the same number is what makes a scenario reset reproducible: the same record
   always gets the same id, so tests can address it and seeded delivery never shifts. */
export const resetIds = () => { n = 1000; };

/* ONE CLOCK (8 Dec 2026, UAT P2): the business runs on Indian time. Flights, offers, dayparts and
   serving all turn over at midnight IST — the server's own zone and the browser's never decide what
   day it is. `dayAt` is the Indian day a timestamp fell on. */
export const IST_OFFSET_MS = 330 * 60000;
export const dayAt = ms => new Date(Number(ms) + IST_OFFSET_MS).toISOString().slice(0, 10);
export const today = () => dayAt(Date.now());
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
/* Wired PER SLOT (30 Nov 2026): the out-stream line carries overlays and the pre-roll break's line
   carries video spots; ops wires each one separately, so a property can take overlays and not yet
   spots. A record without a slot is an out-stream line — that is all there was before spots. */
export const slotOfWire = w => w.slot || 'outstream';
export const wiredAt = (property, platform, slot = 'outstream') =>
  db.placements.find(p => p.property === property && p.platform === platform && slotOfWire(p) === slot);

export function surfacesOf(t = {}, slot = 'outstream') {
  const props = t.properties?.length ? t.properties : PROPERTIES.map(p => p.id);
  const on = [], off = [];
  for (const property of props) {
    for (const platform of OVERLAY_PLATFORMS) {
      const w = wiredAt(property, platform, slot);
      if (w) on.push({ property, platform, setup: w.setup }); else off.push({ property, platform });
    }
  }
  return { on, off, slot };
}
/* A campaign's surfaces: its own slot's, and — a spot that took mid-roll or post-roll (9 Dec 2026) — each
   extra break's under `also`, since every break is wired as its own line. Placed means the slot it
   always plays in is wired somewhere; a break with no line is said on the campaign, never a quiet zero. */
export function surfacesFor(c) {
  const [base, ...more] = slotsOf(c);
  const out = surfacesOf(c.targeting, base);
  if (more.length) out.also = Object.fromEntries(more.map(s => [s, surfacesOf(c.targeting, s)]));
  return out;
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

/* How the platform chooses between creatives that are equally eligible for a slot. Named for what a
   viewer gets, not for what the code does — a hat and a queue do not sound alike.
   Sequential and Carousel move along a viewer's showings, so they need the player to say which showing
   of the session this is (`showing`, 8 Dec 2026); until it does, a viewer meets one creative throughout.
   CAROUSEL (8 Dec 2026, user call): every creative in every showing, one after another, each for the
   schedule's `flip_s`, starting where the viewer's last showing stopped. One showing is still ONE
   impression — the slot was bought once; flipping inside it does not mint more. Overlays only. */
export const ROTATIONS = [
  { id: 'even', name: 'Even',
    what: 'Picked fresh each time, so one can come up twice before another appears at all' },
  { id: 'share', name: 'Weighted',
    what: 'Still at random, but you set the odds — 60 / 25 / 15' },
  { id: 'order', name: 'Sequential',
    what: 'Each in its turn, then round again — nobody is skipped', needs_session: true },
  { id: 'carousel', name: 'Carousel', overlay_only: true,
    what: 'All of them in every showing, one after another', needs_session: true },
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
/* A creative may go on a campaign while Slike is still encoding it (so booking never waits on Slike):
   a campaign holding only creatives that cannot play YET is `creative processing`; one whose creatives
   can never play (needs a fix, offer ended, archived) has nothing to run — `no creative`, the same as
   an empty one. */
/* An attachment whose own restriction can never be met — its window outside the flight, or limited
   to properties the campaign doesn't run on — holds nothing that can air (UAT P5). */
const canMatch = (a, c) => {
  const f = c.flight;
  if (f && ((a.starts && a.starts > f.ends) || (a.ends && a.ends < f.starts) || (a.starts && a.ends && a.ends < a.starts))) return false;
  const props = c.targeting?.properties || [];
  return !(a.properties?.length && props.length && !a.properties.some(p => props.includes(p)));
};
export const deriveStatus = c => {
  const held = (c.creatives || []).filter(a => canMatch(a, c)).map(a => creative(a.creative_id)).filter(Boolean);
  if (!held.length) return 'no creative';
  if (!held.some(x => x.status === 'ready')) {
    return held.some(x => WAITING.includes(x.status)) ? 'creative processing' : 'no creative';
  }
  if (!surfacesOf(c.targeting, slotOf(c.format)).on.length) return 'not placed';
  return (c.goal && c.delivered >= c.goal) ? 'complete' : 'live';
};

/* The statuses the platform re-derives on its own. `draft` and `paused` are a person's choice and
   are never touched; `complete` stays complete; `ended` and `cancelled` are final (below). */
export const DERIVED = ['live', 'no creative', 'not placed', 'creative processing'];

/* STOPPED FOR GOOD (8 Dec 2026). `ended` — ad-ops ended it early; `cancelled` — its deal was cancelled.
   Either way its flight was cut to the day it stopped, it never serves or holds a zone again, and it
   cannot be edited, resumed or activated. What it delivered stays on record: anything that has
   delivered is ended, never removed (server.js). */
export const STOPPED = ['ended', 'cancelled'];
// what holds no inventory: a draft has not been booked yet, a stopped campaign never runs again
export const reservesNothing = c => c.status === 'draft' || STOPPED.includes(c.status);

/* ---------- a creative's status ----------

   Derived, never typed (CLAUDE.md principle 7). Since 1 Dec 2026 saving is the approval — ad-ops is
   the only user and the uploader is the approver (decision 2) — so there is no review step: first the
   file checks, then — for a spot — Slike's encoding, then the dates.

     processing  a spot whose master Slike is still encoding
     ready       the only state that airs
     needs fix   it no longer passes a check, or Slike could not encode it — a new file is the way back
     ended       the offer in it ended (`ends_on` has passed)
     archived    put away; it keeps its history and leaves every picker

   The status describes the version ON AIR. A new spot file waits beside it as `pending` while Slike
   encodes it, so a live creative never stops airing because its replacement is being made. */
export const WAITING = ['processing'];

/* What makes a version: the file and everything that changes what a viewer meets or what fires. */
export const VERSION_KEYS = ['version', 'file', 'url', 'checks', 'landing_url', 'trackers', 'encoding',
  'version_by', 'version_at', 'changes'];
const pickKeys = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

/* The waiting version goes on air; the one it replaces joins the history. Slike finishing a new spot
   file is what does this (encode.js). */
export function promotePending(c, by, why) {
  const at = Date.now(), v = c.pending;
  if (!v) return;
  c.versions = [...(c.versions || []), { ...pickKeys(c, VERSION_KEYS), retired_at: at, retired: `replaced by version ${v.version}` }];
  Object.assign(c, pickKeys(v, VERSION_KEYS));
  c.pending = null;
  (c.history ||= []).push({ at, by, changes: [why || `Version ${v.version} is now the one that airs`] });
}

export function versionState(v) {
  if (!v) return null;
  if ((v.checks || []).some(x => !x.ok)) return 'needs fix';
  if (v.encoding && v.encoding.state === 'processing') return 'processing';
  if (v.encoding && v.encoding.state === 'failed') return 'needs fix';
  return 'ready';
}

export function creativeStatus(c, on = today()) {
  if (c.archived_at) return 'archived';
  const s = versionState(c);
  if (s === 'ready' && c.ends_on && c.ends_on < on) return 'ended';
  return s;
}

/* What a creative carries beyond its file. Cleaned here so no route can store a shape the screens
   would have to second-guess. */
export function normaliseDetails(b = {}, langs = []) {
  const out = {};
  if (b.language !== undefined) out.language = [...new Set(arr(b.language))].filter(l => langs.includes(l));
  if (b.labels !== undefined) {
    out.labels = [...new Set(arr(b.labels).map(x => String(x).trim().toLowerCase()).filter(Boolean))]
      .map(x => x.slice(0, 24)).slice(0, 12);
  }
  if (b.notes !== undefined) out.notes = String(b.notes || '').trim().slice(0, 600);
  if (b.ends_on !== undefined) out.ends_on = /^\d{4}-\d{2}-\d{2}$/.test(String(b.ends_on || '')) ? b.ends_on : null;
  return out;
}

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

/* Statuses follow the records and the calendar — an offer ends at midnight whether or not anybody
   edits anything — so they are re-derived before every request is answered. In-memory and a few
   hundred records at most: arithmetic, not a job. Creatives first, because a campaign's state reads
   theirs. */
export function rederive(on = today()) {
  for (const c of db.creatives) c.status = creativeStatus(c, on);
  for (const c of db.campaigns) if (DERIVED.includes(c.status)) c.status = deriveStatus(c);
}
