/* What a campaign owns, written from the rules that are actually enforced.

   This replaces a free-text box a seller used to fill in. That box could say "the first ad in
   every break" while the platform enforced something else entirely — a promise printed on the
   client's campaign that nothing in the system was keeping. */

import { PROPERTIES, STREAMS, DAYPARTS } from './inventory.js';
import { placementById, BREAKS } from './formats.js';

const nameOf = (list, id) => list.find(x => x.id === id)?.name || id;
const names = (list, ids) => (ids || []).map(i => nameOf(list, i));

function joinWords(arr, empty = '') {
  if (!arr.length) return empty;
  if (arr.length === 1) return arr[0];
  if (arr.length > 4) return `${arr.length} of them`;
  return `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`;
}

const STREAM_WORD = { fast: 'FAST streams', special: 'special live', loop: 'live streams' };

/* Both formats run over playing content, so what shows is settled by the format alone. What used to
   be a paragraph about breaks is now a sentence about the clock. */
function whatShows(c) {
  const pl = placementById(c.placement);
  if (pl?.id === 'preroll') {
    // the breaks it took, on the stream's own markers (9 Dec 2026): "before the stream, at its break markers and when the event ends"
    const took = BREAKS.filter(b => b.dial && c.exposure?.[b.dial]).map(b => b.id === 'midroll' ? 'at its break markers' : 'when the event ends');
    return `The video spot, ${joinWords(['before the stream', ...took])}`;
  }
  return { around: 'The L-band', over: 'The banner', crawl: 'The ticker' }[pl?.id] || 'The ad';
}

/* The schedule, read back as a client would hear it in a call. */
/* "every 8 minutes" reads better than "every 480 seconds"; the stored value is seconds either way. */
export const everyWords = s => s % 60 === 0
  ? `${s / 60} minute${s === 60 ? '' : 's'}`
  : s > 60 ? `${Math.floor(s / 60)} minutes ${s % 60} seconds` : `${s} seconds`;

function howOften(e) {
  if (!e || e.hold_s == null) return '';   // a spot's schedule has no clock
  const move = e.motion ? `, ${e.motion === 'flip' ? 'holding and flipping' : 'sliding across'}` : '';
  const first = e.first_at_s ? `first at ${everyWords(e.first_at_s)}, then ` : '';
  return `${first}showing for ${e.hold_s} seconds every ${everyWords(e.gap_s)}${move}`;
}

function whereItRuns(t = {}) {
  const bits = [];
  bits.push(t.properties?.length ? joinWords(names(PROPERTIES, t.properties)) : 'all our properties');
  return bits.join(', ');
}

export function describeCampaign(c) {
  const t = c.targeting || {};
  let head = whatShows(c);
  const streams = t.streams || [];
  if (streams.length && streams.length < STREAMS.length) {
    head += ` on ${joinWords(streams.map(x => STREAM_WORD[x] || x))}`;
  }
  const parts = [`${head}, on ${whereItRuns(t)}`];
  if (t.countries?.length) parts.push(`to viewers in ${joinWords(t.countries)}`);
  const dpWord = id => {
    const d = DAYPARTS.find(x => x.id === id);
    return d?.hours ? `between ${d.hours.replace(' – ', ' and ')}` : (d?.name || '').toLowerCase();
  };
  if (Object.keys(t.daypart_by || {}).length) {
    parts.push(Object.entries(t.daypart_by).map(([st, dp]) =>
      `${dpWord(dp)} on ${STREAM_WORD[st] || st}`).join(', '));
    if (t.daypart && t.daypart !== 'all') parts.push(`${dpWord(t.daypart)} elsewhere`);
  } else if (t.daypart && t.daypart !== 'all') {
    parts.push(dpWord(t.daypart));
  }
  if (t.days?.length) {
    const NAMES = { mon: 'Mondays', tue: 'Tuesdays', wed: 'Wednesdays', thu: 'Thursdays',
      fri: 'Fridays', sat: 'Saturdays', sun: 'Sundays' };
    const sorted = [...t.days].sort().join();
    const w = sorted === 'sat,sun' ? 'on weekends only'
      : sorted === 'fri,mon,thu,tue,wed' ? 'on weekdays only'
      : 'on ' + t.days.map(d => NAMES[d] || d).join(', ') + ' only';
    parts.push(w);
  }
  const clock = howOften(c.exposure);
  if (clock) parts.push(clock);
  if (Number(c.exposure?.skip_after_s) > 0) parts.push(`skippable after ${c.exposure.skip_after_s} seconds`);
  return parts.join(', ');
}
