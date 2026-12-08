/* Reporting is a report engine, not a dashboard.

   You choose rows, columns and filters, run it, and get a table you can save, re-run and export.
   Nobody is served by a screen of someone else's opinions about which five numbers matter.

   Monitoring — is this campaign on track — is a different job and lives on the campaign itself,
   where the object is. Ad Manager splits it the same way, and the split is the point: the thing
   you watch every morning belongs on the thing being watched; the thing you build once and
   re-run belongs here. */

import { db, campaign, agreement, advertiser, creative, addDays, today, nextId, normaliseTargeting } from './store.js';
import { PROPERTIES, PARTNERS, FEEDS, feedsOf } from './inventory.js';
import { byId as formatById, slotOf } from './formats.js';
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

/* Two numbers, both counted. An impression is that the ad was put on screen; a view is that it was
   still there when its booked time ran out. Nothing derived, nothing blended — a rate can be worked
   out from the two by anyone who wants it, and cannot then be argued with. */
export const METRICS = [
  { id: 'imps', name: 'Impressions', kind: 'counted', what: 'The ad was put on screen' },
  { id: 'completes', name: 'Views', kind: 'counted', what: 'It was still there when its time ran out' },
];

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
   them than overlay turns, and spots never draw from the overlay strip's pool (or it from theirs). */
const PREROLL_RANGE = { fast: [6000, 12000], special: [20000, 40000], loop: [4000, 9000] };
const capOf = (feedId, day, stream, slot = 'outstream') => {
  const [lo, hi] = (slot === 'preroll' ? PREROLL_RANGE : CAP_RANGE)[stream] || CAP_RANGE.fast;
  return Math.round(lo + makeRng(hash(slot + feedId + day))() * (hi - lo));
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
  if (cr.archived_at && d >= new Date(cr.archived_at).toISOString().slice(0, 10)) return false;
  if ((a.starts && d < a.starts) || (a.ends && d > a.ends)) return false;
  return true;
}

export function seedDelivery() {
  facts.length = 0;
  const end = today();
  const windowStart = addDays(end, -29);
  const dow = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(d + 'T00:00:00Z').getUTCDay()];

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
    metas.push({ c, feeds, days: new Set(days), first: days[0], base, rng, slot: slotOf(c.format),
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
    const seat = (m, f) => `${m.slot}|${f.id}`;
    for (const m of active) for (const f of m.feeds) {
      if (!capLeft.has(seat(m, f))) capLeft.set(seat(m, f), capOf(f.id, day, f.stream, m.slot));
    }
    for (const m of active) {
      const shape = m.c.pacing === 'front' ? 1.5 - 0.5 * (m.delivered / Math.max(1, m.c.goal || 1)) : 1;
      let want = Math.round(m.base * shape * (0.78 + m.rng() * 0.44));
      m.expected += m.base;
      // its feeds, shuffled by its own dice, drained as far as the day allows
      const order = [...m.feeds].sort(() => m.rng() - 0.5);
      for (const f of order) {
        if (want <= 0) break;
        const room = capLeft.get(seat(m, f)) || 0;
        if (room <= 0) continue;
        const take = Math.min(want, room);
        capLeft.set(seat(m, f), room - take);
        want -= take;
        m.delivered += take;
        // a handful of fact rows per feed-day, split across the partners that carried it
        let left = take;
        const slices = take > 2000 ? 3 : take > 200 ? 2 : 1;
        for (let i = 0; i < slices && left > 0; i++) {
          const part = i === slices - 1 ? left : Math.max(1, Math.round(take * (0.2 + m.rng() * 0.4)));
          const imps = Math.min(part, left);
          left -= imps;
          const holdRate = m.slot === 'preroll' ? (SPOT_VTR[f.stream] || 0.77)
            : Math.max(0.55, (VTR[f.stream] || 0.94) - (m.hold - 10) * 0.011);
          facts.push({
            day, campaign: m.c.id, agreement: m.c.agreement_id, format: m.c.format, slot: m.slot,
            property: f.property, feed: f.id, stream: f.stream,
            partner: pickPartner(m.rng),
            imps,
            completes: Math.round(imps * holdRate * (0.97 + m.rng() * 0.05)),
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
    for (const [dimId, allowed] of Object.entries(filters)) {
      if (!allowed?.length) continue;
      const d = dimById(dimId);
      if (!d) continue;
      if (!allowed.includes(d.of(f))) return false;
    }
    return true;
  });

  const groups = new Map();
  for (const f of rows) {
    const key = dims.map(d => d.of(f)).join(SEP);
    let g = groups.get(key);
    if (!g) { g = { keys: dims.map(d => d.of(f)), imps: 0, completes: 0 }; groups.set(key, g); }
    g.imps += f.imps; g.completes += f.completes;
  }

  const totalImps = rows.reduce((a, f) => a + f.imps, 0);
  const totalCompletes = rows.reduce((a, f) => a + f.completes, 0);

  const value = (g, m) => {
    if (m.id === 'imps') return g.imps;
    if (m.id === 'completes') return g.completes;
    return null;
  };

  const out = [...groups.values()].map(g => ({
    keys: g.keys.map((v, i) => dims[i].label(v)),
    values: mets.map(m => value(g, m)),
  })).sort((a, b) => {
    if (dims[0]?.id === 'day') return a.keys[0] < b.keys[0] ? -1 : 1;
    const i = mets.findIndex(m => m.id === 'imps');
    return i >= 0 ? (b.values[i] - a.values[i]) : 0;
  });

  return {
    ran_at: Date.now(),
    range: { from, to },
    columns: [...dims.map(d => ({ id: d.id, name: d.name, kind: 'dimension' })),
      ...mets.map(m => ({ id: m.id, name: m.name, kind: m.kind, unit: m.unit }))],
    rows: out,
    row_count: out.length,
    totals: mets.map(m => {
      if (m.id === 'imps') return totalImps;
      if (m.id === 'completes') return totalCompletes;
      return null;
    }),
  };
}

export function reportCsv(cfg) {
  const r = runReport(cfg);
  const cell = v => v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v);
  return [
    r.columns.map(c => c.name).join(','),
    ...r.rows.map(row => [...row.keys, ...row.values].map(cell).join(',')),
    ['Total', ...Array(r.columns.filter(c => c.kind === 'dimension').length - 1).fill(''), ...r.totals].map(cell).join(','),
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
  const series = Object.entries(byDay).map(([day, imps]) => ({ day, imps }));

  const delivered = rows.reduce((a, f) => a + f.imps, 0);
  if (c.deal_type !== 'impressions' || !c.goal) return { series, delivered, pace: null };

  /* What is due by today runs from the first day it could count — a campaign booked today owes nothing
     yet, so it reads `not started`, never `behind`. The goal is spread over the days it can run. */
  const first = onAirFrom(c);
  const total = first > c.flight.ends ? 1 : nDays(first, c.flight.ends);
  const gone = today() < first ? 0
    : Math.min(total, nDays(first, today() < c.flight.ends ? today() : c.flight.ends));
  const expected = Math.round(c.goal * (gone / total));
  const daysLeft = today() > c.flight.ends ? 0 : Math.max(0, nDays(today(), c.flight.ends) - 1);
  const perDay = gone ? delivered / gone : 0;
  return {
    series, delivered,
    pace: {
      goal: c.goal, expected, days_left: daysLeft,
      pct: +((delivered / c.goal) * 100).toFixed(1),
      state: delivered >= c.goal ? 'complete' : !expected ? 'not started'
        : delivered / expected >= 1.05 ? 'ahead' : delivered / expected <= 0.95 ? 'behind' : 'on track',
      projected: Math.round(delivered + perDay * daysLeft),   // a forecast, and it says so on screen
    },
  };
}

/* CAN THE ZONE CARRY WHAT IS BEING ASKED.

   Everything here is either counted or arithmetic on counts, and each number says which it is:
     · the run-rate is what this zone actually delivered per day, from the fact book;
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

export function zoneCapacity({ targeting, flight, goal, exclude_campaign, slot = 'outstream' }) {
  const t = normaliseTargeting(targeting);
  const props = t.properties.length ? t.properties : PROPERTIES.map(p => p.id);
  const since = addDays(today(), -13);

  // measured: what this zone has been carrying IN THIS SEAT, per day it actually carried anything
  const rows = facts.filter(f => f.day >= since && (f.slot || 'outstream') === slot
    && t.streams.includes(f.stream) && props.includes(f.property));
  const history_days = new Set(rows.map(f => f.day)).size;
  const per_day = history_days ? Math.round(rows.reduce((a, f) => a + f.imps, 0) / history_days) : 0;

  // arithmetic: what the overlapping bookings are still owed inside this window
  const others = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    c.status !== 'cancelled' && c.status !== 'draft' &&
    c.deal_type === 'impressions' && c.goal && slotOf(c.format) === slot &&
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

  const window_days = nDays(flight.starts, flight.ends);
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
  const days_needed = fit === 'short' && freePerDay > 0 ? Math.ceil(asked / freePerDay) : null;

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
