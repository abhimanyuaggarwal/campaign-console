/* ═════ book.js — the Campaigns room: every campaign on every deal, where it stands, and what needs ad-ops. ═════

   Ad-ops is the only user of this console (30 Nov 2026), and their day starts with one question:
   which campaigns need me? This file answers it for every campaign at once, from the same records
   and the same counted delivery the campaign page reads — so the room and the page can never
   disagree.

   PHASE is where a campaign is in its life, from its status and its dates:
     draft     saved, holds nothing            paused    stopped by a person
     upcoming  booked, first day still ahead   live      booked and in its flight
     ended     past its last day, its goal reached, ended early, or cancelled with its deal

   ATTENTION is at most one thing, the worst first. Every one is a fact about the records or
   arithmetic on counted delivery — nothing estimated (CLAUDE.md principle 1):
     no_creative          booked, and nothing attached can play — named before the first day
     not_placed           booked, and no player on its properties carries its line
     creative_processing  every creative it holds is still with Slike
     paused               paused while it still owes impressions in a flight not yet over — a pause
                          is somebody's choice, but the goal does not pause with it (UAT S6)
     behind               counted delivery at or under 95% of goal × the share of the flight gone
                          (the campaign page's own pace arithmetic, reporting.campaignDelivery)
     oversold             what it is still owed is more than its zone's counted viewing leaves free
                          after what the others in it are owed — the fit card's own arithmetic
                          (reporting.zoneCapacity), run for the rest of its flight (UAT S7). No
                          counted viewing, no flag: never a guess
     runs_out             every creative that can play ends before the flight does
     ended_short          ended under its goal — the impressions owed (an outcome, not a to-do)
   Drafts carry none (a draft holds nothing yet), and neither does a campaign somebody stopped (ended
   early, or cancelled with its deal). */

import { db, today, agreement, advertiser, creative, surfacesOf, STOPPED } from './store.js';
import { slotOf } from './formats.js';
import { campaignDelivery, nDays, zoneCapacity } from './reporting.js';
import { PROPERTIES } from './inventory.js';

export const ATTENTION_ORDER = ['no_creative', 'not_placed', 'creative_processing', 'paused', 'behind', 'oversold',
  'runs_out', 'ended_short'];

// a paused campaign whose flight has run out has ended — the pause does not keep it in Live
export function phaseOf(c, on = today()) {
  if (c.status === 'draft') return 'draft';
  if (c.status === 'complete' || STOPPED.includes(c.status) || c.flight.ends < on) return 'ended';
  if (c.status === 'paused') return 'paused';
  if (c.flight.starts > on) return 'upcoming';
  return 'live';
}

// the last day any playable creative can air — null while one of them runs open-ended
function lastPlayableDay(c) {
  const ready = (c.creatives || []).map(a => creative(a.creative_id)).filter(x => x && x.status === 'ready');
  if (!ready.length || ready.some(x => !x.ends_on)) return null;
  return { day: ready.map(x => x.ends_on).sort().pop(), count: ready.length };
}

const propertyName = id => PROPERTIES.find(p => p.id === id)?.name || id;

// what is still owed fits in what the zone's counted viewing leaves free, from today to its last day
function oversold(c, on) {
  if (c.deal_type !== 'impressions' || !c.goal) return null;
  const owed = c.goal - c.delivered;
  if (owed <= 0) return null;
  const z = zoneCapacity({ targeting: c.targeting, slot: slotOf(c.format), goal: owed, exclude_campaign: c.id,
    flight: { starts: c.flight.starts > on ? c.flight.starts : on, ends: c.flight.ends } });
  return z.fit === 'short' ? { kind: 'oversold', owed, free: z.free, history_days: z.history_days } : null;
}

function attentionOf(c, phase, pace, flightPct, on) {
  if (phase === 'draft' || STOPPED.includes(c.status)) return null;
  if (phase === 'paused') {
    const owed = c.deal_type === 'impressions' && c.goal ? c.goal - c.delivered : 0;
    return owed > 0 ? { kind: 'paused', owed, paused_at: c.paused_at } : null;
  }
  if (phase === 'ended') {
    return c.deal_type === 'impressions' && c.goal && c.delivered < c.goal
      ? { kind: 'ended_short', owed: c.goal - c.delivered } : null;
  }
  if (c.status === 'no creative') return { kind: 'no_creative', starts: phase === 'upcoming' ? c.flight.starts : null };
  if (c.status === 'not placed') {
    const slot = slotOf(c.format);
    const props = [...new Set(surfacesOf(c.targeting, slot).off.map(s => s.property))].map(propertyName);
    return { kind: 'not_placed', properties: props, slot };
  }
  if (c.status === 'creative processing') return { kind: 'creative_processing' };
  if (phase === 'live' && pace?.state === 'behind') {
    return { kind: 'behind', delivered_pct: Math.round((c.delivered / c.goal) * 100), flight_pct: flightPct,
      need_per_day: pace.need_per_day, per_day: pace.per_day };
  }
  const short = oversold(c, on);
  if (short) return short;
  const last = lastPlayableDay(c);
  if (last && last.day < c.flight.ends) {
    return { kind: 'runs_out', creative_ends: last.day, flight_ends: c.flight.ends, creatives: last.count };
  }
  return null;
}

export function bookRow(c, on = today()) {
  const ag = agreement(c.agreement_id);
  const adv = advertiser(ag?.advertiser_id);
  const phase = phaseOf(c, on);
  const d = campaignDelivery(c.id);
  const pace = d?.pace || null;
  const total = nDays(c.flight.starts, c.flight.ends);
  const gone = on < c.flight.starts ? 0 : Math.min(total, nDays(c.flight.starts, on < c.flight.ends ? on : c.flight.ends));
  const flightPct = Math.round((gone / total) * 100);
  const pausedAt = phase === 'paused'
    ? [...(c.history || [])].reverse().find(h => h.changes?.includes('Paused'))?.at || null : null;
  const row = {
    id: c.id, name: c.name, agreement_id: c.agreement_id, deal: ag?.name || '',
    advertiser_id: adv?.id || null, advertiser: adv?.name || '',
    format: c.format, deal_type: c.deal_type, goal: c.goal || null,
    delivered: d ? d.delivered : (c.delivered || 0),
    expected: pace && pace.expected ? pace.expected : null,
    pace: pace ? pace.state : null,
    flight: { ...c.flight }, flight_pct: flightPct,
    days_left: on > c.flight.ends ? 0 : Math.max(0, nDays(on, c.flight.ends) - 1),
    starts_in: c.flight.starts > on ? nDays(on, c.flight.starts) - 1 : 0,
    status: c.status, phase, paused_at: pausedAt,
    creatives: (c.creatives || []).length,   // attached, playable or not — "Attach" or "Add to rotation"
  };
  row.attention = attentionOf({ ...c, delivered: row.delivered, paused_at: pausedAt }, phase, pace, flightPct, on);
  return row;
}

export const theBook = (on = today()) => db.campaigns.map(c => bookRow(c, on));
