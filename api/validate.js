/* ═════ validate.js — what the server accepts, checked once at the edge. ═════

   8 Dec 2026 (UAT P6): the console's own screens can't send most of what is refused here, but any
   other client can, and the server is the last line. One bad date once took down the Campaigns room
   for everyone; a goal of 1e400 made every ask in its zone "short"; streams `[]` quietly became all
   three. So every value a write stores is checked here first, and every refusal names what it found
   next to what it allows (principle 3) — never trimmed, never defaulted behind the sender's back.

   Each check returns null when the value is fine, or [code, hint, extra] for `bad()` to send.     */

import { PROPERTIES, OVERLAY_PLATFORMS, STREAMS, DAYPARTS, countryList } from './inventory.js';

/* What a refusal found, in words: a string in quotes, anything else as written — and an absent or
   empty value as "nothing", never the machine's undefined (8 Dec 2026, UAT polish). */
export const shown = v => (v == null || v === '' ? 'nothing' : typeof v === 'string' ? `“${v}”` : JSON.stringify(v));

/* An ad type inside a sentence (8 Dec 2026, UAT polish): lower case like any common noun — except
   the L-band, whose L is its shape — and, opening a sentence, with its article.
   typeWord('Banner') → banner · typeWord('L-band') → L-band · aType('L-band') → An L-band */
export const typeWord = name => String(name || '').replace(/^(?!L-)\w/, ch => ch.toLowerCase());
export const aType = name => `${/^[aeiou]|^l-/i.test(name || '') ? 'An' : 'A'} ${typeWord(name)}`;

/* "19 Dec" — a refusal reads a day the way every screen does; ISO stays on the wire */
export const dayWords = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/* A day is YYYY-MM-DD and has to exist: 2026-02-30 and "banana" are not days. */
export const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export function dayRefusal(v, what) {
  return isDay(v) ? null : ['DATE_INVALID', `${what} must be a date like 2026-12-24 — found ${shown(v)}`, { field: what, found: v }];
}

/* A goal is a whole number of impressions, more than nothing and under a ceiling no live stream
   could carry in a flight — 100 crore. A string of digits is read as the number it spells. */
export const GOAL_CEILING = 1_000_000_000;
export function goalOf(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN;
  if (n === Infinity) return [null, ['GOAL_TOO_LARGE', 'The goal can be at most 100 crore — found a number too large to store', { found: String(v), max: GOAL_CEILING }]];
  if (!Number.isInteger(n) || n <= 0) return [null, ['GOAL_INVALID', `The goal is a whole number of impressions above 0 — found ${shown(v)}`, { found: v }]];
  if (n > GOAL_CEILING) return [null, ['GOAL_TOO_LARGE', `The goal can be at most 100 crore — found ${n.toLocaleString('en-IN')}`, { found: v, max: GOAL_CEILING }]];
  return [n, null];
}

/* An amount in rupees: a number (or digits), 0 or more, finite. */
export function rupeesOf(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0) return [null, ['VALUE_INVALID', `The value is an amount in rupees, 0 or more — found ${shown(v)}`, { found: v }]];
  return [n, null];
}

/* Text a person types: a string (a number is read as its digits), trimmed and capped. */
/* TOO LONG IS REFUSED, NEVER CUT (8 Dec 2026, UAT S15). The server used to trim a campaign name to 80
   and a creative's to 60 without a word, so what was saved was not what was typed. Each record's words
   have a limit; one over it is refused naming the field, the length found and the most allowed, and
   the console's fields count down to the same limits. `textOf` still trims and caps — it is only ever
   handed text that has been through this check first. */
export const LIMITS = {
  campaign: { name: 80, note: 600 },
  creative: { name: 60, notes: 600 },
  deal: { name: 120, agency: 80, po_number: 80, contact_name: 80, contact: 120, payment_terms: 80 },
  advertiser: { name: 80 },
  report: { name: 120 },
};
const FIELD_WORDS = { name: 'The name', note: 'The note', notes: 'The note', agency: 'The agency',
  po_number: 'The PO number', contact_name: 'The contact', contact: 'The email', payment_terms: 'The payment terms' };
export function lengthRefusal(b, limits) {
  for (const [field, max] of Object.entries(limits)) {
    const v = b?.[field];
    if (typeof v !== 'string') continue;
    const n = [...v.trim()].length;
    if (n > max) return ['TEXT_TOO_LONG', `${FIELD_WORDS[field] || field} is ${n} characters — ${max} at most`, { field, found: n, max }];
  }
  return null;
}

export const textOf = (v, max = 200) => (v == null ? '' : typeof v === 'string' || typeof v === 'number' ? String(v) : '').trim().slice(0, max);

const STREAM_IDS = STREAMS.map(s => s.id);
const PROPERTY_IDS = PROPERTIES.map(p => p.id);
const DAYPART_IDS = DAYPARTS.map(d => d.id);
const DAY_IDS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function unknownIn(list, allowed, code, noun) {
  if (list === undefined) return null;
  if (!Array.isArray(list)) return [code, `${noun} must be a list — found ${shown(list)}`, { found: list }];
  const x = list.find(v => !allowed.includes(v));
  return x === undefined ? null : [code, `${shown(x)} is not a ${noun.replace(/s$/, '')} we sell — one of ${allowed.join(', ')}`, { found: x, allowed }];
}

/* Targeting as it arrives on a booking or an edit — before normaliseTargeting folds it. Streams that
   are missing mean all three (the documented default); streams that are EMPTY are a mistake, and a
   kind we do not sell (on-demand) is refused rather than turned into the three we do. Principle 4:
   Special Live never carries a daypart — an event airs when it airs. */
export function targetingRefusal(t) {
  if (t === undefined) return null;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return ['TARGETING_INVALID', `Targeting must be an object — found ${shown(t)}`];
  if (t.streams !== undefined) {
    if (Array.isArray(t.streams) && !t.streams.length) return ['STREAM_REQUIRED', 'Choose the streams — FAST, Special Live or Live Streams'];
    const bad = unknownIn(t.streams, STREAM_IDS, 'STREAM_UNKNOWN', 'streams');
    if (bad) return bad;
  }
  return unknownIn(t.properties, PROPERTY_IDS, 'PROPERTY_UNKNOWN', 'properties')
    || unknownIn(t.countries, countryList(), 'COUNTRY_UNKNOWN', 'countries')
    || unknownIn(t.days, DAY_IDS, 'DAY_UNKNOWN', 'days')
    || (t.daypart !== undefined && !DAYPART_IDS.includes(t.daypart)
      ? ['DAYPART_UNKNOWN', `${shown(t.daypart)} is not a daypart — one of ${DAYPART_IDS.join(', ')}`, { found: t.daypart, allowed: DAYPART_IDS }] : null)
    || daypartByRefusal(t.daypart_by)
    || specialDaypartRefusal(t);
}

function daypartByRefusal(by) {
  if (by === undefined) return null;
  if (!by || typeof by !== 'object' || Array.isArray(by)) return ['DAYPART_UNKNOWN', `daypart_by must map a kind of viewing to a daypart — found ${shown(by)}`];
  for (const [k, v] of Object.entries(by)) {
    if (!STREAM_IDS.includes(k)) return ['STREAM_UNKNOWN', `${shown(k)} is not a kind of viewing — one of ${STREAM_IDS.join(', ')}`, { found: k, allowed: STREAM_IDS }];
    if (!DAYPART_IDS.includes(v)) return ['DAYPART_UNKNOWN', `${shown(v)} is not a daypart — one of ${DAYPART_IDS.join(', ')}`, { found: v, allowed: DAYPART_IDS }];
  }
  return null;
}

function specialDaypartRefusal(t) {
  const streams = Array.isArray(t.streams) ? t.streams : STREAM_IDS;
  if (!streams.includes('special')) return null;
  const dp = t.daypart_by?.special || t.daypart || 'all';
  return dp === 'all' ? null : ['DAYPART_NOT_ON_SPECIAL',
    `Special Live has no daypart — an event airs when it airs. Found ${shown(dp)} on Special Live`, { found: dp }];
}

/* The flight a booking or an edit sends: both days present and real, in order. */
export function flightRefusal(f) {
  if (!f || typeof f !== 'object') return ['DATES_REQUIRED', `A flight is a start and an end date — found ${shown(f)}`];
  return dayRefusal(f.starts, 'The start') || dayRefusal(f.ends, 'The end')
    || (f.ends < f.starts ? ['DATES_BACKWARDS', `The flight ends ${dayWords(f.ends)}, before it starts ${dayWords(f.starts)}`] : null);
}

/* A creative's own settings on a campaign — where and when that one file may play. Known platforms
   and properties only, inside the campaign's own properties, and a window that runs forwards and
   meets the flight; a restriction nothing can satisfy would book a campaign that reads Live and
   never serves (UAT P5). */
export function attachmentRefusal(list, { targeting, flight }) {
  if (!Array.isArray(list)) return null;
  const props = targeting?.properties?.length ? targeting.properties : PROPERTY_IDS;
  for (const a of list) {
    const bad = unknownIn(a.platforms, OVERLAY_PLATFORMS, 'ATTACHMENT_INVALID', 'platforms')
      || unknownIn(a.properties, PROPERTY_IDS, 'ATTACHMENT_INVALID', 'properties');
    if (bad) return bad;
    if (a.properties?.length && !a.properties.some(p => props.includes(p))) {
      return ['ATTACHMENT_INVALID', `${a.creative_id} is limited to ${a.properties.join(', ')}, which this campaign doesn’t run on — it runs on ${props.join(', ')}`,
        { creative_id: a.creative_id, found: a.properties, allowed: props }];
    }
    for (const k of ['starts', 'ends']) {
      if (a[k] != null && a[k] !== '' && !isDay(a[k])) return ['ATTACHMENT_INVALID', `${a.creative_id}: its ${k === 'starts' ? 'start' : 'end'} must be a date like 2026-12-24 — found ${shown(a[k])}`, { creative_id: a.creative_id, found: a[k] }];
    }
    if (a.starts && a.ends && a.ends < a.starts) return ['ATTACHMENT_INVALID', `${a.creative_id} ends ${a.ends}, before it starts ${a.starts}`, { creative_id: a.creative_id }];
    if (flight && ((a.starts && a.starts > flight.ends) || (a.ends && a.ends < flight.starts))) {
      return ['ATTACHMENT_INVALID', `${a.creative_id} runs ${a.starts || flight.starts} – ${a.ends || flight.ends}, outside the flight ${flight.starts} – ${flight.ends}`,
        { creative_id: a.creative_id, found: { starts: a.starts, ends: a.ends }, flight }];
    }
  }
  return null;
}

/* Where a player may fetch a file Slike made: our own path, or https. Nothing else ever reaches a
   player — `javascript:` and plain http included. */
export const safeMediaUrl = u => typeof u === 'string' && (/^https:\/\/[^\s]+$/i.test(u) || /^\/[^/\s][^\s]*$/.test(u));
