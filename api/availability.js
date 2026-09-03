/* Can we promise this?

   Exclusivity against exclusivity is a real clash and phase one refuses it outright.
   Everything else is contention: nobody owns anything, so the only question is whether
   enough is left over. Those are different answers and the seller sees which one they got. */

import { db, campaignsOf, agreement, advertiser, addDays, today,
  normaliseTargeting } from './store.js';
import { PROPERTIES } from './inventory.js';
import { EXPOSURE_DIALS } from './formats.js';

/* Geometry is a property of the SCREEN, not of a deal. Three advertisers each choosing a different
   corner would make the same channel behave differently every eight minutes, so the first campaign
   booked into a zone settles it and everyone after inherits — visible, with the reason, never
   silently. Timing and behaviour stay free: when an ad shows creates no visual inconsistency.
   Held per FORMAT, because an L-band's corner means nothing to a banner. */
const WHERE = EXPOSURE_DIALS.filter(d => d.group === 'where').map(d => d.id);
export const geometryOf = e => Object.fromEntries(WHERE.filter(k => e?.[k] !== undefined).map(k => [k, e[k]]));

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
  const branchClear = shared.some(stream => {
    const d1 = eff(t1, stream), d2 = eff(t2, stream);
    if (d1 !== 'all' && d2 !== 'all' && d1 !== d2) return false;
    if (stream === 'special') {
      return !(t1.special.events.length && t2.special.events.length)
        || dimOverlap(t1.special.events, t2.special.events, []);
    }
    if (stream === 'loop') {
      return !(t1.loop.loops.length && t2.loop.loops.length)
        || dimOverlap(t1.loop.loops, t2.loop.loops, []);
    }
    // FAST: property-level unless BOTH named their channels — then disjoint lists can coexist
    return !(t1.fast.channels.length && t2.fast.channels.length)
      || dimOverlap(t1.fast.channels, t2.fast.channels, []);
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

// Two campaigns only collide if they want the same moment as well as the same inventory.
// "Same moment" is asked per playback type, because a break means something different in each.
/* Only one overlay can be on screen at once, so two campaigns of the same placement in the same
   zone are genuinely competing for the same moment. Different placements — an L-band and a banner —
   never share a screen either, but they take turns rather than clash, so they are not a conflict. */
const momentsOverlap = (a, b) => !a.placement || !b.placement || a.placement === b.placement;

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

export function sharingTheStrip({ targeting, flight, exclude_campaign, exposure, deal_type }) {
  const others = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    c.status !== 'cancelled' && c.status !== 'draft' &&
    c.exposure &&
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

  // the order a contested turn would be settled in, as it stands today
  const queue = [...others.map(c => ({ who: label(c).advertiser, pace: paceRatio(c), mine: false })),
    { who: 'This campaign', pace: deal_type === 'exclusivity' ? -1 : 1, mine: true }]
    .sort((a, b) => a.pace - b.pace);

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
  const mine = { placement };
  // exclusivity keeps other advertisers out; it does not lock a client out of the zone they bought
  const ownAdvertiser = c => advertiser_id && agreement(c.agreement_id)?.advertiser_id === advertiser_id;
  /* Everyone in the zone at the same time, WHATEVER they are — exclusivity is a promise about the
     zone, not about one format. A rival's banner during "their" cricket evening reads as a broken
     promise, so it is one. Placement only matters further down, for geometry. */
  const zone = db.campaigns.filter(c =>
    c.id !== exclude_campaign &&
    c.status !== 'cancelled' && c.status !== 'draft' &&   // a draft reserves no inventory
    dateOverlap(flight, c.flight) &&
    zonesOverlap(targeting, c.targeting));

  const exclusives = zone.filter(c => c.deal_type === 'exclusivity');

  // whoever got here first fixed how this format sits on this screen — same placement only,
  // because an L-band's corner means nothing to a banner
  const settler = zone.filter(c => momentsOverlap(mine, { placement: c.placement }))
    .sort((a, b) => a.created_at - b.created_at)[0];
  const geometry = settler
    ? { locked_by: label(settler), since: settler.created_at, values: geometryOf(settler.exposure) }
    : null;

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
      return {
        events: t.special.events, loops: t.loop.loops, channels: t.fast.channels,
        properties: t.properties, daypart: t.daypart, placement: c.placement,
      };
    };
    return {
      verdict: 'blocked',
      blockers: stoppers.map(c => ({ ...label(c), owns: c.owns || 'this zone',
        until: c.flight.ends, scope: scopeOf(c) })),
      moment: placement || null,
      geometry,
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
  return { verdict: 'clear', blockers: [], moment: placement || null, geometry };
}
