/* ═════ serve.js — the answer a live player gets when it asks "which overlay, for this viewer?" ═════

   Decision of 1 Nov 2026 (user call): the Special line on a live surface points at this console, and
   the console answers — one creative or none — so targeting, exclusivity, sharing and the goals are
   enforced where they were promised. GAM never sees an overlay campaign.

   The request carries exactly what the player can say about a viewer: a session id, the property,
   the platform, the country, the content type and whether an ad is playing. No identity, ever.
   Live is bought by property and KIND (FAST · Special Live · loop lives), so the kind has to be
   known to match a campaign bought on fewer than all three: `content_id` (the catalogue knows what
   a stream is) or `live_kind` carries it, both optional because the player sends neither today —
   without them such a campaign is reported as skipped rather than guessed at. `at` is optional and
   exists for tests; a real request is answered for now.

   The answer is deadline-bound: the player waits as long as its setup's request timeout says and
   then shows nothing, so this has to be arithmetic on records already in memory — no lookups, no
   waiting. `answered_in_ms` rides every answer so the player team can see what it cost.

   Nothing here counts anything. A showing is counted by Slike analytics when the player reports it
   (user call, 1 Nov 2026); an answer is not a delivery and is never written down as one.           */

import { db, agreement, creative, normaliseTargeting } from './store.js';
import { PROPERTIES, PLATFORMS, FEEDS, STREAMS } from './inventory.js';
import { paceRatio } from './availability.js';
import { layoutPayload } from './formats.js';

export const REQUEST_FIELDS = ['session_id', 'property', 'platform', 'country', 'content_type', 'ad_playing'];

// the player's own spelling of a platform maps onto the catalogue's
const PLATFORM_ALIAS = { web: 'desktop', mobile_web: 'mweb', mobileweb: 'mweb', m: 'mweb' };

const truthy = v => v === true || ['true', '1', 'yes'].includes(String(v).toLowerCase());

/* Dayparts and days are promised in Indian time, whatever clock the server runs on. */
const IST = 'Asia/Kolkata';
function clockOf(at) {
  const d = at ? new Date(at) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  const f = opts => new Intl.DateTimeFormat('en-GB', { timeZone: IST, ...opts }).format(d);
  return {
    hour: Number(f({ hour: 'numeric', hourCycle: 'h23' })),
    dow: f({ weekday: 'short' }).toLowerCase().slice(0, 3),
    day: new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
  };
}
const daypartOf = h => h >= 6 && h < 12 ? 'morning' : h < 18 ? 'afternoon' : h < 23 ? 'prime' : 'night';

// a stable number from a string, so the same session meets the same creative every time it asks
const hash = s => {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
};

/* Which of a campaign's creatives this session gets. Random but stable: the session id seeds the
   draw, so one viewer meets the same file every time it asks and many viewers split the way the
   rotation says. "One after another" needs a sequence we only hold where we hold a session, and a
   live stream is stitched — so it takes the same stable draw, as the rotation's own note says. */
function chooseCreative(c, files, session) {
  const h = hash(`${session}|${c.id}`);
  if (c.rotation === 'share' && files.some(a => a.share)) {
    const total = files.reduce((t, a) => t + (a.share || 0), 0);
    let r = (h % 1000) / 1000 * total;
    for (const a of files) { r -= a.share || 0; if (r <= 0) return a; }
  }
  return files[h % files.length];
}

export function answerFor(q = {}) {
  const t0 = performance.now();
  const done = out => ({ ...out, answered_in_ms: Math.round((performance.now() - t0) * 100) / 100 });
  const none = (reason, extra = {}) => ({ status: 200, body: done({ answer: 'none', reason, ...extra }) });

  /* Fail closed, by name: a request missing a fact is answered "none" with the fields listed, never
     answered as if the fact were known. */
  const missing = REQUEST_FIELDS.filter(k => q[k] === undefined || q[k] === null || q[k] === '');
  if (missing.length) return { status: 422, body: done({ answer: 'none', reason: 'REQUEST_INCOMPLETE', missing }) };

  if (truthy(q.ad_playing)) return none('AD_PLAYING');          // an ad owns the screen; nothing goes over it

  if (q.content_type !== 'live') {
    return none('CONTENT_TYPE_NOT_SOLD', { found: q.content_type,
      hint: 'The console sells live viewing today; on-demand is scoped, not built' });
  }
  const platform = PLATFORM_ALIAS[String(q.platform).toLowerCase()] || String(q.platform).toLowerCase();
  if (!PLATFORMS.some(p => p.id === platform)) {
    return none('PLATFORM_UNKNOWN', { found: q.platform, allowed: PLATFORMS.map(p => p.id) });
  }
  const property = PROPERTIES.find(p => p.id === q.property);
  if (!property) return none('PROPERTY_UNKNOWN', { found: q.property });

  // the surface has to be one whose live player carries this console's line
  const surface = db.placements.find(p => p.property === property.id && p.platform === platform);
  if (!surface) return none('SURFACE_NOT_WIRED', { property: property.id, platform });

  const feed = q.content_id ? FEEDS.find(f => f.id === q.content_id) : null;
  if (q.content_id && !feed) return none('CONTENT_UNKNOWN', { found: q.content_id });
  if (feed && feed.property !== property.id) {
    return none('CONTENT_NOT_ON_PROPERTY', { content_id: feed.id, belongs_to: feed.property, found: property.id });
  }

  // the kind of live: from the catalogue when the stream is named, else as the player says it
  const kind = feed ? feed.stream : STREAMS.some(s => s.id === q.live_kind) ? q.live_kind : null;
  if (q.live_kind && !kind) return none('LIVE_KIND_UNKNOWN', { found: q.live_kind, allowed: STREAMS.map(s => s.id) });

  const clock = clockOf(q.at);
  if (!clock) return { status: 422, body: done({ answer: 'none', reason: 'TIME_UNREADABLE', found: q.at }) };
  const dp = daypartOf(clock.hour);

  const skipped = [];
  const eligible = db.campaigns.filter(c => {
    if (c.status !== 'live') return false;                                 // draft, paused, done, unplaced: no
    if (clock.day < c.flight.starts || clock.day > c.flight.ends) return false;
    const t = normaliseTargeting(c.targeting);
    if (t.properties.length && !t.properties.includes(property.id)) return false;
    if (t.countries.length && !t.countries.includes(q.country)) return false;
    if (t.days.length && !t.days.includes(clock.dow)) return false;
    let streams;
    if (kind) {
      if (!t.streams.includes(kind)) return false;
      streams = [kind];
    } else if (t.streams.length < STREAMS.length) {
      /* The request does not say what kind of live this is, and the campaign was bought on fewer
         than all three: reported, not guessed — the fix is on the player side, and is named. */
      skipped.push({ campaign_id: c.id, reason: 'NEEDS_LIVE_KIND' }); return false;
    } else streams = t.streams;
    // the campaign's window has to be open now on at least one kind of viewing it is matched on
    const open = streams.map(s => t.daypart_by[s] || t.daypart).some(w => w === 'all' || w === dp);
    return open;
  });

  const playable = c => (c.creatives || []).filter(a => {
    const f = creative(a.creative_id);
    if (!f || f.status !== 'ready') return false;
    if (a.platforms.length && !a.platforms.includes(platform)) return false;
    if (a.properties.length && !a.properties.includes(property.id)) return false;
    if (a.starts && clock.day < a.starts) return false;
    if (a.ends && clock.day > a.ends) return false;
    return true;
  });

  /* The contested turn is settled the way availability says it is: exclusivity first, then whoever
     is furthest behind what they were promised, then whoever has waited longest. Not a knob. */
  const ranked = eligible.map(c => ({ c, files: playable(c) })).filter(x => x.files.length)
    .sort((a, b) => (paceRatio(a.c) - paceRatio(b.c)) || (a.c.created_at - b.c.created_at));
  if (!ranked.length) return none('NOTHING_BOOKED', { property: property.id, platform, skipped });

  const { c, files } = ranked[0];
  const f = creative(chooseCreative(c, files, q.session_id).creative_id);
  const ag = agreement(c.agreement_id);
  return { status: 200, body: done({
    answer: 'overlay',
    campaign_id: c.id, agreement_id: c.agreement_id, advertiser_id: ag?.advertiser_id || null,
    format: c.format, placement: c.placement, layout: layoutPayload(c.format),
    creative: {
      id: f.id, url: f.url || null, poster: f.file?.poster || null,
      kind: f.file?.kind || ((f.file?.type || 'image/').split('/')[0]),
      width: f.file?.width || null, height: f.file?.height || null,
      trackers: f.trackers || [],
    },
    exposure: c.exposure,
    /* "Exclusive" on an overlay (user call, 1 Nov 2026): no other ad in this session while it holds.
       The player acts on the flag; the console only states it. */
    exclusive_session: c.deal_type === 'exclusivity',
    surface: { property: property.id, platform, setup: surface.setup },
    skipped,
  }) };
}
