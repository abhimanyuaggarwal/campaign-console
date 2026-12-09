/* Can we promise this?

   Exclusivity against exclusivity is a real clash and phase one refuses it outright.
   Everything else is contention: nobody owns anything, so the only question is whether
   enough is left over. Those are different answers and the seller sees which one they got. */

import { db, campaignsOf, agreement, advertiser, addDays, today,
  normaliseTargeting, reservesNothing } from './store.js';
import { PROPERTIES } from './inventory.js';
/* Where an overlay sits is the player's layout (1 Nov 2026, user call) — one per format, drawn by
   the player, never settled per zone and never sold. Timing stays the campaign's. */

const ALL = {
  properties: PROPERTIES.map(p => p.id),
  streams: ['fast', 'special', 'loop'],
};

// An empty list means "all of it", so two lists overlap unless both are set and disjoint.
const dimOverlap = (a, b, all) => {
  const x = a?.length ? a : all, y = b?.length ? b : all;
  return x.some(v => y.includes(v));
};

const daysOverlap = (a, b) => {
  if (!a?.length || !b?.length) return true;
  return a.some(d => b.includes(d));
};

const dateOverlap = (a, b) => !(a.ends < b.starts || b.ends < a.starts);

export function zonesOverlap(a, b) {
  const t1 = normaliseTargeting(a), t2 = normaliseTargeting(b);
  if (!dimOverlap(t1.properties, t2.properties, ALL.properties)) return false;
  const shared = t1.streams.filter(s => t2.streams.includes(s));
  if (!shared.length) return false;
  // each branch is only compared where both campaigns actually run — the daypart too, because
  // "evening on FAST" and "mornings on FAST" are different zones even on the same property
  const eff = (t, st) => t.daypart_by?.[st] || t.daypart || 'all';
  // nothing is bought by name (1 Nov 2026): a kind on a property is the whole of that kind
  const branchClear = shared.some(stream => {
    const d1 = eff(t1, stream), d2 = eff(t2, stream);
    return d1 === 'all' || d2 === 'all' || d1 === d2;
  });
  if (!branchClear) return false;
  if (t1.countries.length && t2.countries.length && !dimOverlap(t1.countries, t2.countries, [])) return false;
  if (!daysOverlap(t1.days, t2.days)) return false;
  return true;
}

const label = c => {
  const ag = agreement(c.agreement_id);
  const adv = ag ? advertiser(ag.advertiser_id) : null;
  return { campaign_id: c.id, agreement_id: c.agreement_id, name: c.name,
    agreement: ag?.name || '', advertiser: adv?.name || '' };
};

const nDays = (a, b) => Math.max(1, Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5) + 1);

/* WHO ELSE IS ON THE STRIP.

   Only one overlay is ever on screen at once, so every overlay campaign running in the same zone at
   the same time is queueing for the same seconds — an L-band, a banner and a ticker all compete,
   whatever they are. Each campaign asks for the strip `hold ÷ gap` of the time; add those up and you
   have how hard the strip is being asked for. That is arithmetic on settings we enforce, not a
   forecast, so it can be said out loud to a client.

   Past roughly a third, campaigns routinely find the strip busy when their turn comes and slip to
   the next one — which is the moment a seller needs to know, not the moment it is already sold. */
const CROWDED = 0.34;

/* WHO TAKES A CONTESTED TURN.

   Two campaigns want the strip at the same moment; only one can have it. The order is deliberately
   NOT a knob a seller can set — give people a priority field and every campaign is priority one.
   It falls out of what was already sold:

     1. exclusivity goes first, because that is what the word means;
     2. then whoever is furthest behind what they were promised, measured against the flight curve;
     3. ties go to whoever has waited longest, so nothing starves.

   Step 2 is arithmetic on counts we measured, so it self-corrects: a campaign that gets bumped falls
   behind, which is exactly what moves it up the order next time. */
export function paceRatio(c) {
  if (c.deal_type === 'exclusivity') return -1;             // always first
  if (!c.goal) return 1;
  const total = nDays(c.flight.starts, c.flight.ends);
  const gone = today() < c.flight.starts ? 0
    : Math.min(total, nDays(c.flight.starts, today() < c.flight.ends ? today() : c.flight.ends));
  const expected = c.goal * (gone / total);
  return expected > 0 ? (c.delivered || 0) / expected : 1;
}

/* What a campaign is still owed per day it has left, from `day` — the weight its contested turns are
   shared by (serve.js, 8 Dec 2026). Arithmetic on its goal and its counted delivery. */
const daysFrom = (day, ends) => Math.max(1, Math.round((Date.parse(ends + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / 864e5) + 1);
export const owedPerDay = (c, day = today()) => (c.goal ? Math.max(0, c.goal - (c.delivered || 0)) / daysFrom(day, c.flight.ends) : 0);

export function sharingTheStrip({ targeting, flight, exclude_campaign, exposure, deal_type, goal }) {
  const others = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    !reservesNothing(c) &&
    c.exposure && c.exposure.hold_s &&   // an overlay's clock; a spot has none to share the strip with
    dateOverlap(flight, c.flight) &&
    zonesOverlap(targeting, c.targeting));

  const shareOf = e => (e?.hold_s && e?.gap_s) ? e.hold_s / e.gap_s : 0;
  const mine = shareOf(exposure);
  const list = others.map(c => ({
    ...label(c), placement: c.placement,
    hold_s: c.exposure.hold_s, gap_s: c.exposure.gap_s,
    share: Math.round(shareOf(c.exposure) * 1000) / 10,
  })).sort((a, b) => b.share - a.share);

  const combined = mine + others.reduce((t, c) => t + shareOf(c.exposure), 0);

  /* How a contested turn would be shared, as it stands on the first day both run: an exclusive takes
     them all; otherwise each campaign's part is what it is still owed per day left (serve.js). */
  const from = flight.starts > today() ? flight.starts : today();
  const mineOwed = deal_type === 'exclusivity' ? 0 : (Number(goal) || 0) / daysFrom(from, flight.ends);
  const parts = [...others.map(c => ({ who: label(c).advertiser, owed: owedPerDay(c, from),
    first: c.deal_type === 'exclusivity', mine: false })),
    { who: 'This campaign', owed: mineOwed, first: deal_type === 'exclusivity', mine: true }];
  const total = parts.reduce((t, p) => t + p.owed, 0);
  const queue = parts.map(p => ({ who: p.who, mine: p.mine, first: p.first,
    pct: p.first ? 100 : total > 0 ? Math.round((p.owed / total) * 100) : null }))
    .sort((a, b) => (b.first - a.first) || ((b.pct ?? 0) - (a.pct ?? 0)));

  return {
    others: list,
    mine: Math.round(mine * 1000) / 10,
    combined: Math.round(combined * 1000) / 10,
    crowded: combined > CROWDED,
    ceiling: Math.round(CROWDED * 100),
    queue,
  };
}

export function checkAvailability({ targeting, flight, deal_type, goal, exclude_campaign, placement, advertiser_id }) {
  // exclusivity keeps other advertisers out; it does not lock a client out of the zone they bought
  const ownAdvertiser = c => advertiser_id && agreement(c.agreement_id)?.advertiser_id === advertiser_id;
  /* Everyone in the zone at the same time, WHATEVER they are — exclusivity is a promise about the
     zone, not about one format. A rival's banner during "their" cricket evening reads as a broken
     promise, so it is one. Placement only matters further down, for geometry. */
  const zone = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    !reservesNothing(c) &&                    // a draft or a stopped campaign reserves no inventory
    dateOverlap(flight, c.flight) &&
    zonesOverlap(targeting, c.targeting));

  const exclusives = zone.filter(c => c.deal_type === 'exclusivity');

  /* Exclusivity has to actually exclude, in both directions, or the word is a lie printed on a
     client's campaign. Two ways in:
       · someone already owns this zone — nobody else may run here, whatever they are buying;
       · someone else is already running here — we cannot then promise anyone exclusivity over it.
     Neither can be overridden. Two ordinary impressions campaigns are not a clash at all: only one
     overlay is on screen at a time, so they take turns, and the sharing panel shows what that costs. */
  const stoppers = (deal_type === 'exclusivity' ? zone : exclusives).filter(c => !ownAdvertiser(c));
  if (stoppers.length) {
    const blocker = stoppers.slice().sort((a, b) => (a.flight.ends < b.flight.ends ? 1 : -1))[0];
    const owned = deal_type !== 'exclusivity';
    /* The clash, structured — so the console can say it short and offer the way around it,
       instead of printing the ownership sentence into a sidebar. */
    const scopeOf = c => {
      const t = normaliseTargeting(c.targeting);
      return { properties: t.properties, streams: t.streams, daypart: t.daypart, placement: c.placement };
    };
    return {
      verdict: 'blocked',
      blockers: stoppers.map(c => ({ ...label(c), owns: c.owns || 'this zone',
        until: c.flight.ends, scope: scopeOf(c) })),
      moment: placement || null,
      free_from: addDays(blocker.flight.ends, 1),
      message: owned
        ? `${label(blocker).advertiser} has exclusivity here until ${blocker.flight.ends}.`
        : stoppers.length === 1 && exclusives.length
          ? `${label(blocker).advertiser} owns this zone until ${blocker.flight.ends}.`
          : `${stoppers.length} campaign${stoppers.length > 1 ? 's are' : ' is'} already booked here — `
            + `exclusivity cannot be promised over inventory that is already sold. Free from ${addDays(blocker.flight.ends, 1)}.`,
    };
  }

  /* Nothing else is a clash. There is no "free to promise" figure here, and there deliberately is
     not one: we have never measured how many overlay opportunities a zone produces, so any number we
     printed would be invented and would read as counted. What IS true — who else is booked here, and
     what that costs the strip — comes back in `sharing`. */
  return { verdict: 'clear', blockers: [], moment: placement || null };
}
