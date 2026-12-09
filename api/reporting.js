/* Reporting is a report engine, not a dashboard.

   You choose rows, columns and filters, run it, and get a table you can save, re-run and export.
   Nobody is served by a screen of someone else's opinions about which five numbers matter.

   Monitoring — is this campaign on track — is a different job and lives on the campaign itself,
   where the object is. Ad Manager splits it the same way, and the split is the point: the thing
   you watch every morning belongs on the thing being watched; the thing you build once and
   re-run belongs here. */

import { db, campaign, agreement, advertiser, creative, addDays, today, dayAt, nextId, normaliseTargeting,
  reservesNothing } from './store.js';
import { PROPERTIES, PARTNERS, FEEDS, feedsOf, DAYPARTS, countryList } from './inventory.js';
import { byId as formatById, slotOf, slotsOf } from './formats.js';
import { zonesOverlap } from './availability.js';

export const facts = [];

const nameOf = (list, id) => list.find(x => x.id === id)?.name || id;

/* Every dimension can be a row or a filter — the same list, so the two never drift. */
export const DIMENSIONS = [
  { id: 'day', name: 'Date', of: f => f.day, label: v => v },
  { id: 'campaign', name: 'Campaign', of: f => f.campaign, label: v => campaign(v)?.name || v },
  { id: 'agreement', name: 'Deal', of: f => f.agreement, label: v => agreement(v)?.name || v },
  { id: 'advertiser', name: 'Advertiser', of: f => agreement(f.agreement)?.advertiser_id,
    label: v => advertiser(v)?.name || v },
  { id: 'format', name: 'Ad type', of: f => f.format, label: v => formatById(v)?.name || v },
  { id: 'property', name: 'Property', of: f => f.property, label: v => nameOf(PROPERTIES, v) },
  { id: 'feed', name: 'Event or channel', of: f => f.feed, label: v => nameOf(FEEDS, v) },
  // where the stream was WATCHED — our own apps or a syndication partner. Measured, never sold.
  { id: 'partner', name: 'Distribution partner', of: f => f.partner, label: v => nameOf(PARTNERS, v) },
];
const dimById = id => DIMENSIONS.find(d => d.id === id);

/* Three counts and two rates. An impression is that the ad was put on screen; Completed is that it was
   still there when its booked time ran out — a spot watched to its end, an overlay held for its hold
   (8 Dec 2026, UAT S2: never "Views", which this trade reads as a viewable impression); a tap is that
   the viewer opened the creative's website (UAT S3). The rates are arithmetic on two counts in the same
   row — worked out, never estimated, labelled `derived`, and a total's rate comes from the totals,
   never from averaging the rows. */
export const METRICS = [
  { id: 'imps', name: 'Impressions', kind: 'counted', what: 'The ad was put on screen' },
  { id: 'completes', name: 'Completed', kind: 'counted', what: 'Still on screen when its time ran out' },
  { id: 'completion_rate', name: 'Completion rate', kind: 'derived', unit: '%', what: 'Completed ÷ impressions' },
  { id: 'taps', name: 'Taps', kind: 'counted', what: 'The viewer opened the website' },
  { id: 'ctr', name: 'CTR', kind: 'derived', unit: '%', what: 'Taps ÷ impressions that could be tapped' },
];
// a rate to the places it is read at: completion to one decimal, CTR to two (0.42%)
const pctOf = (a, b, places) => (b ? Math.round((a / b) * 100 * 10 ** places) / 10 ** places : null);
/* Taps are only counted where a tap opens something, so a row with nothing that could be tapped reads
   blank — never "0 taps, 0.00% CTR", which says nobody tapped — and CTR is over the impressions that
   could have been tapped. */
const metricValue = (g, id) => id === 'imps' ? g.imps : id === 'completes' ? g.completes
  : id === 'taps' ? (g.tapImps ? g.taps : null)
  : id === 'completion_rate' ? pctOf(g.completes, g.imps, 1) : id === 'ctr' ? pctOf(g.taps, g.tapImps, 2) : null;
const addFact = (g, f) => {
  g.imps += f.imps; g.completes += f.completes;
  if (f.taps != null) { g.taps += f.taps; g.tapImps += f.imps; }
  return g;
};
const blank = () => ({ imps: 0, completes: 0, taps: 0, tapImps: 0 });

/* The values a filter can offer, taken from the facts that exist rather than a hardcoded list. */
export function dimensionValues(id) {
  const d = dimById(id);
  if (!d) return [];
  const seen = new Map();
  for (const f of facts) {
    const v = d.of(f);
    if (v != null && !seen.has(v)) seen.set(v, d.label(v));
  }
  return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label < b.label ? -1 : 1);
}

/* ---------- seeding ---------- */
/* SEEDED DELIVERY, WITH SCARCITY.

   The old seeding gave every campaign its own goal-shaped stream of impressions, as if a zone had
   infinite seconds — so an overbooked zone still "delivered", quietly contradicting the fit card.
   This one models what the card promises:

     · every FEED has an intrinsic daily carrying capacity (a stable hash of the feed and the day —
       never the shared RNG, so it moves for nobody);
     · each day, the campaigns running on a feed draw from what remains of it, in the same order the
       platform settles contested turns: exclusivity first, then whoever is furthest behind;
     · a campaign whose feeds run dry simply falls short that day, and the shortfall compounds into
       tomorrow's priority — the self-correcting queue, played out in the seed.

   Determinism is per campaign, not global: each campaign draws its noise from an RNG seeded by its
   own id, and feed capacities hash from (feed, day).

   ONLY DAYS SOMETHING COULD AIR ARE COUNTED (2 Dec 2026). A campaign delivers on a day only when a
   creative attached to it could play that day — one that ever reached `ready` (never one still with
   Slike or one Slike could not encode), before its offer ended, before it was archived, inside its own
   window on the campaign. A campaign with nothing that could air delivers nothing, whatever its flight.

   THE PAST IS WRITTEN ONCE. This runs when the world is built and never again: booking, activating,
   editing or attaching today cannot rewrite what was counted yesterday, for that campaign or any other.
   Something booked today starts counting tomorrow (`booked_on`), and the mock never reaches tomorrow —
   so a campaign booked in the console reads nothing delivered, which is the truth. */
const hash = str => {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) || 1;
};
const makeRng = n => () => (n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;

// what a feed can carry in a day — overlay seats are finite, and livelier feeds carry more
const CAP_RANGE = { fast: [18000, 30000], special: [50000, 90000], loop: [10000, 20000] };
/* The pre-roll is a different seat: one per viewer who starts the stream, so a feed carries fewer of
   them than overlay turns, and spots never draw from the overlay strip's pool (or it from theirs).
   The stream's own breaks (9 Dec 2026) are seats of their own again: a mid-roll fires on the markers
   the stream carries (a FAST channel many an hour, an event a few), a post-roll only when a Special
   Live event ends — FAST and loop lives never end, so that seat holds nothing there. */
const SEAT_RANGE = {
  outstream: CAP_RANGE,
  preroll: { fast: [6000, 12000], special: [20000, 40000], loop: [4000, 9000] },
  midroll: { fast: [9000, 16000], special: [12000, 24000], loop: [2000, 5000] },
  postroll: { fast: [0, 0], special: [7000, 14000], loop: [0, 0] },
};
export const SEATS = Object.keys(SEAT_RANGE);
const capOf = (feedId, day, stream, slot = 'outstream') => {
  const [lo, hi] = (SEAT_RANGE[slot] || CAP_RANGE)[stream] || CAP_RANGE.fast;
  return hi ? Math.round(lo + makeRng(hash(slot + feedId + day))() * (hi - lo)) : 0;
};

const pickPartner = rng => {
  let r = rng();
  for (const p of PARTNERS) { r -= p.weight; if (r <= 0) return p.id; }
  return PARTNERS[0].id;
};
const VTR = { special: 0.96, loop: 0.94, fast: 0.92 };
// a spot is watched to its end less often than an overlay holds — people leave a pre-roll
const SPOT_VTR = { special: 0.82, loop: 0.74, fast: 0.77 };

const dayList = (from, to) => {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
export const nDays = (a, b) => Math.max(1, dayList(a, b).length);
const dow = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(d + 'T00:00:00Z').getUTCDay()];

/* COUNTED VIEWING — the turns a zone OFFERED, sold or not (8 Dec 2026, UAT blocker B1).

   The fit card used to take a zone's supply from what the campaigns already in it had delivered, then
   subtract what those same campaigns were still owed — so any busy zone read "nothing fits", whatever
   its real room. Supply is what the viewing offered: per feed, per day, per seat (the overlay strip or
   the pre-roll), split by daypart and by the viewer's country, so an ask for late night, weekends or
   the UAE counts only that viewing. In production this is Slike's count of sessions in the zone times
   the turns the strip allows them (docs/ASK-SLIKE-ANALYTICS.md); the mock writes it from the same
   per-feed, per-day seat counts the seeded delivery draws from, so a feed's day never delivers more
   than it offered — a campaign's share of it, by its daypart and countries, never more.
   Complete days only — the last 14 before today. A world without counts (the `empty` scenario) has
   none, and the card says so instead of guessing. */
export const viewing = [];
const VIEWING_DAYS = 14;
const DAYPART_SHARE = { morning: 0.2, afternoon: 0.25, prime: 0.4, night: 0.15 };
const COUNTRY_SHARE = (() => {
  const named = { India: 0.88, UAE: 0.03, USA: 0.025, UK: 0.02, Singapore: 0.01, 'Saudi Arabia': 0.01,
    Canada: 0.008, Australia: 0.007 };
  const rest = countryList().filter(k => !(k in named));
  const left = 1 - Object.values(named).reduce((a, b) => a + b, 0);
  return { ...named, ...Object.fromEntries(rest.map(k => [k, left / rest.length])) };
})();

export function seedViewing(on = true) {
  viewing.length = 0;
  if (!on) return;
  for (let n = VIEWING_DAYS; n >= 1; n--) {
    const day = addDays(today(), -n);
    for (const f of FEEDS) for (const slot of SEATS) {
      const turns = capOf(f.id, day, f.stream, slot);
      if (!turns) continue;   // a seat this kind of stream never offers (a post-roll on a channel that never ends)
      const rng = makeRng(hash(`viewing|${slot}|${f.id}|${day}`));
      for (const dp of DAYPARTS.filter(d => d.id !== 'all')) {
        const opps = Math.round(turns * DAYPART_SHARE[dp.id] * (0.9 + rng() * 0.2));
        const by_country = Object.fromEntries(Object.entries(COUNTRY_SHARE).map(([k, sh]) => [k, Math.round(opps * sh)]));
        viewing.push({ day, feed: f.id, property: f.property, stream: f.stream, slot, daypart: dp.id, opps, by_country });
      }
    }
  }
}

/* The first day a campaign can count: its flight's first day, or — for one booked in the console —
   the day after it was booked. A day it was booked partway through is not a day it was on air. */
export const onAirFrom = c => {
  const next = c.booked_on ? addDays(c.booked_on, 1) : '';
  return next > c.flight.starts ? next : c.flight.starts;
};

/* Could this attachment have played on day `d`: a creative that reached `ready` (still with Slike, or
   failed at Slike, it never played), before its offer ended and before it was archived, and inside
   its own window on the campaign. */
const NEVER_AIRED = ['processing', 'needs fix'];
function airsOn(a, d) {
  const cr = creative(a.creative_id);
  if (!cr || NEVER_AIRED.includes(cr.status)) return false;
  if (cr.ends_on && d > cr.ends_on) return false;
  if (cr.created_at && d < dayAt(cr.created_at)) return false;          // nothing airs before it existed
  if (cr.archived_at && d >= dayAt(cr.archived_at)) return false;
  if ((a.starts && d < a.starts) || (a.ends && d > a.ends)) return false;
  return true;
}

/* Which of a campaign's creatives a fact row aired: one that could play that day, picked by a stable
   hash — never the campaign's dice, so naming the creative moves no counted number. Recorded so a
   creative that ever aired is known to have aired after it leaves every campaign (8 Dec 2026). */
function whichAired(c, day, salt) {
  const could = (c.creatives || []).filter(a => airsOn(a, day));
  return could.length ? could[hash(`${c.id}|${day}|${salt}`) % could.length].creative_id : null;
}
export const hasAired = creativeId => facts.some(f => f.creative === creativeId);
/* The first and last day a campaign has counted delivery on, or null — a flight may never be moved
   off a day that was counted (UAT P5), or the page adds up days the flight no longer has. */
export function countedSpan(campaignId) {
  let first = null, last = null;
  for (const f of facts) {
    if (f.campaign !== campaignId || !f.imps) continue;
    if (!first || f.day < first) first = f.day;
    if (!last || f.day > last) last = f.day;
  }
  return first ? { first, last } : null;
}

/* WHEN THE COUNTS WERE TAKEN (UAT S5). Slike's counts arrive through the day; whatever the console
   shows is "counted to" the last time they were read, and today's day is only so far. The mock reads
   them once, when the world is built — so a server left running past midnight says so, instead of
   passing yesterday's evening off as today. */
let countedAt = Date.now();
export const countedTo = () => countedAt;

/* A tap is counted only where a tap opens something — a creative that carries a website. The share
   is a stable hash of the fact (never the campaign's dice), so counting taps moved no other number. */
const tapsOf = (creativeId, imps, key) => {
  if (!creative(creativeId)?.landing_url) return null;     // nothing to tap — not "no taps"
  return Math.round(imps * (0.002 + (hash(`tap|${key}`) % 1000) / 1000 * 0.006));
};

export function seedDelivery() {
  facts.length = 0;
  countedAt = Date.now();
  const end = today();
  const windowStart = addDays(end, -29);

  // each live campaign, prepared once: its feeds, its running days, its daily need, its own dice
  const metas = [];
  for (const c of db.campaigns) {
    if (c.status === 'draft' || c.status === 'not placed') continue;   // neither is on any screen
    const t = normaliseTargeting(c.targeting);
    const streams = t.streams.length ? t.streams : ['fast', 'special', 'loop'];
    const feeds = [];
    // the catalogue's streams stand in for what aired: a campaign buys the kind, never the name
    for (const st of streams) for (const f of feedsOf(st, t.properties)) feeds.push(f);
    const from = [c.flight.starts, windowStart, onAirFrom(c)].reduce((a, b) => (b > a ? b : a));
    const to = c.flight.ends < end ? c.flight.ends : end;
    if (to < from || !feeds.length) continue;
    let days = dayList(from, to);
    if (t.days?.length) days = days.filter(d => t.days.includes(dow(d)));
    days = days.filter(d => (c.creatives || []).some(a => airsOn(a, d)));
    if (!days.length) continue;
    const rng = makeRng(hash(c.id));
    const runDays = c.deal_type === 'impressions'
      ? Math.max(1, dayList(c.flight.starts, c.flight.ends)
          .filter(d => !t.days?.length || t.days.includes(dow(d))).length)
      : 1;
    const base = c.deal_type === 'impressions' ? (c.goal || 0) / runDays : 2400 + rng() * 1800;
    /* A campaign draws only on the viewing it bought (8 Dec 2026): an India-only ask takes India's share
       of a feed's turns, an evening ask the evening's — the same split the counted viewing makes, so
       no campaign is ever counted delivering more than its zone offered it (UAT S7 found the seed
       did, and the room's Oversold flag read the difference). */
    const countryShare = t.countries.length ? t.countries.reduce((a, k) => a + (COUNTRY_SHARE[k] || 0), 0) : 1;
    const windowOf = st => t.daypart_by[st] || t.daypart || 'all';
    const shareOf = f => countryShare * (windowOf(f.stream) === 'all' ? 1 : DAYPART_SHARE[windowOf(f.stream)] ?? 1);
    metas.push({ c, feeds, days: new Set(days), first: days[0], base, rng, slot: slotOf(c.format), slots: slotsOf(c), shareOf,
      delivered: 0, expected: 0,
      hold: c.exposure?.hold_s || 10, created: c.created_at || 0 });
  }

  for (const day of dayList(windowStart, end)) {
    const active = metas.filter(m => m.days.has(day));
    if (!active.length) continue;
    // the settled order for a contested turn: exclusivity first, then furthest behind, then eldest
    active.sort((a, b) => {
      const ax = a.c.deal_type === 'exclusivity' ? -1 : (a.delivered / Math.max(1, a.expected));
      const bx = b.c.deal_type === 'exclusivity' ? -1 : (b.delivered / Math.max(1, b.expected));
      return ax - bx || a.created - b.created;
    });
    const capLeft = new Map();
    const seat = (s, f) => `${s}|${f.id}`;
    for (const m of active) for (const f of m.feeds) for (const s of m.slots) {
      if (!capLeft.has(seat(s, f))) capLeft.set(seat(s, f), capOf(f.id, day, f.stream, s));
    }
    for (const m of active) {
      const shape = m.c.pacing === 'front' ? 1.5 - 0.5 * (m.delivered / Math.max(1, m.c.goal || 1)) : 1;
      let want = Math.round(m.base * shape * (0.78 + m.rng() * 0.44));
      m.expected += m.base;
      // its feeds, shuffled by its own dice, drained as far as the day allows — every seat it took, in turn
      const order = [...m.feeds].sort(() => m.rng() - 0.5).flatMap(f => m.slots.map(s => [s, f]));
      for (const [s, f] of order) {
        if (want <= 0) break;
        const room = Math.min(capLeft.get(seat(s, f)) || 0, Math.round(capOf(f.id, day, f.stream, s) * m.shareOf(f)));
        if (room <= 0) continue;
        const take = Math.min(want, room);
        capLeft.set(seat(s, f), room - take);
        want -= take;
        m.delivered += take;
        // a handful of fact rows per feed-day, split across the partners that carried it
        let left = take;
        const slices = take > 2000 ? 3 : take > 200 ? 2 : 1;
        for (let i = 0; i < slices && left > 0; i++) {
          const part = i === slices - 1 ? left : Math.max(1, Math.round(take * (0.2 + m.rng() * 0.4)));
          const imps = Math.min(part, left);
          left -= imps;
          const holdRate = s !== 'outstream' ? (SPOT_VTR[f.stream] || 0.77)
            : Math.max(0.55, (VTR[f.stream] || 0.94) - (m.hold - 10) * 0.011);
          const aired = whichAired(m.c, day, `${s}|${f.id}|${i}`);
          facts.push({
            day, campaign: m.c.id, agreement: m.c.agreement_id, format: m.c.format, slot: s,
            creative: aired,
            property: f.property, feed: f.id, stream: f.stream,
            partner: pickPartner(m.rng),
            imps,
            completes: Math.round(imps * holdRate * (0.97 + m.rng() * 0.05)),
            taps: tapsOf(aired, imps, `${m.c.id}|${day}|${f.id}|${i}`),
          });
        }
      }
      // whatever want remains was never served — the zone ran dry, and the pace page will say so
    }
  }

  // the campaign counter is set FROM the facts, never maintained beside them
  for (const c of db.campaigns) {
    c.delivered = facts.filter(f => f.campaign === c.id).reduce((a, f) => a + f.imps, 0);
    if (c.deal_type === 'impressions' && c.goal && c.delivered >= c.goal && c.status === 'live') c.status = 'complete';
  }
}

/* ---------- run ---------- */
const SEP = '␟';

export function runReport(cfg = {}) {
  const to = cfg.to || today();
  const from = cfg.from || addDays(to, -13);
  const dims = (cfg.dimensions?.length ? cfg.dimensions : ['campaign']).map(dimById).filter(Boolean);
  const mets = (cfg.metrics?.length ? cfg.metrics : ['imps', 'completes'])
    .map(id => METRICS.find(m => m.id === id)).filter(Boolean);
  const filters = cfg.filters || {};

  const rows = facts.filter(f => {
    if (f.day < from || f.day > to) return false;
    // a filter is a list (is any of) or { not: list } (is none of) — Looker's is / is not (9 Dec 2026)
    for (const [dimId, allowed] of Object.entries(filters)) {
      const d = dimById(dimId);
      if (!d) continue;
      if (Array.isArray(allowed)) { if (allowed.length && !allowed.includes(d.of(f))) return false; }
      else if (allowed?.not?.length && allowed.not.includes(d.of(f))) return false;
    }
    return true;
  });

  const groups = new Map();
  for (const f of rows) {
    const key = dims.map(d => d.of(f)).join(SEP);
    let g = groups.get(key);
    if (!g) { g = { keys: dims.map(d => d.of(f)), ...blank() }; groups.set(key, g); }
    addFact(g, f);
  }

  const total = rows.reduce(addFact, blank());

  const out = [...groups.values()].map(g => ({
    keys: g.keys.map((v, i) => dims[i].label(v)),
    ids: g.keys,                       // what each key is, for telling two of the same name apart
    values: mets.map(m => metricValue(g, m.id)),
  })).sort((a, b) => {
    if (dims[0]?.id === 'day') return a.keys[0] < b.keys[0] ? -1 : 1;
    const i = mets.findIndex(m => m.id === 'imps');
    return i >= 0 ? (b.values[i] - a.values[i]) : 0;
  });

  return {
    ran_at: Date.now(),
    counted_to: countedAt,
    range: { from, to },
    columns: [...dims.map(d => ({ id: d.id, name: d.name, kind: 'dimension' })),
      ...mets.map(m => ({ id: m.id, name: m.name, kind: m.kind, unit: m.unit }))],
    rows: out,
    row_count: out.length,
    totals: mets.map(m => metricValue(total, m.id)),
  };
}

/* THE CSV (UAT S11). A record's name is not its identity — two campaigns may share one — so each
   campaign, deal and advertiser column is followed by its id. And a name is text: one that starts
   with = + - @ (or a tab or a return) is written with a leading quote, so a spreadsheet shows it
   rather than running it. */
const ID_COLUMNS = ['campaign', 'agreement', 'advertiser'];
const asText = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const cell = v => {
  if (v == null) return '';
  const s = String(asText(v));
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function reportCsv(cfg) {
  const r = runReport(cfg);
  const dims = r.columns.filter(c => c.kind === 'dimension');
  const mets = r.columns.filter(c => c.kind !== 'dimension');
  const head = [...dims.flatMap(d => ID_COLUMNS.includes(d.id) ? [d.name, `${d.name} id`] : [d.name]), ...mets.map(m => m.name)];
  const keysOf = row => dims.flatMap((d, i) => ID_COLUMNS.includes(d.id) ? [row.keys[i], row.ids[i]] : [row.keys[i]]);
  const blanks = head.length - mets.length - 1;
  return [
    head.map(cell).join(','),
    ...r.rows.map(row => [...keysOf(row), ...row.values].map(cell).join(',')),
    ['Total', ...Array(blanks).fill(''), ...r.totals].map(cell).join(','),
  ].join('\n');
}

/* ---------- monitoring: campaign level, and it lives with the campaign ---------- */
export function campaignDelivery(id) {
  const c = campaign(id);
  if (!c) return null;
  const rows = facts.filter(f => f.campaign === id);
  const byDay = {};
  for (const d of dayList(c.flight.starts, c.flight.ends < today() ? c.flight.ends : today())) byDay[d] = 0;
  rows.forEach(f => { if (byDay[f.day] != null) byDay[f.day] += f.imps; });
  // the day the counts were taken on is only so far (UAT S5)
  const partDay = dayAt(countedAt);
  const series = Object.entries(byDay).map(([day, imps]) => (day === partDay ? { day, imps, so_far: true } : { day, imps }));

  const delivered = rows.reduce((a, f) => a + f.imps, 0);
  const counts = {
    series, delivered, slot: slotOf(c.format), counted_to: countedAt,
    completes: rows.reduce((a, f) => a + f.completes, 0),
    // null when nothing it ran opens a website — nothing to tap is not "no taps"
    taps: rows.some(f => f.taps != null) ? rows.reduce((a, f) => a + (f.taps || 0), 0) : null,
  };
  if (c.deal_type !== 'impressions' || !c.goal) return { ...counts, pace: null };

  /* What is due by today runs from the first day it could count — a campaign booked today owes nothing
     yet, so it reads `not started`, never `behind`. The goal is spread over the days it can run. */
  const first = onAirFrom(c);
  const total = first > c.flight.ends ? 1 : nDays(first, c.flight.ends);
  const gone = today() < first ? 0
    : Math.min(total, nDays(first, today() < c.flight.ends ? today() : c.flight.ends));
  const expected = Math.round(c.goal * (gone / total));
  const daysLeft = today() > c.flight.ends ? 0 : Math.max(0, nDays(today(), c.flight.ends) - 1);
  const perDay = gone ? delivered / gone : 0;
  /* BEHIND, WITH THE NEXT NUMBER (UAT S4) — arithmetic on counts, nothing projected: what is left over
     the days left, next to what it has averaged on the whole days counted (today is only so far). */
  const whole = series.filter(s => !s.so_far);
  const fromFirst = whole.slice(Math.max(0, whole.findIndex(s => s.imps > 0)));
  const averaged = whole.some(s => s.imps > 0) && fromFirst.length
    ? Math.round(fromFirst.reduce((a, s) => a + s.imps, 0) / fromFirst.length) : null;
  const left = Math.max(0, c.goal - delivered);
  const need = left && today() <= c.flight.ends ? Math.ceil(left / Math.max(1, daysLeft)) : null;
  return {
    ...counts,
    pace: {
      goal: c.goal, expected, days_left: daysLeft,
      need_per_day: need, per_day: averaged,
      pct: +((delivered / c.goal) * 100).toFixed(1),
      state: delivered >= c.goal ? 'complete' : !expected ? 'not started'
        : delivered / expected >= 1.05 ? 'ahead' : delivered / expected <= 0.95 ? 'behind' : 'on track',
      projected: Math.round(delivered + perDay * daysLeft),   // a forecast, and it says so on screen
    },
  };
}

/* CAN THE ZONE CARRY WHAT IS BEING ASKED.

   Everything here is either counted or arithmetic on counts, and each number says which it is:
     · the run-rate is the turns this zone's viewing offered per day, counted (seedViewing above) —
       in the asked seat, properties, kinds of live, daypart, days of the week and countries;
     · what is owed to others is their booked goal minus what they have already had, apportioned
       to the days that overlap this ask;
     · the headroom is the difference.
   When there is no history there is no run-rate, and we say so rather than invent one — the same
   rule the availability panel has always kept. A shortfall never blocks a booking: contention is
   not exclusivity, both campaigns simply run behind and the pacing page says so daily. */
const dateOverlapDays = (a, b) => {
  const from = a.starts > b.starts ? a.starts : b.starts;
  const to = a.ends < b.ends ? a.ends : b.ends;
  return to < from ? 0 : nDays(from, to);
};

export function zoneCapacity({ targeting, flight, goal, exclude_campaign, slot = 'outstream', slots }) {
  const seats = slots?.length ? slots : [slot];
  const t = normaliseTargeting(targeting);
  const props = t.properties.length ? t.properties : PROPERTIES.map(p => p.id);
  // the window a kind of live is bought in — the same reading serve and the clash check make
  const windowOf = st => t.daypart_by[st] || t.daypart || 'all';
  const onDay = d => !t.days.length || t.days.includes(dow(d));

  // counted: the turns this zone's viewing offered IN THIS SEAT, in the asked hours, days and countries
  const rows = viewing.filter(v => seats.includes(v.slot) && t.streams.includes(v.stream) && props.includes(v.property)
    && (windowOf(v.stream) === 'all' || windowOf(v.stream) === v.daypart) && onDay(v.day));
  const offered = v => t.countries.length ? t.countries.reduce((a, k) => a + (v.by_country[k] || 0), 0) : v.opps;
  const history_days = new Set(rows.map(v => v.day)).size;
  const per_day = history_days ? Math.round(rows.reduce((a, v) => a + offered(v), 0) / history_days) : 0;

  // arithmetic: what the overlapping bookings are still owed inside this window
  const others = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    !reservesNothing(c) &&
    c.deal_type === 'impressions' && c.goal && slotsOf(c).some(s => seats.includes(s)) &&
    dateOverlapDays(flight, c.flight) > 0 &&
    zonesOverlap(targeting, c.targeting));
  const detail = others.map(c => {
    const left = Math.max(0, c.goal - (c.delivered || 0));
    const theirDaysLeft = Math.max(1, nDays(today() > c.flight.starts ? today() : c.flight.starts, c.flight.ends));
    const perDayNeed = left / theirDaysLeft;
    const owed = Math.round(Math.min(left, perDayNeed * dateOverlapDays(flight, c.flight)));
    const ag = agreement(c.agreement_id);
    return { campaign_id: c.id, agreement_id: c.agreement_id, name: c.name,
      advertiser: advertiser(ag?.advertiser_id)?.name || '', owed,
      per_day_need: Math.round(perDayNeed), goal: c.goal };
  }).filter(o => o.owed > 0);

  if (!history_days) {
    return { history_days: 0, others: detail,
      committed: detail.reduce((a, o) => a + o.owed, 0), asked: goal || null };
  }

  // the days in the flight it can run on — a weekends-only ask counts its weekends
  const window_days = dayList(flight.starts, flight.ends).filter(onDay).length;
  const supply = per_day * window_days;
  const committed = detail.reduce((a, o) => a + o.owed, 0);
  const free = Math.max(0, supply - committed);
  const asked = goal || null;
  const fit = !asked ? null
    : asked <= free * 0.85 ? 'comfortable'
    : asked <= free ? 'tight'
    : 'short';
  // how long the window would need to be for the ask to fit, at today's free run-rate
  const freePerDay = per_day - detail.reduce((a, o) => a + o.per_day_need, 0);
  const runDays = fit === 'short' && freePerDay > 0 ? Math.ceil(asked / freePerDay) : null;
  // in calendar days: a weekends-only campaign needs a week for every two days it runs
  const days_needed = runDays && t.days.length ? Math.ceil(runDays * 7 / t.days.length) : runDays;

  return { history_days, per_day, window_days, supply, committed, free, asked, fit,
    short_by: fit === 'short' ? asked - free : 0, days_needed, others: detail };
}

/* What will actually play, and where nothing will. Once a campaign holds several creatives with
   different lengths and restrictions, nobody can tell by looking — so the platform says it. */
export function coverage(c) {
  const fmt = formatById(c.format);
  const rows = (c.creatives || []).map(a => ({ ...a, file: campaignCreative(a.creative_id) }))
    .filter(a => a.file);
  const t = normaliseTargeting(c.targeting);
  const props = t.properties.length ? t.properties : PROPERTIES.map(p => p.id);

  const out = { slots: null, properties: [], creatives: rows.length };

  if (fmt?.durations) {
    const have = new Set(rows.map(a => a.file.file?.duration_s).filter(Boolean));
    out.slots = {
      covered: fmt.durations.filter(d => have.has(d)),
      missing: fmt.durations.filter(d => !have.has(d)),
    };
  }
  out.properties = props.map(pid => {
    const n = rows.filter(a => !a.properties.length || a.properties.includes(pid)).length;
    return { id: pid, name: PROPERTIES.find(p => p.id === pid)?.name || pid, count: n };
  });
  return out;
}
const campaignCreative = id => db.creatives.find(x => x.id === id);

/* ---------- saved reports ---------- */
export function saveReport({ id, name, config, by }) {
  if (id) {
    const r = db.reports.find(x => x.id === id);
    if (!r) return null;
    Object.assign(r, { name: name ?? r.name, config: config ?? r.config, updated_at: Date.now() });
    return r;
  }
  const r = { id: nextId('rep'), name: name || 'Untitled report', config, by, created_at: Date.now(), updated_at: Date.now() };
  db.reports.push(r);
  return r;
}
