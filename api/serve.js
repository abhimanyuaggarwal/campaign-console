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

import { db, agreement, advertiser, creative, normaliseTargeting, wiredAt } from './store.js';
import { PROPERTIES, PLATFORMS, FEEDS, STREAMS, DAYPARTS } from './inventory.js';
import { paceRatio, owedPerDay } from './availability.js';
import { layoutPayload, slotsOf } from './formats.js';

export const REQUEST_FIELDS = ['session_id', 'property', 'platform', 'country', 'content_type', 'ad_playing'];
/* The pre-roll is asked for when the stream starts, before anything is on screen — so whether an ad
   is playing is not a question it has to answer (30 Nov 2026). A break the stream marks (mid-roll on
   its SCTE-35 marker, post-roll when the event ends — 9 Dec 2026) is asked the same way: the stream
   has stopped for it, so nothing is playing over it. */
const BREAK_FIELDS = REQUEST_FIELDS.filter(k => k !== 'ad_playing');
const FIELDS_FOR = { outstream: REQUEST_FIELDS, preroll: BREAK_FIELDS, midroll: BREAK_FIELDS, postroll: BREAK_FIELDS };
const isBreak = slot => slot !== 'outstream';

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
/* The four windows as inventory.js sells them; late night wraps midnight (11 pm – 6 am). */
// the daypart an IST hour falls in — the hours are the inventory's own (`from`/`to`, wrapping past midnight)
export const inDaypart = (d, h) => (d.from < d.to ? h >= d.from && h < d.to : h >= d.from || h < d.to);
export const daypartOf = h => DAYPARTS.find(d => d.from != null && inDaypart(d, h))?.id;

// a stable number from a string, so the same session meets the same creative every time it asks
const hash = s => {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
};

/* THE CONTESTED TURN (8 Dec 2026, UAT P4). Exclusivity first, because that is what the word means.
   Otherwise the turns are SHARED, each campaign's share in proportion to what it is still owed per day
   it has left — so the split follows the goals and a campaign that falls behind gets more. It is drawn
   per session from a stable hash, so the split holds steady between count refreshes; before this, the
   furthest-behind campaign took every turn until the counts moved, and between refreshes that was
   200 sessions to none. Not a knob. */
function takeTheTurn(ranked, session, day) {
  const owner = ranked.find(x => x.c.deal_type === 'exclusivity');
  if (owner) return owner;
  const weights = ranked.map(x => owedPerDay(x.c, day));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return ranked.slice().sort((a, b) => paceRatio(a.c) - paceRatio(b.c))[0];
  let r = (hash(`${session}|${day}|turn`) % 1e6) / 1e6 * total;
  for (let i = 0; i < ranked.length; i++) { r -= weights[i]; if (r < 0) return ranked[i]; }
  return ranked[ranked.length - 1];
}

let served = 0;
const servingId = () => `cc-${Date.now().toString(36)}-${(++served).toString(36)}`;

/* Which of a campaign's creatives this showing gets. The session id seeds the draw, so many viewers
   split the way the rotation says. A REAL ROUND ROBIN (8 Dec 2026): the player says which showing of
   the session this is (`showing`, from 0) and Sequential moves one creative along each time; Even and
   Weighted draw afresh each showing. Without the count a viewer meets one creative throughout — the
   answer says the count is missing rather than pretending to rotate. */
function chooseCreative(c, files, session, showing) {
  const h = hash(`${session}|${c.id}`);
  if (showing != null && (c.rotation === 'order' || c.rotation === 'carousel')) return files[(h + showing) % files.length];
  const draw = showing == null ? h : hash(`${session}|${c.id}|${showing}`);
  if (c.rotation === 'share' && files.some(a => a.share)) {
    const total = files.reduce((t, a) => t + (a.share || 0), 0);
    let r = (draw % 1000) / 1000 * total;
    for (const a of files) { r -= a.share || 0; if (r <= 0) return a; }
  }
  return files[draw % files.length];
}

/* A CAROUSEL SHOWING (8 Dec 2026): as many turns of `flip_s` as the hold fits, the creatives in the
   campaign's order, starting where this viewer's last showing stopped; the last turn takes whatever
   seconds are left over. With one creative that can air here, it holds the whole showing. */
function carouselOf(c, files, session, showing) {
  const { hold_s, flip_s } = c.exposure;
  if (files.length === 1) return [{ a: files[0], for_s: hold_s }];
  const turns = Math.max(1, Math.floor(hold_s / flip_s));
  const start = hash(`${session}|${c.id}`) + (showing ?? 0) * turns;
  return Array.from({ length: turns }, (_, i) => ({ a: files[(start + i) % files.length],
    for_s: i === turns - 1 ? hold_s - flip_s * (turns - 1) : flip_s }));
}

/* A cue is picked up by the players polling for it inside this many seconds of being fired; after
   that, a viewer arriving late would meet a moment that has passed. */
export const CUE_PICKUP_S = 10;

const creativePayload = f => ({
  id: f.id, url: f.url || null, poster: f.file?.poster || null,
  kind: f.file?.kind || ((f.file?.type || 'image/').split('/')[0]),
  width: f.file?.width || null, height: f.file?.height || null,
  trackers: f.trackers || [],
  // a tap opens the advertiser's website when the creative carries one (30 Nov 2026, user call)
  click_url: f.landing_url || null,
});

/* The player's moments ask this console (30 Nov 2026): the out-stream slot of a live surface asks for
   an overlay, and the pre-roll break asks for a video spot — since 9 Dec 2026 so do the stream's own
   mid-roll markers and a Special Live event's end, for the spot campaigns that took those breaks. Same
   facts, same targeting, same contested-turn order — each slot only ever answered with the campaigns
   that play in it, and each wired separately in the Player Console. `slot` defaults to the out-stream,
   which is all there was. */
export function answerFor(q = {}, slotAsked) {
  const t0 = performance.now();
  const slot = slotAsked || q.slot || 'outstream';
  /* Every answer that names an ad carries its own serving id (VAST 4.2's AdServingId, UAT P10), so a
     player's log, Slike's count and this console's header can be matched to the one answer. */
  const done = out => ({ ...out, ...(out.answer !== 'none' ? { serving_id: servingId() } : {}), slot,
    answered_in_ms: Math.round((performance.now() - t0) * 100) / 100 });
  const none = (reason, extra = {}) => ({ status: 200, body: done({ answer: 'none', reason, ...extra }) });
  if (!FIELDS_FOR[slot]) return { status: 422, body: done({ answer: 'none', reason: 'SLOT_UNKNOWN', found: slot, allowed: Object.keys(FIELDS_FOR) }) };

  /* Fail closed, by name: a request missing a fact is answered "none" with the fields listed, never
     answered as if the fact were known. */
  const missing = FIELDS_FOR[slot].filter(k => q[k] === undefined || q[k] === null || q[k] === '');
  if (missing.length) return { status: 422, body: done({ answer: 'none', reason: 'REQUEST_INCOMPLETE', missing }) };

  // which showing of this session it is, counted from 0 — optional, and refused when it is not a count
  const showing = q.showing === undefined || q.showing === null || q.showing === '' ? null : Number(q.showing);
  if (showing !== null && !(Number.isInteger(showing) && showing >= 0)) {
    return { status: 422, body: done({ answer: 'none', reason: 'SHOWING_INVALID', found: q.showing,
      hint: 'showing counts this session’s showings from 0' }) };
  }

  // an ad owns the screen; nothing goes over it
  if (slot === 'outstream' && truthy(q.ad_playing)) return none('AD_PLAYING');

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
  const surface = wiredAt(property.id, platform, slot);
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
    if (!slotsOf(c).includes(slot)) return false;                          // each slot answers the campaigns that took it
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
    // never another brand's file on this brand's campaign, whatever the record says — the worst trafficking error there is
    const owner = agreement(c.agreement_id)?.advertiser_id;
    if (f.advertiser_id && owner && f.advertiser_id !== owner) return false;
    if (a.platforms.length && !a.platforms.includes(platform)) return false;
    if (a.properties.length && !a.properties.includes(property.id)) return false;
    if (a.starts && clock.day < a.starts) return false;
    if (a.ends && clock.day > a.ends) return false;
    return true;
  });

  const ranked = eligible.map(c => ({ c, files: playable(c) })).filter(x => x.files.length)
    .sort((a, b) => (a.c.created_at - b.c.created_at) || (a.c.id < b.c.id ? -1 : 1));

  /* ON CUE (8 Dec 2026, user call). Live ops fired this campaign at a moment; the player polled for it
     (GET /v2/cues/now) and asks with its id. It is answered only where it was fired, while it can still
     be picked up, to a viewer the campaign may reach — and never over an exclusive that holds this
     session. A cue skips the contested turn: a person chose it. */
  let pick = null, cue = null;
  if (q.cue_id) {
    cue = db.cues.find(x => x.id === q.cue_id);
    if (!cue) return none('CUE_UNKNOWN', { found: q.cue_id });
    const now = q.at ? new Date(q.at).getTime() : Date.now();
    if (now > cue.at + CUE_PICKUP_S * 1000) return none('CUE_OVER', { cue_id: cue.id });
    if (cue.property !== property.id || (kind && kind !== cue.live_kind)) {
      return none('CUE_NOT_HERE', { cue: { property: cue.property, live_kind: cue.live_kind } });
    }
    if (!kind) return none('NEEDS_LIVE_KIND', { cue_id: cue.id });
    pick = ranked.find(x => x.c.id === cue.campaign_id);
    if (!pick) return none('CUE_NOT_FOR_THIS_VIEWER', { cue_id: cue.id, skipped });
    const holder = ranked.find(x => x.c.deal_type === 'exclusivity' && x.c.id !== pick.c.id);
    if (holder) return none('ZONE_HELD', { cue_id: cue.id, held_by: holder.c.id });
  }
  if (!ranked.length) return none('NOTHING_BOOKED', { property: property.id, platform, skipped });

  const { c, files } = pick || takeTheTurn(ranked, q.session_id, clock.day);
  const carousel = slot === 'outstream' && c.rotation === 'carousel' ? carouselOf(c, files, q.session_id, showing) : null;
  const f = creative((carousel ? carousel[0].a : chooseCreative(c, files, q.session_id, showing)).creative_id);
  const ag = agreement(c.agreement_id);
  if (isBreak(slot)) return { status: 200, body: done(spotAnswer(c, f, ag, { slot, property, platform, surface, skipped })) };
  // a rotation that moves along a viewer's showings cannot move without the count — said, not hidden
  const moving = c.rotation === 'order' || c.rotation === 'carousel' || c.rotation === 'even' || c.rotation === 'share';
  return { status: 200, body: done({
    answer: 'overlay',
    trigger: cue ? 'cue' : 'timed', ...(cue ? { cue_id: cue.id } : {}),
    campaign_id: c.id, agreement_id: c.agreement_id, advertiser_id: ag?.advertiser_id || null,
    format: c.format, placement: c.placement, layout: layoutPayload(c.format),
    creative: creativePayload(f),
    ...(carousel ? { carousel: carousel.map(t => ({ ...creativePayload(creative(t.a.creative_id)), for_s: t.for_s })) } : {}),
    rotation: c.rotation, showing,
    ...(showing === null && moving && files.length > 1
      ? { hint: 'Send showing (0, 1, 2 …) for this session so the rotation moves along' } : {}),
    exposure: c.exposure,
    /* "Exclusive" on an overlay (user call, 1 Nov 2026): no other ad in this session while it holds.
       The player acts on the flag; the console only states it. */
    exclusive_session: c.deal_type === 'exclusivity',
    surface: { property: property.id, platform, setup: surface.setup },
    skipped,
  }) };
}

/* THE SPOT. Everything a player's ad library needs to play it: the copies Slike made (the player picks
   the one its connection can carry), the length, the website, the agency's pixels — and who it is, so
   Slike's counting can say which campaign a start or a complete belonged to. `break` is the moment
   this answer is for; `skip_after_s` is the campaign's skip (0 = not skippable), the same number the
   VAST carries as skipoffset. */
function spotAnswer(c, f, ag, { slot, property, platform, surface, skipped }) {
  const media = f.encoding?.renditions?.length ? f.encoding.renditions
    : [{ width: f.file?.width, height: f.file?.height, kbps: null, url: f.url, type: f.file?.type || 'video/mp4' }];
  return {
    answer: 'spot',
    break: slot, breaks: slotsOf(c), skip_after_s: Number(c.exposure?.skip_after_s) || 0,
    campaign_id: c.id, agreement_id: c.agreement_id, advertiser_id: ag?.advertiser_id || null,
    advertiser: advertiser(ag?.advertiser_id)?.name || null,
    format: c.format, placement: c.placement,
    creative: {
      id: f.id, version: f.version || 1, name: f.name,
      duration_s: Math.round((Number(f.file?.duration_s) || 0) * 1000) / 1000,
      media, poster: f.file?.poster || null,
      click_url: f.landing_url || null,
      trackers: f.trackers || [],
    },
    exclusive_session: c.deal_type === 'exclusivity',
    surface: { property: property.id, platform, setup: surface.setup },
    skipped,
  };
}

/* The same answer in the industry's own words (IAB VAST 4.2), for a player whose ad library asks a
   URL and reads XML. Inline, one linear creative, the media as progressive MP4s, the agency's pixels
   on their events. "None" is an empty VAST, so the player falls through to the next line of its
   setup; the reason rides a header, never the body, because the ad library would only choke on it. */
const xml = s => String(s ?? '').replace(/[<>&'"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[ch]));
const cdata = s => `<![CDATA[${String(s ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const clock = s => {
  const ms = Math.round((Number(s) || 0) * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
};
const QUARTILE = { start: 'start', firstQuartile: 'firstQuartile', midpoint: 'midpoint', thirdQuartile: 'thirdQuartile', complete: 'complete' };

export function vastFor(body, origin = '') {
  if (body.answer !== 'spot') return '<?xml version="1.0" encoding="UTF-8"?>\n<VAST version="4.2"/>\n';
  const cr = body.creative;
  const abs = u => /^https?:/i.test(u || '') ? u : `${origin}${u || ''}`;
  const px = ev => cr.trackers.filter(t => t.event === ev);
  const tracking = cr.trackers.filter(t => QUARTILE[t.event])
    .map(t => `            <Tracking event="${QUARTILE[t.event]}">${cdata(t.url)}</Tracking>`).join('\n');
  const clicks = [
    cr.click_url ? `            <ClickThrough id="website">${cdata(cr.click_url)}</ClickThrough>` : '',
    ...px('click').map(t => `            <ClickTracking>${cdata(t.url)}</ClickTracking>`),
  ].filter(Boolean).join('\n');
  /* VAST 4.2 requires an Impression on every InLine ad (UAT P10). Ours is always first: a pixel that
     acknowledges the showing and counts nothing — Slike counts — followed by the agency's own. */
  const seen = `${origin}/v2/serve/seen?sid=${encodeURIComponent(body.serving_id || '')}&c=${encodeURIComponent(body.campaign_id)}&cr=${encodeURIComponent(cr.id)}`;
  const media = cr.media.map(m => `            <MediaFile delivery="progressive" type="${xml(m.type || 'video/mp4')}" width="${m.width || 0}" height="${m.height || 0}"${m.kbps ? ` bitrate="${m.kbps}"` : ''} scalable="true" maintainAspectRatio="true">${cdata(abs(m.url))}</MediaFile>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<VAST version="4.2">
  <Ad id="${xml(body.campaign_id)}">
    <InLine>
      <AdSystem version="1">Campaign Console</AdSystem>
      <AdTitle>${xml(cr.name)}</AdTitle>
      <AdServingId>${xml(body.serving_id || '')}</AdServingId>
      ${body.advertiser ? `<Advertiser>${xml(body.advertiser)}</Advertiser>` : ''}
      <Impression id="console">${cdata(seen)}</Impression>
${px('impression').map(t => `      <Impression>${cdata(t.url)}</Impression>`).join('\n')}
      <Creatives>
        <Creative id="${xml(cr.id)}-v${cr.version}" adId="${xml(body.campaign_id)}">
          <UniversalAdId idRegistry="campaign-console">${xml(cr.id)}</UniversalAdId>
          <Linear${body.skip_after_s > 0 ? ` skipoffset="${clock(body.skip_after_s)}"` : ''}>
            <Duration>${clock(cr.duration_s)}</Duration>
${tracking ? `            <TrackingEvents>\n${tracking.replace(/^ {12}/gm, '              ')}\n            </TrackingEvents>` : ''}
${clicks ? `            <VideoClicks>\n${clicks.replace(/^ {12}/gm, '              ')}\n            </VideoClicks>` : ''}
            <MediaFiles>
${media.replace(/^ {12}/gm, '              ')}
            </MediaFiles>
          </Linear>
        </Creative>
      </Creatives>
    </InLine>
  </Ad>
</VAST>
`.replace(/^\s*\n/gm, '');
}
