import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

import { ALL, PROPERTIES, PLATFORMS, REGIONS, STREAMS, DAYPARTS,
  CATEGORIES, RATE_TYPES, PAYMENT_TERMS } from './inventory.js';
import { FORMATS, PLACEMENTS, placementById, placementsFor, byId as formatById, check, reachOf,
  TRACK_EVENTS, trackEventsFor, LANGUAGES, SLOTS, BREAKS, slotOf, slotsOf, breakRefusal, guessFormat,
  EXPOSURE, EXPOSURE_DIALS, DIAL_GROUPS, dialsFor, defaultExposure, checkExposure,
  LAYOUTS, layoutPayload, formatsPayload } from './formats.js';
import { db, nextId, today, addDays, agreement, advertiser, campaign, creative, campaignsOf,
  EMPTY_TARGETING, normaliseTargeting, normaliseCreatives, ROTATIONS, normaliseExposure,
  deriveStatus, surfacesOf, surfacesFor, namedFeedsIn, versionState, creativeStatus, normaliseDetails,
  WAITING, rederive, VERSION_KEYS, STOPPED } from './store.js';
import { versionOf, finishEncoding, submitForEncoding } from './encode.js';
import { checkAvailability, sharingTheStrip } from './availability.js';
import { mockRoutes, loadScenario } from './mock/index.js';
import { describeCampaign } from './describe.js';
import { answerFor, vastFor, daypartOf, CUE_PICKUP_S } from './serve.js';
import { theBook } from './book.js';
import { runReport, reportCsv, campaignDelivery, saveReport, coverage,
  zoneCapacity, DIMENSIONS, METRICS, dimensionValues, hasAired, countedSpan } from './reporting.js';
import { isDay, dayRefusal, goalOf, rupeesOf, textOf, LIMITS, lengthRefusal, targetingRefusal, flightRefusal,
  attachmentRefusal, shown, dayWords, typeWord, aType } from './validate.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

/* THE SAME ASK TWICE IS ONE BOOKING (8 Dec 2026, UAT P12). A double-click on Book, Save as draft or
   Create deal sent two requests and made two records. The screens lock the button while a request is
   out; the server is the second guard: the identical request from the same person within a few
   seconds gets the first answer again (marked `x-replayed`), and nothing new is made. Forgotten on
   a world reset, so tests never meet an answer from the world before. */
const REPLAY_MS = 5000;
const replays = new Map();
const CREATES = /^\/v2\/(agreements|agreements\/[^/]+\/campaigns|creatives|advertisers)$/;
app.use((req, res, next) => {
  if (req.method !== 'POST' || !CREATES.test(req.path)) return next();
  const key = `${req.get('x-user') || ''}|${req.path}|${JSON.stringify(req.body ?? null)}`;
  const now = Date.now();
  for (const [k, v] of replays) if (now - v.at > REPLAY_MS) replays.delete(k);
  const seen = replays.get(key);
  if (seen) return res.status(seen.status).set('x-replayed', '1').json(seen.body);
  const json = res.json.bind(res);
  res.json = body => {
    if (res.statusCode < 300) replays.set(key, { at: now, status: res.statusCode, body });
    return json(body);
  };
  next();
});
app.use('/v2/mock/reset', (_req, _res, next) => { replays.clear(); next(); });

const here = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(here, '..', 'web')));

/* We host the files, so we keep them. Every screen can then show a creative in place,
   not just the browser session that happened to upload it. */
// each server keeps its own files (UAT S12): two servers on one machine — the console and a test run —
// never hand each other's uploads out under the same re-issued ids
const UPLOADS = path.join(here, '..', 'uploads', String(process.env.PORT || 4100));
fs.mkdirSync(UPLOADS, { recursive: true });
app.use('/uploads', express.static(UPLOADS, { maxAge: '1h' }));
// the packaged demo creatives (one of every format × media kind), served so the seed can point at them
app.use('/samples', express.static(path.join(here, '..', 'samples'), { maxAge: '1h' }));

// a refusal names the rule, says it in words, and may carry what it found next to what it allows
const bad = (res, error, hint, extra) => res.status(422).json({ error, hint, ...(extra || {}) });
/* A carousel needs room for two turns in one showing, and only an overlay has showings to fill — a
   spot plays one creative a break (8 Dec 2026). Refused with both numbers and the way out. */
function rotationRefusal(fmt, rotation, e) {
  if (rotation !== 'carousel') return null;
  if (slotOf(fmt.id) !== 'outstream' || !e?.flip_s) {
    return ['ROTATION_NOT_POSSIBLE', `${aType(fmt.name)} plays one creative a break — Even, Weighted or Sequential`];
  }
  if (Math.floor(e.hold_s / e.flip_s) >= 2) return null;
  const fits = (EXPOSURE[fmt.id]?.flip_s?.options || []).filter(v => v * 2 <= e.hold_s).at(-1);
  return ['CAROUSEL_TOO_SHORT', `On screen ${secWords(e.hold_s)} fits one ${secWords(e.flip_s)} turn — keep it up ${secWords(e.flip_s * 2)} or more${fits ? `, or show each for ${secWords(fits)}` : ''}`,
    { hold_s: e.hold_s, flip_s: e.flip_s }];
}

// an ad type nobody sells — named next to the ones we do, like every other unknown id
const formatRefusal = id => ['FORMAT_UNKNOWN', `The ad type is one of ${FORMATS.map(f => f.id).join(', ')} — found ${shown(id)}`, { found: id ?? null }];
const user = req => req.get('x-user') || 'abhimanyu.aggarwal';

/* A CAMPAIGN SITS INSIDE ITS DEAL (2 Dec 2026). The deal is the paper the client signed; a flight that
   starts before it or runs past it is delivery nobody has bought. Refused both ways: a flight may not
   leave its deal, and a deal's dates may not be cut under a campaign already on it. Each refusal names
   the dates found next to the dates required. */
function outsideDeal(res, flight, ag) {
  if (flight.starts >= ag.starts && flight.ends <= ag.ends) return false;
  const found = flight.ends > ag.ends ? `this flight ends ${dayOf(flight.ends)}` : `this flight starts ${dayOf(flight.starts)}`;
  res.status(422).json({ error: 'FLIGHT_OUTSIDE_DEAL', hint: `The deal runs ${dayOf(ag.starts)} – ${dayOf(ag.ends)} — ${found}`,
    deal: { starts: ag.starts, ends: ag.ends }, flight });
  return true;
}

/* Statuses follow the records and the calendar, so they are re-derived before any answer goes out
   (store.js rederive) — an offer that ended at midnight reads ended on the first request after it. */
app.use('/v2', (_req, _res, next) => { rederive(); next(); });

/* ---------- what we have to sell ---------- */
app.get('/v2/inventory', (_req, res) => res.json(ALL));
app.get('/v2/formats', (_req, res) => res.json({ formats: formatsPayload(), placements: PLACEMENTS, rotations: ROTATIONS,
  exposure: EXPOSURE, dials: EXPOSURE_DIALS, dial_groups: DIAL_GROUPS, layouts: LAYOUTS,
  track_events: TRACK_EVENTS, languages: LANGUAGES, slots: SLOTS, breaks: BREAKS }));
/* An artwork template, so an agency designs against our geometry instead of discovering it through
   a failed check. SVG rather than PNG on purpose: it opens in Illustrator, Figma, XD and Photoshop,
   it carries the measurements as text, and the designer can place it as a guide layer at any scale. */
app.get('/v2/formats/:id/template.svg', (req, res) => {
  const f = formatById(req.params.id);
  if (!f) return res.status(404).json({ error: 'FORMAT_UNKNOWN' });
  const fp = formatsPayload().find(x => x.id === f.id);
  const [W, H] = f.id === 'lband' || f.id === 'spot' ? [1920, 1080]
    : fp.artwork ? [fp.artwork.min_width, fp.artwork.height] : [1920, 320];
  const label = (x, y, t, size = 26, fill = '#5B6B67', anchor = 'start', weight = 500) =>
    `<text x="${x}" y="${y}" font-family="Helvetica,Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${t}</text>`;

  let body;
  if (f.id === 'spot') {
    /* A spot fills the picture, so the guide is the broadcast one: action-safe (93%) and title-safe
       (90%) boxes, and the strip along the foot where the player draws its own controls. */
    const a = { x: W * 0.035, y: H * 0.035 }, t = { x: W * 0.05, y: H * 0.05 };
    body = `
      <rect width="${W}" height="${H}" fill="#0E6A63" fill-opacity="0.08"/>
      <rect x="${a.x}" y="${a.y}" width="${W - a.x * 2}" height="${H - a.y * 2}" fill="none" stroke="#8B9995" stroke-width="3" stroke-dasharray="10 8"/>
      <rect x="${t.x}" y="${t.y}" width="${W - t.x * 2}" height="${H - t.y * 2}" fill="none" stroke="#A65021" stroke-width="4" stroke-dasharray="18 12"/>
      <rect x="0" y="${H - 120}" width="${W}" height="120" fill="url(#hatch)" fill-opacity="0.6"/>
      ${label(W / 2, H / 2 - 10, 'YOUR FILM — 16:9, 1920 × 1080', 40, '#0A544E', 'middle', 700)}
      ${label(W / 2, H / 2 + 34, 'keep logo, copy and disclaimers inside the orange title-safe box', 26, '#A65021', 'middle')}
      ${label(W / 2, H - 52, 'the player draws "Ad · 0:15" and its controls along here — nothing that must be read', 22, '#8B9995', 'middle')}`;
  } else if (f.id === 'lband') {
    const cw = Math.round(W * fp.preview.content.w / 100);  // the window we cut
    const ch = Math.round(H * fp.preview.content.h / 100);
    body = `
      <rect width="${W}" height="${H}" fill="#0E6A63" fill-opacity="0.10"/>
      <rect x="${cw}" y="0" width="${W - cw}" height="${H}" fill="#0E6A63" fill-opacity="0.10"/>
      <rect x="0" y="${ch}" width="${cw}" height="${H - ch}" fill="#0E6A63" fill-opacity="0.10"/>
      <rect x="0" y="0" width="${cw}" height="${ch}" fill="url(#hatch)"/>
      <rect x="0" y="0" width="${cw}" height="${ch}" fill="none" stroke="#A65021" stroke-width="4" stroke-dasharray="18 12"/>
      ${label(cw / 2, ch / 2 - 12, 'THE PROGRAMME PLAYS HERE', 34, '#A65021', 'middle', 700)}
      ${label(cw / 2, ch / 2 + 30, `${cw} × ${ch} — keep all artwork out of this box`, 26, '#A65021', 'middle')}
      ${label(cw + (W - cw) / 2, ch / 2, 'YOUR ARTWORK', 30, '#0A544E', 'middle', 700)}
      ${label(W / 2, ch + (H - ch) / 2 + 10, 'YOUR ARTWORK', 30, '#0A544E', 'middle', 700)}
      ${label(cw + 24, 46, `${W - cw} px wide`, 24)}
      ${label(24, ch + 46, `${H - ch} px tall`, 24)}`;
  } else if (fp.artwork) {
    const c = fp.artwork.clear_ends;
    body = `
      <rect width="${W}" height="${H}" fill="#0E6A63" fill-opacity="0.10"/>
      <rect x="0" y="0" width="${c}" height="${H}" fill="url(#hatch)"/>
      <rect x="${W - c}" y="0" width="${c}" height="${H}" fill="url(#hatch)"/>
      ${label(W / 2, H / 2 - 2, 'YOUR ARTWORK', 30, '#0A544E', 'middle', 700)}
      ${label(W / 2, H / 2 + 30, `${c} px clear at each end — the strip loops, so the message must not butt against itself`, 20, '#A65021', 'middle')}
      ${label(W / 2, 30, `may run to ${fp.artwork.max_width} px wide · one pass takes width ÷ ${fp.artwork.speed_px_s} seconds`, 20, '#8B9995', 'middle')}`;
  } else {
    const m = 48;
    body = `
      <rect width="${W}" height="${H}" fill="#0E6A63" fill-opacity="0.10"/>
      <rect x="${m}" y="${m}" width="${W - m * 2}" height="${H - m * 2}" fill="none"
        stroke="#A65021" stroke-width="4" stroke-dasharray="18 12"/>
      ${label(W / 2, H / 2 - 4, 'YOUR ARTWORK', 34, '#0A544E', 'middle', 700)}
      ${label(W / 2, H / 2 + 34, `keep logo and copy inside the dashed box — ${m} px clear on every side`, 24, '#A65021', 'middle')}`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><pattern id="hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="16" height="16" fill="#FFFFFF"/><line x1="0" y1="0" x2="0" y2="16" stroke="#E4D3C7" stroke-width="8"/>
  </pattern></defs>
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  ${body}
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="#0E6A63" stroke-width="2"/>
  ${label(24, H - 22, f.id === 'spot'
    ? `Campaign Console · ${f.name} guide · ${W} × ${H} · MP4 or MOV, H.264 with sound, 5 to 30 seconds`
    : `Campaign Console · ${f.name} artwork template · ${W} × ${H} · PNG or JPG, RGB, under ${Math.round((fp.artwork?.max_bytes || f.max_bytes) / 1024)} KB`, 22, '#8B9995')}
</svg>`;
  res.type('image/svg+xml');
  res.setHeader('content-disposition', `attachment; filename="campaign-console-${f.id}-template.svg"`);
  res.send(svg);
});

app.get('/v2/formats/:id/reach', (req, res) => {
  const r = reachOf(req.params.id);
  return r ? res.json(r) : bad(res, ...formatRefusal(req.params.id));
});

/* ---------- creatives ----------

   30 Nov 2026 (user calls, after a study of Ad Manager, Campaign Manager, DV360, FreeWheel and Meta —
   docs/CREATIVE-INTAKE.md): a creative is checked by the platform at the door, and — since 1 Dec 2026
   (decision 2: ad-ops is the only user, so the uploader is the approver) — saving it is the approval.
   A corrected file is a new VERSION of the same creative and goes on air the moment it is saved; a
   spot's waits for Slike while the one it replaces keeps airing. Every version stays in its history.
   It carries a language, labels, a note and the date its offer ends; a website a viewer may open;
   and — on a video spot only — the agency's own pixels. Only a file, a website or the pixels make a
   new version. */

const usedBy = c => db.campaigns.filter(x => (x.creatives || []).some(a => a.creative_id === c.id));
const withPending = c => ({ ...c, pending: c.pending ? { ...c.pending, status: versionState(c.pending) } : null });
const LANGUAGE_IDS = LANGUAGES.map(l => l.id);

app.get('/v2/creatives', (_req, res) => res.json({
  creatives: db.creatives.map(c => ({ ...withPending(c), used_by: usedBy(c).length })),
}));

/* A creative is asked three things: where is it running, where else could it go, and what happened
   to it. All three are answered here, because the server is the only thing that knows every campaign. */
app.get('/v2/creatives/:id', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const advOf = x => agreement(x.agreement_id)?.advertiser_id;
  const brief = x => ({ id: x.id, name: x.name, status: x.status, format: x.format,
    agreement_id: x.agreement_id, agreement: agreement(x.agreement_id)?.name || '',
    flight: x.flight, deal_type: x.deal_type, goal: x.goal, delivered: x.delivered, owns: x.owns });
  const holds = x => (x.creatives || []).some(a => a.creative_id === c.id);
  const canGo = c.status === 'ready' || WAITING.includes(c.status);

  res.json({
    ...withPending(c),
    reach: reachOf(c.format),
    used_by: db.campaigns.filter(holds).map(brief),
    /* Where else it may go: same advertiser (a creative can only run on its own advertiser's deals),
       same format (the file physically cannot play anywhere else), still open to changes — and only
       while the creative itself can still air (ready, or with Slike). */
    placeable: !canGo ? [] : db.campaigns.filter(x => !holds(x)
      && x.format === c.format
      && advOf(x) === c.advertiser_id
      && !['complete', ...STOPPED].includes(x.status)).map(brief),
    // deals that could carry a brand-new campaign for it
    deals: !canGo ? [] : db.agreements.filter(a => a.advertiser_id === c.advertiser_id
      && !['complete', 'cancelled'].includes(a.status))
      .map(a => ({ id: a.id, name: a.name, starts: a.starts, ends: a.ends })),
    // once it has aired it stays on record: archived, never deleted, never handed to another advertiser
    aired: hasAired(c.id),
  });
});

/* Run the checks without saving anything. Given a format, those checks; given none, the platform
   says which ad type the file is (guessFormat) and returns every type's checks so a screen can grey
   out the ones it fails, with the reason. A file already in the library is named, never refused. */
const sameFile = file => file?.sha256
  ? db.creatives.find(c => [c, c.pending, ...(c.versions || [])].some(v => v?.file?.sha256 === file.sha256))
  : null;

app.post('/v2/creatives/preview', (req, res) => {
  const { format, file } = req.body || {};
  if (format && !formatById(format)) return bad(res, ...formatRefusal(format));
  if (!file) return bad(res, 'FILE_REQUIRED', 'Send the file to check');
  const dup = sameFile(file);
  const duplicate_of = dup ? { id: dup.id, name: dup.name } : null;
  if (format) return res.json({ checks: check(format, file), fits: guessFormat(file).fits, duplicate_of });
  const g = guessFormat(file);
  res.json({ ...g, checks: g.fits.find(x => x.format === g.format).checks, duplicate_of });
});

const httpsUrl = u => /^https:\/\/[^\s]+$/i.test(String(u || '').trim());
// an offer date in the wrong shape is refused, never quietly cleared — cleared, the creative airs forever
const offerRefusal = b => (b.ends_on == null || b.ends_on === '' ? null : dayRefusal(b.ends_on, 'The offer end'));

/* Everything a version carries besides the file: the website a viewer may open, and the agency's
   pixels. Validated here so the UI cannot be the only guard. */
function creativeMeta(b, format) {
  const errs = [];
  const meta = {};
  if (b.trackers !== undefined) {
    const allowed = trackEventsFor(format).map(e => e.id);
    meta.trackers = (b.trackers || [])
      .map(t => ({ event: t.event, url: String(t.url || '').trim() }))
      .filter(t => t.url);
    for (const t of meta.trackers) {
      if (!allowed.includes(t.event)) errs.push(`${t.event} is not an event this format can fire`);
      if (!httpsUrl(t.url)) errs.push(`The ${t.event} pixel must be a full https:// address`);
    }
    if (meta.trackers.filter(t => t.event === 'click').length > 1) errs.push('One click tracker only');
  }
  if (b.landing_url !== undefined) {
    const u = String(b.landing_url || '').trim();
    if (u && !httpsUrl(u)) errs.push('The website must be a full https:// address');
    meta.landing_url = u || null;
  }
  return { errs, meta };
}

/* The parts of a creative that make up one VERSION — what a viewer sees and what fires. Name,
   labels, language, notes and the offer date belong to the creative and are never versioned. */
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const onAir = c => versionState(c) === 'ready';
const isSpot = c => slotOf(c.format) === 'preroll';
const nextVersion = c => Math.max(c.version || 1, c.pending?.version || 0, ...(c.versions || []).map(v => v.version)) + 1;
const note = (c, by, ...changes) => (c.history ||= []).push({ at: Date.now(), by, changes });

/* A new version: a new file, or the same file with a new website or new pixels. Saving it is the
   approval, so it takes the place of the one on air at once — except a new spot file, which waits
   beside it (`pending`) while Slike encodes it and goes on air when Slike answers (encode.js). If
   nothing of this creative has aired yet, there is nothing to protect and it simply takes its place. */
function startVersion(c, fields, what, by) {
  const at = Date.now();
  const n = nextVersion(c);
  const fresh = fields.file !== undefined;
  const v = {
    ...pick(c, VERSION_KEYS), ...fields, version: n,
    encoding: fresh ? (isSpot(c) ? { state: 'processing', since: at } : null) : c.encoding,
    version_by: by, version_at: at, changes: what,
  };
  if (fresh) v.url = null;
  const said = `Version ${n} · ${what.join(' · ')}`;
  if (c.pending) c.versions = [...(c.versions || []), { ...c.pending, retired_at: at, retired: 'replaced' }];
  c.pending = null;
  const airing = onAir(c);
  if (airing && v.encoding?.state === 'processing') {
    c.pending = v;
    note(c, by, `${said} — on air once Slike finishes; version ${c.version} keeps airing`);
  } else {
    c.versions = [...(c.versions || []), { ...pick(c, VERSION_KEYS), retired_at: at, retired: `replaced by version ${n}` }];
    Object.assign(c, v);
    note(c, by, airing ? `${said} — on air` : said);
  }
  return n;
}

app.post('/v2/creatives', (req, res) => {
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.creative);
  if (long) return bad(res, ...long);
  const fmt = formatById(b.format);
  if (!fmt) return bad(res, 'FORMAT_UNKNOWN', 'Choose the ad type');
  /* A ticker arrives as a strip: one the client drew, or one the console drew from a typed line at
     upload (9 Dec 2026, user call) — the record then carries the line beside the strip. A line with no
     strip is refused by name: the player draws no type (1 Nov 2026), so nothing could air. */
  const asText = fmt.asset === 'text' && !b.file?.width;
  if (asText) return bad(res, 'TYPED_TEXT_NOT_YET', 'No strip — type the line in Upload › Type a ticker and the console draws it, or upload a strip 120 px tall');
  const file = b.file;
  if (!file) return bad(res, 'FILE_REQUIRED', 'Drop a file first');
  const checks = check(b.format, file);
  const failed = checks.filter(c => !c.ok);
  if (failed.length) {
    return res.status(422).json({
      error: 'CREATIVE_NOT_ACCEPTABLE', checks,
      hint: failed.map(f => `${f.label}: ${f.detail}`).join(' · '),
    });
  }
  if (!advertiser(b.advertiser_id)) return bad(res, 'ADVERTISER_REQUIRED',
    'Say whose ad this is — a creative can only run on that advertiser’s deals');
  const { errs, meta } = creativeMeta({ trackers: b.trackers || [], landing_url: b.landing_url ?? null }, b.format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));
  const offer = offerRefusal(b);
  if (offer) return bad(res, ...offer);

  const at = Date.now(), by = user(req);
  const cr = {
    id: nextId('cr'), format: b.format,
    // no name given: the file's, cut to the limit — the console shows it in a field before saving
    name: textOf(b.name) || file.name?.replace(/\.[a-z0-9]+$/i, '').trim().slice(0, LIMITS.creative.name) || 'untitled',
    advertiser_id: b.advertiser_id,
    language: [], labels: [], notes: '', ends_on: null,
    ...normaliseDetails(b, LANGUAGE_IDS),
    ...meta,
    file, url: null, checks,
    version: 1, version_by: by, version_at: at, changes: ['Uploaded'],
    encoding: fmt.slot === 'preroll' ? { state: 'processing', since: at } : null,
    pending: null, versions: [], archived_at: null,
    uploaded_by: by, created_at: at,
    history: [{ at, by, changes: ['Uploaded · version 1'] }],
  };
  cr.status = creativeStatus(cr);
  db.creatives.push(cr);
  res.status(201).json(withPending(cr));
});

const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' };

/* The bytes, for the version they belong to (`?version=`; the one on air when omitted). A spot's
   bytes are handed straight to Slike for encoding — the version stays `processing` until it answers. */
app.put('/v2/creatives/:id/file', express.raw({ type: '*/*', limit: '520mb' }), (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const n = req.query.version ? Number(req.query.version) : c.version;
  const v = versionOf(c, n);
  if (!v) return res.status(404).json({ error: 'VERSION_UNKNOWN', hint: `${c.name} has no version ${n}` });
  const ext = EXT[v.file?.type] || 'bin';
  const name = `${c.id}${n > 1 ? `-v${n}` : ''}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), req.body);
  v.url = `/uploads/${name}`;
  if (v.encoding?.state === 'processing') submitForEncoding({ creative_id: c.id, version: n, url: v.url, file: v.file });
  res.json({ ok: true, url: v.url, version: n });
});

/* SLIKE'S ANSWER — the one route Slike calls (encode.js). Renditions it made, or why it could not. */
app.post('/v2/creatives/:id/encoded', (req, res) => {
  const b = req.body || {};
  const err = finishEncoding(req.params.id, b.version, b);
  if (err === 'CREATIVE_UNKNOWN') return res.status(404).json({ error: err });
  if (err) return bad(res, err, {
    VERSION_UNKNOWN: 'No such version of this creative',
    NOT_ENCODING: 'That version is not waiting for Slike',
    RENDITIONS_REQUIRED: 'Say which copies were made — width, height, bitrate and where each one is',
    RENDITION_URL_INVALID: 'Each copy must be at an https:// address',
  }[err]);
  rederive();
  res.json(withPending(creative(req.params.id)));
});

/* A REPLACEMENT FILE — a new version of the same creative, checked against the same format. A file
   that fails is refused as a new upload would be, and nothing about the creative changes. */
app.post('/v2/creatives/:id/versions', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  if (c.archived_at) return bad(res, 'CREATIVE_ARCHIVED', 'Restore it from the archive first');
  const b = req.body || {};
  if (!b.file) return bad(res, 'FILE_REQUIRED', 'Drop the corrected file');
  const checks = check(c.format, b.file);
  const failed = checks.filter(x => !x.ok);
  if (failed.length) return res.status(422).json({ error: 'CREATIVE_NOT_ACCEPTABLE', checks,
    hint: failed.map(f => `${f.label}: ${f.detail}`).join(' · ') });
  const { errs, meta } = creativeMeta(pick(b, ['landing_url', 'trackers']), c.format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));
  const n = startVersion(c, { file: b.file, checks, ...meta }, ['New file'], user(req));
  rederive();
  res.status(201).json({ ...withPending(c), new_version: n });
});

/* Withdraw a new file still waiting beside the one on air (with Slike, or one Slike could not
   encode) — the version on air simply carries on. */
app.delete('/v2/creatives/:id/pending', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  if (!c.pending) return bad(res, 'NOTHING_PENDING', 'No replacement is waiting');
  c.versions = [...(c.versions || []), { ...c.pending, retired_at: Date.now(), retired: 'withdrawn' }];
  note(c, user(req), `Version ${c.pending.version} withdrawn — version ${c.version} carries on`);
  c.pending = null;
  rederive();
  res.json(withPending(c));
});

app.patch('/v2/creatives/:id', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.creative);
  if (long) return bad(res, ...long);
  const by = user(req);
  const { errs, meta } = creativeMeta(pick(b, ['landing_url', 'trackers']), c.format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));
  const offer = offerRefusal(b);
  if (offer) return bad(res, ...offer);
  /* Moving a creative to another advertiser is the fix for the commonest intake mistake — the wrong
     name picked at upload. Only while nothing is booked on it, because a campaign already running it
     was checked against the advertiser it had at the time. */
  if (b.advertiser_id && b.advertiser_id !== c.advertiser_id) {
    if (!advertiser(b.advertiser_id)) return bad(res, 'ADVERTISER_UNKNOWN', 'No such advertiser');
    const used = usedBy(c);
    if (used.length) return bad(res, 'CREATIVE_IN_USE',
      `${c.name} is on ${used.length} campaign${used.length > 1 ? 's' : ''}. Take it off those first.`);
    if (hasAired(c.id)) return bad(res, 'CREATIVE_HAS_DELIVERY',
      `${c.name} has aired for ${advertiser(c.advertiser_id)?.name || 'its advertiser'} — it stays theirs`);
    note(c, by, `Advertiser ${advertiser(c.advertiser_id)?.name || '—'} → ${advertiser(b.advertiser_id).name}`);
    c.advertiser_id = b.advertiser_id;
  }

  // what never needs a second look: the creative's own words about itself
  const said = [];
  if (b.name !== undefined) {
    const nm = textOf(b.name);
    if (nm && nm !== c.name) { said.push(`Renamed “${c.name}” → “${nm}”`); c.name = nm; }
  }
  const d = normaliseDetails(b, LANGUAGE_IDS);
  const WORDS = { language: 'Language', labels: 'Labels', notes: 'Note', ends_on: 'Offer ends' };
  for (const [k, v] of Object.entries(d)) {
    if (JSON.stringify(v) !== JSON.stringify(c[k] ?? (Array.isArray(v) ? [] : null))) {
      said.push(k === 'ends_on' ? (v ? `Offer ends ${v}` : 'Offer end date cleared') : `${WORDS[k]} changed`);
      c[k] = v;
    }
  }
  if (said.length) note(c, by, ...said);

  /* What a viewer meets or what fires: a new website or new pixels are a new version, on air at once.
     A new spot file still with Slike takes them along — it is the one about to air; one that has
     never aired is simply corrected in place. */
  const joining = c.pending && versionState(c.pending) === 'processing';
  const base = joining ? c.pending : c;
  const moved = Object.keys(meta).filter(k => JSON.stringify(meta[k]) !== JSON.stringify(base[k] ?? (k === 'trackers' ? [] : null)));
  if (moved.length) {
    const what = moved.map(k => k === 'landing_url' ? 'Website changed' : 'Pixels changed');
    if (joining) {
      Object.assign(c.pending, pick(meta, moved));
      c.pending.changes = [...new Set([...(c.pending.changes || []), ...what])];
      note(c, by, `Version ${c.pending.version} · ${what.join(' · ')}`);
    } else if (!onAir(c)) {
      Object.assign(c, pick(meta, moved));
      note(c, by, `Version ${c.version} · ${what.join(' · ')}`);
    } else {
      startVersion(c, pick(meta, moved), what, by);
    }
  }
  rederive();
  res.json(withPending(c));
});

/* ---------- archive ----------
   A creative that has run can never be deleted (its delivery points at it), so the library is kept
   clean by archiving: out of every list and picker, history intact, back in one click. Not while a
   campaign that can still run holds it — that would take it off air behind the seller's back. */
const stillRunning = x => !['complete', ...STOPPED].includes(x.status) && x.flight.ends >= today()
  && agreement(x.agreement_id)?.status !== 'cancelled';

app.post('/v2/creatives/:id/:act(archive|restore)', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const by = user(req);
  if (req.params.act === 'archive') {
    if (c.archived_at) return bad(res, 'ALREADY_ARCHIVED', `${c.name} is already in the archive — Restore brings it back`);
    const live = usedBy(c).filter(stillRunning);
    if (live.length) return bad(res, 'CREATIVE_IN_USE',
      `${live.map(x => x.name).join(', ')} can still run it — take it off ${live.length > 1 ? 'those campaigns' : 'that campaign'} first`);
    c.archived_at = Date.now(); c.archived_by = by;
    note(c, by, 'Archived');
  } else {
    if (!c.archived_at) return bad(res, 'NOT_ARCHIVED', `${c.name} is not archived — there is nothing to restore`);
    c.archived_at = null; c.archived_by = null;
    note(c, by, 'Restored from the archive');
  }
  rederive();
  res.json(withPending(c));
});

app.delete('/v2/creatives/:id', (req, res) => {
  const i = db.creatives.findIndex(c => c.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const inUse = db.campaigns.some(c => (c.creatives || []).some(a => a.creative_id === req.params.id));
  if (inUse) return bad(res, 'CREATIVE_IN_USE', 'Remove it from its campaigns first');
  // its delivery points at it (CLAUDE.md principle 7): archived, never deleted
  if (hasAired(req.params.id)) return bad(res, 'CREATIVE_HAS_DELIVERY',
    `${db.creatives[i].name} has aired — archive it instead; its delivery stays on record`);
  db.creatives.splice(i, 1);
  res.json({ ok: true });
});

/* ---------- advertisers ---------- */
app.get('/v2/advertisers', (_req, res) => res.json({ advertisers: db.advertisers }));
app.post('/v2/advertisers', (req, res) => {
  const long = lengthRefusal(req.body, LIMITS.advertiser);
  if (long) return bad(res, ...long);
  const name = textOf(req.body?.name);
  if (!name) return bad(res, 'NAME_REQUIRED', 'Name the advertiser');
  const found = db.advertisers.find(a => a.name.toLowerCase() === name.toLowerCase());
  if (found) return res.json(found);
  // the sector is what separates competitors — recorded at intake, where it is known
  const category = CATEGORIES.includes(req.body?.category) ? req.body.category : null;
  const a = { id: nextId('adv'), name, category };
  db.advertisers.push(a);
  res.status(201).json(a);
});

/* ---------- agreements ---------- */
/* A deal's totals compare like with like (8 Dec 2026, UAT P7): `goal` is what its booked impressions
   campaigns promised — a draft has promised nothing — and `delivered` is what those same campaigns
   delivered. An exclusive has no goal, so what it delivered is its own number, never blended in.
   `first_starts` is the earliest booked flight, so a deal whose campaigns have not started yet can
   read "Booked · starts …" rather than Live (UAT P8). */
const hydrate = ag => {
  const cs = campaignsOf(ag.id);
  const adv = advertiser(ag.advertiser_id);
  const booked = cs.filter(c => c.status !== 'draft');
  const sold = booked.filter(c => c.deal_type === 'impressions');
  const owned = booked.filter(c => c.deal_type === 'exclusivity');
  const sum = (list, k) => list.reduce((a, c) => a + (Number(c[k]) || 0), 0);
  return {
    ...ag,
    advertiser: adv?.name || '',
    category: adv?.category || null,
    campaigns: cs.length,
    delivered: sum(sold, 'delivered'),
    goal: sum(sold, 'goal'),
    exclusive_delivered: sum(owned, 'delivered'),
    exclusives: owned.length,
    first_starts: booked.map(c => c.flight.starts).sort()[0] || null,
    formats: [...new Set(cs.map(c => c.format))],
  };
};

app.get('/v2/agreements', (_req, res) =>
  res.json({ agreements: db.agreements.map(hydrate).sort((a, b) => b.created_at - a.created_at) }));

app.get('/v2/agreements/:id', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  res.json({ ...hydrate(ag), campaign_list: campaignsOf(ag.id) });
});

/* What an insertion order actually carries, kept to the fields a seller is asked for by name.
   The commercial shape (what was paid, how it was priced) sits with the deal; the paperwork
   (order number, terms, who to invoice) travels with it because reconciliation asks for it later. */
const dealFields = b => ({
  agency: textOf(b.agency, 80) || null,
  po_number: textOf(b.po_number, 80) || null,
  payment_terms: PAYMENT_TERMS.includes(b.payment_terms) ? b.payment_terms : null,
  rate_type: RATE_TYPES.some(r => r.id === b.rate_type) ? b.rate_type : null,
  contact_name: textOf(b.contact_name, 80) || null,
});

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

app.post('/v2/agreements', (req, res) => {
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.deal);
  if (long) return bad(res, ...long);
  const { advertiser_id, name, starts, ends, value, contact } = b;
  if (!advertiser(advertiser_id)) return bad(res, 'ADVERTISER_REQUIRED', 'Pick or add the advertiser');
  if (!textOf(name, 120)) return bad(res, 'NAME_REQUIRED', 'Name the deal');
  if (!starts || !ends) {
    const missing = [!starts && 'the start', !ends && 'the end'].filter(Boolean);
    return bad(res, 'DATES_REQUIRED', `A deal needs ${missing.join(' and ')} date${missing.length > 1 ? 's' : ''} — found nothing`);
  }
  const when = dayRefusal(starts, 'The start') || dayRefusal(ends, 'The end');
  if (when) return bad(res, ...when);
  if (ends < starts) return bad(res, 'DATES_BACKWARDS', 'The end date is before the start date');
  const [rupees, wrongValue] = value == null || value === '' ? [0, null] : rupeesOf(value);
  if (wrongValue) return bad(res, ...wrongValue);
  if (contact && !EMAIL.test(textOf(contact))) {
    return bad(res, 'CONTACT_INVALID', 'That does not look like an email address');
  }
  const ag = {
    id: nextId('ag'), advertiser_id, name: textOf(name, 120), starts, ends,
    value: rupees, owner: user(req), contact: textOf(contact),
    ...dealFields(b),
    status: 'draft', created_at: Date.now(),
    history: [{ at: Date.now(), by: user(req), changes: ['Deal created'] }],
  };
  db.agreements.push(ag);
  res.status(201).json(ag);
});

/* A DEAL MOVES FORWARD ONLY (8 Dec 2026): draft → live (its first booking) → complete (closed) or
   cancelled. Closing and cancelling are their own acts, below; an edit never sets a status. A closed or
   cancelled deal takes no bookings and keeps its dates, but still takes paperwork — a PO that arrives
   after the IO ended is ordinary. Every edit is written into the deal's history, like a campaign's. */
const DEAL_DONE = ['complete', 'cancelled'];
const closedWords = ag => `${ag.name} was ${ag.status === 'cancelled' ? 'cancelled' : 'closed'}${ag.closed_on ? ` on ${dayOf(ag.closed_on)}` : ''}`;
const noteDeal = (ag, by, ...changes) => (ag.history ||= []).push({ at: Date.now(), by, changes });
// anything on a deal that could still put an ad on screen — a draft too, since it could be activated
const canStillRun = c => !STOPPED.includes(c.status) && c.status !== 'complete' && c.flight.ends >= today();

const DEAL_WORDS = {
  name: 'Name', starts: 'Starts', ends: 'Ends', value: 'Value', agency: 'Agency', po_number: 'PO',
  payment_terms: 'Terms', rate_type: 'Rate', contact_name: 'Contact', contact: 'Contact email',
};
const dealValueWords = (k, v) => v == null || v === '' ? '' : k === 'starts' || k === 'ends' ? dayOf(v)
  : k === 'value' ? `₹${Number(v).toLocaleString('en-IN')}`
  : k === 'rate_type' ? RATE_TYPES.find(r => r.id === v)?.name || v : String(v);
function dealDiff(before, after) {
  const out = [];
  for (const [k, word] of Object.entries(DEAL_WORDS)) {
    const a = before[k] ?? '', b = after[k] ?? '';
    if (String(a) === String(b)) continue;
    out.push(k === 'name' ? `Renamed to “${b}”` : !b ? `${word} cleared`
      : !a ? `${word} ${dealValueWords(k, b)}` : `${word} ${dealValueWords(k, a)} → ${dealValueWords(k, b)}`);
  }
  return out;
}

app.patch('/v2/agreements/:id', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.deal);
  if (long) return bad(res, ...long);
  if (b.status !== undefined && b.status !== ag.status) {
    return bad(res, 'STATUS_NOT_EDITABLE', 'A deal only moves forward — close it or cancel it');
  }
  if (b.advertiser_id !== undefined && b.advertiser_id !== ag.advertiser_id) {
    return bad(res, 'ADVERTISER_LOCKED', 'A deal stays with its advertiser — create a new deal');
  }
  const moves = k => b[k] !== undefined && b[k] !== ag[k];
  if (DEAL_DONE.includes(ag.status) && (moves('starts') || moves('ends'))) {
    return bad(res, 'DEAL_CLOSED', `${closedWords(ag)} — its dates stay as they were`);
  }
  if (b.name !== undefined && !textOf(b.name, 120)) return bad(res, 'NAME_REQUIRED', 'Name the deal');
  const when = (b.starts !== undefined && dayRefusal(b.starts, 'The start')) || (b.ends !== undefined && dayRefusal(b.ends, 'The end'));
  if (when) return bad(res, ...when);
  const [rupees, wrongValue] = b.value === undefined ? [ag.value, null] : rupeesOf(b.value);
  if (wrongValue) return bad(res, ...wrongValue);
  if (b.contact && !EMAIL.test(textOf(b.contact))) {
    return bad(res, 'CONTACT_INVALID', 'That does not look like an email address');
  }
  if (b.payment_terms && !PAYMENT_TERMS.includes(b.payment_terms)) return bad(res, 'TERMS_UNKNOWN', `Terms are one of ${PAYMENT_TERMS.join(', ')}`);
  if (b.rate_type && !RATE_TYPES.some(r => r.id === b.rate_type)) {
    return bad(res, 'RATE_TYPE_UNKNOWN', `Rate is one of ${RATE_TYPES.map(r => r.id).join(', ')} — found ${shown(b.rate_type)}`);
  }
  // the POST path refuses backwards dates; the PATCH path must refuse them too
  const starts = b.starts ?? ag.starts, ends = b.ends ?? ag.ends;
  if (ends < starts) return bad(res, 'DATES_BACKWARDS', 'The end date is before the start date');
  const cut = db.campaigns.filter(c => c.agreement_id === ag.id && (c.flight.starts < starts || c.flight.ends > ends));
  if (cut.length) {
    const x = cut[0];
    return res.status(422).json({ error: 'DEAL_DATES_CUT_CAMPAIGNS',
      hint: `${x.name} runs ${dayOf(x.flight.starts)} – ${dayOf(x.flight.ends)}${cut.length > 1 ? ` (+${cut.length - 1} more)` : ''} — the deal has to cover it`,
      campaigns: cut.map(c => ({ id: c.id, name: c.name, flight: c.flight })) });
  }
  const before = { ...ag };
  const text = v => textOf(v, 80) || null;
  if (b.name !== undefined) ag.name = textOf(b.name, 120);
  if (b.starts !== undefined) ag.starts = b.starts;
  if (b.ends !== undefined) ag.ends = b.ends;
  ag.value = rupees;
  if (b.contact !== undefined) ag.contact = textOf(b.contact);
  for (const k of ['agency', 'po_number', 'payment_terms', 'rate_type', 'contact_name']) {
    if (b[k] !== undefined) ag[k] = text(b[k]);
  }
  const changes = dealDiff(before, ag);
  if (changes.length) noteDeal(ag, user(req), ...changes);
  res.json({ ...hydrate(ag), changes });
});

/* Close: the deal is done — only once nothing on it can still run, each one in the way named.
   Cancel: the IO was pulled — everything on it that could still run stops today (ended with the deal,
   its zones freed at once), and what it delivered stays on record. Both are final. */
app.post('/v2/agreements/:id/:act(close|cancel)', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  if (DEAL_DONE.includes(ag.status)) return bad(res, 'DEAL_CLOSED', closedWords(ag));
  const by = user(req);
  const running = campaignsOf(ag.id).filter(canStillRun);
  if (req.params.act === 'close') {
    if (running.length) {
      const names = running.slice(0, 2).map(c => c.name).join(' · ') + (running.length > 2 ? ` +${running.length - 2} more` : '');
      return res.status(422).json({ error: 'DEAL_STILL_RUNNING',
        hint: `${names} can still run — end or remove ${running.length > 1 ? 'them' : 'it'} first`,
        campaigns: running.map(c => ({ id: c.id, name: c.name, status: c.status })) });
    }
    ag.status = 'complete';
    noteDeal(ag, by, 'Closed');
  } else {
    for (const c of running) stopCampaign(c, 'cancelled', by, 'Cancelled with the deal');
    ag.status = 'cancelled';
    noteDeal(ag, by, running.length ? `Cancelled — ${running.length} campaign${running.length > 1 ? 's' : ''} stopped today` : 'Cancelled');
  }
  ag.closed_on = today();
  res.json({ ...hydrate(ag), campaign_list: campaignsOf(ag.id) });
});

/* ---------- campaigns ---------- */

/* What may be put on a campaign: a creative that is ready, or a spot still with Slike — the campaign
   then reads `creative processing` and airs the moment Slike answers, so booking never waits on
   Slike. Never one that needs a fix, whose offer ended or that is archived; never one of another
   format. Each refusal names why. */
const WHY_NOT = {
  'needs fix': 'needs a fix', ended: 'carries an offer that has ended', archived: 'is archived',
};
/* A creative only ever runs for the advertiser it belongs to — checked when a campaign is booked AND
   on every edit (8 Dec 2026: an edit once slipped another brand's file onto a live campaign). */
function advertiserRefusal(list, ag) {
  const x = list.map(a => creative(a.creative_id))
    .find(cr => cr?.advertiser_id && cr.advertiser_id !== ag?.advertiser_id);
  return x ? ['CREATIVE_WRONG_ADVERTISER', `${x.name} belongs to ${advertiser(x.advertiser_id)?.name || 'another advertiser'}, not ${advertiser(ag?.advertiser_id)?.name || 'this advertiser'}`] : null;
}

/* A goal is a promise of impressions; exclusivity promises the zone, not a number — a goal on one
   once marked it complete and stopped it serving while it still held the zone (UAT P5). */
const exclusiveGoalRefusal = goal => (goal != null && goal !== '' && goal !== 0
  ? ['GOAL_NOT_FOR_EXCLUSIVE', 'An exclusive owns the zone for its flight — it has no impressions goal'] : null);

/* A flight that has already ended can't be booked or activated — it would go straight to Live and
   then read ended short (UAT P5). */
const flightOverRefusal = flight => (flight.ends < today()
  ? ['FLIGHT_OVER', `This flight ended ${dayOf(flight.ends)} — move it to today or later`, { flight, today: today() }] : null);

/* Counted days belong to the flight that counted them: an edit may not move the flight off a day
   that has delivery, or the page would add up days the flight no longer has (UAT P5). */
function flightCutsDelivery(c, flight) {
  const span = countedSpan(c.id);
  if (!span) return null;
  if (flight.starts > span.first) return ['FLIGHT_CUTS_DELIVERY',
    `It has delivery from ${dayOf(span.first)} — the flight has to start on or before that day`, { first_counted: span.first, flight }];
  if (flight.ends < span.last) return ['FLIGHT_CUTS_DELIVERY',
    `It has delivery up to ${dayOf(span.last)} — the flight has to run to that day at least; end it instead`, { last_counted: span.last, flight }];
  return null;
}

function attachRefusal(list, format) {
  for (const a of list) {
    const cr = creative(a.creative_id);
    if (format && cr.format !== format) return ['CREATIVE_WRONG_FORMAT',
      `${cr.name} cannot play here — this campaign plays ${typeWord(formatById(format)?.name)} creatives only`];
    if (WHY_NOT[cr.status]) return ['CREATIVE_NOT_CLEARED', `${cr.name} ${WHY_NOT[cr.status]}, so it cannot be booked`];
  }
  return null;
}

app.post('/v2/agreements/:id/campaigns', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  if (DEAL_DONE.includes(ag.status)) return bad(res, 'DEAL_CLOSED', `${closedWords(ag)} — nothing more can be booked on it`);
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.campaign);
  if (long) return bad(res, ...long);
  const draft = !!b.draft;
  const fmt = formatById(b.format);
  if (!fmt) return bad(res, 'FORMAT_REQUIRED', 'Choose the ad type');
  if (!['impressions', 'exclusivity'].includes(b.deal_type)) return bad(res, 'DEAL_TYPE_REQUIRED', 'Choose Impressions or Exclusive');
  if (!draft && b.deal_type === 'impressions' && (b.goal == null || b.goal === '')) return bad(res, 'GOAL_REQUIRED', 'Set the goal');
  let goal = null;
  if (b.deal_type === 'exclusivity') {
    const g = exclusiveGoalRefusal(b.goal);
    if (g) return bad(res, ...g);
  } else if (b.goal != null && b.goal !== '') {
    const [n, wrong] = goalOf(b.goal);
    if (wrong) return bad(res, ...wrong);
    goal = n;
  }
  const wrongTargeting = targetingRefusal(b.targeting);
  if (wrongTargeting) return bad(res, ...wrongTargeting);
  if (b.creatives !== undefined && !Array.isArray(b.creatives)) return bad(res, 'CREATIVES_INVALID', 'creatives is a list of { creative_id }');

  // where and when it shows — a property of the campaign, never of the file
  const allowed = placementsFor(b.format);
  const pl = placementById(b.placement) || allowed[0];
  if (!pl || !allowed.some(x => x.id === pl.id)) {
    return bad(res, 'PLACEMENT_NOT_POSSIBLE', `${aType(fmt.name)} can’t run as ${pl ? pl.name : 'that'}`);
  }
  // the schedule: how long it holds, how often it comes back
  const wrong = checkExposure(b.format, { ...defaultExposure(b.format), ...(b.exposure || {}) });
  if (wrong.length) return bad(res, 'SCHEDULE_NOT_POSSIBLE', wrong.join('; '));
  const exposure = normaliseExposure({ format: b.format, exposure: b.exposure });

  const targeting = normaliseTargeting(b.targeting);
  /* Live is bought by property and kind (1 Nov 2026, user call): events enter the Slike catalogue
     minutes before they air, so there is nothing to book by name — a request naming one is refused,
     never quietly trimmed to the property. */
  const named = namedFeedsIn(b.targeting);
  if (named) return bad(res, 'NAMED_FEEDS_NOT_YET', `Live is bought by property and kind of viewing — ${named} cannot be booked by name`);
  // the format decides what is even possible — refuse rather than silently drop
  const badStream = (targeting.streams || []).find(s => !fmt.streams.includes(s));
  if (badStream) return bad(res, 'STREAM_NOT_POSSIBLE', `${aType(fmt.name)} cannot run on ${badStream}`);
  if (!draft && !targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose the streams');
  // a spot's post-roll needs a stream that ends (9 Dec 2026) — refused by name, never quietly dropped
  const wrongBreak = breakRefusal(b.format, exposure, targeting);
  if (wrongBreak) return bad(res, ...wrongBreak);

  const flight = { starts: b.flight?.starts || ag.starts, ends: b.flight?.ends || ag.ends };
  const wrongFlight = flightRefusal(flight);
  if (wrongFlight) return bad(res, ...wrongFlight);
  if (outsideDeal(res, flight, ag)) return;
  const over = !draft && flightOverRefusal(flight);
  if (over) return bad(res, ...over);

  const avail = checkAvailability({ targeting, flight, deal_type: b.deal_type,
    goal, placement: pl.id, advertiser_id: ag.advertiser_id });
  // a draft reserves nothing, so it is never blocked — the check happens when it is activated
  if (!draft && avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });

  const creatives = normaliseCreatives(b).filter(a => creative(a.creative_id));
  const refusal = attachRefusal(creatives, b.format) || attachmentRefusal(creatives, { targeting, flight });
  if (refusal) return bad(res, ...refusal);
  const wrongAdv = advertiserRefusal(creatives, ag);
  if (wrongAdv) return bad(res, ...wrongAdv);
  const rotation = ROTATIONS.some(r => r.id === b.rotation) ? b.rotation : 'even';
  const wrongRotation = rotationRefusal(fmt, rotation, exposure);
  if (wrongRotation) return bad(res, ...wrongRotation);

  const c = {
    id: nextId('cmp'), agreement_id: ag.id,
    name: textOf(b.name, 80) || `${fmt.name} — ${ag.name}`.slice(0, 80),
    format: b.format, deal_type: b.deal_type,
    goal,
    note: textOf(b.note, 600) || null,
    placement: pl.id, exposure,
    targeting, flight, creatives, rotation,
    delivered: 0,
    status: draft ? 'draft' : deriveStatus({ format: b.format, creatives, goal, delivered: 0, targeting, flight }),
    created_at: Date.now(), booked_on: draft ? null : today(),
    history: [{ at: Date.now(), by: user(req), changes: [draft ? 'Saved as a draft' : 'Campaign booked'] }],
  };
  c.owns = describeCampaign(c);
  db.campaigns.push(c);
  // nothing is re-seeded: what was counted stays counted, and this one counts from tomorrow (reporting.js)
  if (!draft && ag.status === 'draft') { ag.status = 'live'; noteDeal(ag, user(req), `Live — ${c.name} booked`); }
  res.status(201).json({ campaign: c, availability: avail });
});

/* THE BOOK — every campaign on every deal, for the Campaigns room (30 Nov 2026): where each one stands
   and the one thing, if any, that needs ad-ops. Derived per request from the records and the counted
   delivery; book.js says how. */
app.get('/v2/campaigns', (_req, res) => res.json({ campaigns: theBook(), today: today() }));

app.get('/v2/campaigns/:id', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  res.json({ ...c, coverage: coverage(c), surfaces: surfacesFor(c), layout: layoutPayload(c.format),
    creatives: (c.creatives || []).map(a => ({ ...a, file: creative(a.creative_id) })), on_air: onAirFor(c) });
});

/* The cues on air where this campaign runs — its own, and another's that holds a place it could be
   shown (8 Dec 2026, walkthrough: after Show now the page said nothing; the toast faded). */
function onAirFor(c) {
  const now = Date.now(), props = c.targeting?.properties || [];
  return (db.cues || []).filter(x => x.until > now && (x.campaign_id === c.id || !props.length || props.includes(x.property)))
    .map(x => ({ property: x.property, live_kind: x.live_kind, until: x.until, campaign_id: x.campaign_id,
      campaign: x.campaign_id === c.id ? null : campaign(x.campaign_id)?.name || null }));
}

/* Editing a live campaign.

   Two things can never change: what kind of file plays, and how it was sold. Both were the basis
   of the availability check and of the creative that is already attached — changing either is a
   different campaign, not an edit of this one. Everything else can move, and anything that alters
   the zone or the promise is re-checked against every other deal before it is allowed. */
const EDITABLE = ['name', 'goal', 'note', 'placement', 'targeting', 'flight', 'rotation', 'exposure'];

/* The schedule reads back as a sentence in the history, because "Exposure changed" tells whoever
   reads it in November nothing about what a client was actually promised. */
/* Every dial reads back as words in the history, because "Exposure changed" tells whoever opens this
   in November nothing about what a client was promised. */
/* 8 Dec 2026 (walkthrough): each line is the control's own label and the values as the control shows
   them — `On screen 20 s → 15 s`, never a third way of saying it. The dials no longer offered keep their
   words for the history already written with them. */
const secWords = v => (v % 60 === 0 && v >= 60 ? `${v / 60} min` : v > 60 ? `${Math.floor(v / 60)} min ${v % 60} s` : `${v} s`);
const DIAL_LINE = {
  first_at_s: ['First at', secWords], hold_s: ['On screen', secWords], gap_s: ['Repeats every', secWords],
  on_cue: ['On cue', v => (v ? 'Also on cue' : 'Timed only')], flip_s: ['Each for', secWords],
  motion: ['Motion', v => (v === 'flip' ? 'Flip' : 'Crawl')],
  // a spot's breaks and skip (9 Dec 2026)
  midroll: ['Mid-roll', v => (v ? 'On the stream’s markers' : 'No')],
  postroll: ['Post-roll', v => (v ? 'When the event ends' : 'No')],
  skip_after_s: ['Skippable', v => (Number(v) > 0 ? `After ${v} s` : 'Not skippable')],
  part: ['Part', v => ({ any: 'anywhere in the programme', first: 'first half only', second: 'second half only' })[v]],
  align: ['Align', v => `${v}`], width_pct: ['Width', v => `${v}%`], inset_pct: ['Inset', v => `${v}%`],
  band_h: ['Band', v => `${v} px`], speed_px_s: ['Speed', v => `${v} px/s`],
  direction: ['Direction', v => (v === 'ltr' ? 'left to right' : 'right to left')], opacity: ['Backing', v => `${v}%`],
  entry: ['Entry', v => (v === 'none' ? 'cut' : v)],
};
// `turns`: both sides are carousels — Each for exists only there, so it is said only there (9 Dec 2026:
// switching to Carousel wrote "Each for 10 s → 5 s", a 10 s nobody had seen); run.js dialLines says the same
function diffExposure(a = {}, b = {}, turns = false) {
  const out = [];
  // compared as said, so a value that was absent and one at its default never read as a change
  for (const [k, [label, w]] of Object.entries(DIAL_LINE)) {
    if (k === 'flip_s' && !turns) continue;
    if (w(a[k]) !== w(b[k])) out.push(`${label} ${w(a[k])} → ${w(b[k])}`);
  }
  return out;
}

/* WHAT MOVED IN THE TARGETING, AND THE GOAL, IN THE WORDS EVERY SCREEN USES (walkthrough, 8 Dec 2026:
   "Targeting changed" said nothing; a goal read 15,00,000 where every screen says 15L). The editor's
   list before Save says exactly these lines (web/js/run.js targetingLines) — CHG-01 holds them together. */
const lakhWords = n => {
  const v = Math.abs(Number(n) || 0);
  const one = x => (Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, '');
  return v >= 1e7 ? `${one(v / 1e7)}Cr` : v >= 1e5 ? `${one(v / 1e5)}L` : Math.round(v).toLocaleString('en-IN');
};
const goalWords = v => (v ? lakhWords(v) : 'none');
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const nameIn = list => id => list.find(x => x.id === id)?.name || id;
function setLine(label, a = [], b = [], name) {
  const add = b.filter(x => !a.includes(x)), drop = a.filter(x => !b.includes(x));
  if (!add.length && !drop.length) return null;
  const all = l => (l.length ? l.map(name).join(', ') : 'All');
  if (!a.length || !b.length) return `${label} ${all(a)} → ${all(b)}`;
  return `${label}${add.length ? ` + ${add.map(name).join(', ')}` : ''}${drop.length ? ` − ${drop.map(name).join(', ')}` : ''}`;
}
const daysWords = d => {
  const on = WEEK.filter(x => (d || []).includes(x));
  return !on.length || on.length === 7 ? 'Every day' : on.join() === 'mon,tue,wed,thu,fri' ? 'Weekdays'
    : on.join() === 'sat,sun' ? 'Weekends' : on.map(x => x[0].toUpperCase() + x.slice(1)).join(', ');
};
function daypartLines(a, b, dp, stream) {
  const kinds = [...new Set([...(a.streams || []), ...(b.streams || [])])].filter(x => x !== 'special');
  const at = (t, k) => t.daypart_by?.[k] ?? t.daypart ?? 'all';
  const moved = kinds.filter(k => at(a, k) !== at(b, k));
  if (!moved.length) return [];
  const together = kinds.every(k => at(a, k) === at(a, kinds[0]) && at(b, k) === at(b, kinds[0]));
  return together ? [`Daypart ${dp(at(a, kinds[0]))} → ${dp(at(b, kinds[0]))}`]
    : moved.map(k => `Daypart on ${stream(k)} ${dp(at(a, k))} → ${dp(at(b, k))}`);
}
function targetingLines(a = {}, b = {}) {
  const stream = nameIn(STREAMS);
  return [
    setLine('Properties', a.properties, b.properties, nameIn(PROPERTIES)),
    setLine('Streams', a.streams, b.streams, stream),
    ...daypartLines(a, b, nameIn(DAYPARTS), stream),
    daysWords(a.days) === daysWords(b.days) ? null : `Days ${daysWords(a.days)} → ${daysWords(b.days)}`,
    setLine('Geo', a.countries, b.countries, x => x),
  ].filter(Boolean);
}

/* "19 Nov" — the history reads dates the way every screen does, never as ISO strings; a day that
   is not one reads as what was found, never "Invalid Date" */
const dayOf = iso => (isDay(iso) ? dayWords(iso) : shown(iso));
const rotationName = id => ROTATIONS.find(r => r.id === id)?.name || id;

/* What moved among the creatives, by name (30 Nov 2026 — the campaign page swaps, adds and removes in
   place, so "Creatives changed" told whoever reads the history nothing). A swap is one creative out
   and another in at the same place; anything else is named as added and removed; then, on the ones
   that stayed, the weight and the limits (8 Dec 2026: "Where or when a creative runs changed" said
   nothing). The editor's list says the same (web/js/run.js creativeLines). */
function creativesDiff(before = [], after = []) {
  const name = id => creative(id)?.name || id;
  const was = before.map(a => a.creative_id), now = after.map(a => a.creative_id);
  if (was.length === now.length) {
    const moved = was.map((id, i) => (id !== now[i] ? i : -1)).filter(i => i >= 0);
    if (moved.length === 1 && !was.includes(now[moved[0]])) return [`Creative ${name(was[moved[0]])} → ${name(now[moved[0]])}`];
  }
  const added = now.filter(id => !was.includes(id)), removed = was.filter(id => !now.includes(id));
  const out = [];
  if (added.length) out.push(`Creative added: ${added.map(name).join(', ')}`);
  if (removed.length) out.push(`Creative removed: ${removed.map(name).join(', ')}`);
  const stayed = now.filter(id => was.includes(id));
  if (stayed.join() !== was.filter(id => now.includes(id)).join()) out.push('Creatives reordered');
  // a weight as its row showed it — set, or an even part of what the set ones leave (run.js shareMap);
  // 9 Dec 2026: the row read 50%, the line said "even"
  const shown = list => {
    if (list.length < 2) return {};
    const set = list.filter(a => a.share > 0), unset = list.length - set.length;
    const rest = Math.max(0, 100 - set.reduce((t, a) => t + a.share, 0));
    return Object.fromEntries(list.map(a => [a.creative_id, a.share > 0 ? a.share : unset ? Math.round(rest / unset) : 0]));
  };
  const sharesBefore = shown(before), sharesAfter = shown(after);
  const pct = (m, id) => (m[id] ? `${m[id]}%` : 'even');
  const prop = nameIn(PROPERTIES), plat = nameIn(PLATFORMS);
  const limits = a => [
    a.properties?.length ? `Only ${a.properties.map(prop).join(', ')}` : '',
    a.platforms?.length ? `Only ${a.platforms.map(plat).join(', ')}` : '',
    a.starts && a.ends ? `${dayOf(a.starts)} – ${dayOf(a.ends)}` : '',
  ].filter(Boolean).join(' · ') || 'none';
  stayed.forEach(id => {
    const a = before.find(x => x.creative_id === id), b = after.find(x => x.creative_id === id);
    // a weight means something only beside another creative — on both sides, as the row showed it
    if (before.length > 1 && after.length > 1 && pct(sharesBefore, id) !== pct(sharesAfter, id)) out.push(`Weight ${name(id)} ${pct(sharesBefore, id)} → ${pct(sharesAfter, id)}`);
    if (limits(a) !== limits(b)) out.push(`Limits ${name(id)} ${limits(a)} → ${limits(b)}`);
  });
  return out;
}

function diffOf(before, after) {
  const out = [];
  if (before.name !== after.name) out.push(`Renamed to “${after.name}”`);
  if ((before.goal || 0) !== (after.goal || 0)) out.push(`Goal ${goalWords(before.goal)} → ${goalWords(after.goal)}`);
  if (before.flight.starts !== after.flight.starts || before.flight.ends !== after.flight.ends)
    out.push(`Flight ${dayOf(before.flight.starts)} – ${dayOf(before.flight.ends)} → ${dayOf(after.flight.starts)} – ${dayOf(after.flight.ends)}`);
  out.push(...targetingLines(before.targeting, after.targeting));
  out.push(...diffExposure(before.exposure, after.exposure, before.rotation === 'carousel' && after.rotation === 'carousel'));
  out.push(...creativesDiff(before.creatives, after.creatives));
  // a rotation that becomes a carousel carries its turn in the same line (run.js rotationLine)
  if (before.rotation !== after.rotation) out.push(`Rotation ${rotationName(before.rotation)} → ${rotationName(after.rotation)}${
    after.rotation === 'carousel' && after.exposure?.flip_s ? `, each for ${secWords(after.exposure.flip_s)}` : ''}`);
  return out;
}

/* ENDED, NEVER REMOVED (8 Dec 2026). A campaign that has delivered stays on record — its delivery, its
   deal's total and its history all point at it — so it is ended: its flight is cut to today, it stops
   serving and frees its zone at once. Remove is for what never delivered (a draft, a booking made in
   error). Ended and cancelled are final: no edit, no resume, no activation. */
const stoppedWords = c => `${c.name} was ${c.status === 'cancelled' ? 'cancelled with its deal' : 'ended'} — duplicate it to run again`;
function stopCampaign(c, status, by, words) {
  const cut = c.flight.starts <= today() && c.flight.ends > today();
  if (cut) c.flight = { ...c.flight, ends: today() };
  c.status = status;
  (c.history ||= []).push({ at: Date.now(), by,
    changes: [cut ? `${words} — flight now ${dayOf(c.flight.starts)} – ${dayOf(c.flight.ends)}` : words] });
}

app.post('/v2/campaigns/:id/end', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (STOPPED.includes(c.status)) return bad(res, 'CAMPAIGN_STOPPED', stoppedWords(c));
  if (c.status === 'draft') return bad(res, 'IS_A_DRAFT', 'A draft hasn’t run — remove it instead');
  if (c.flight.starts > today()) return bad(res, 'NOT_STARTED', `It starts ${dayOf(c.flight.starts)} — nothing has run, so remove it instead`);
  if (c.status === 'complete' || c.flight.ends < today()) return bad(res, 'ALREADY_ENDED', `${c.name} ended on ${dayOf(c.flight.ends)}`);
  stopCampaign(c, 'ended', user(req), 'Ended early');
  res.json(c);
});

app.patch('/v2/campaigns/:id', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (STOPPED.includes(c.status)) return bad(res, 'CAMPAIGN_STOPPED', stoppedWords(c));
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.campaign);
  if (long) return bad(res, ...long);
  if (b.format && b.format !== c.format)
    return bad(res, 'FORMAT_LOCKED', 'Ad type is locked once booked — book a new campaign');
  if (b.deal_type && b.deal_type !== c.deal_type)
    return bad(res, 'DEAL_TYPE_LOCKED', 'Sold-as is locked once booked — duplicate the campaign instead');

  const fmt = formatById(c.format);
  /* Everything an edit can send is checked before anything is copied (UAT P5, P6). */
  if (b.name !== undefined && !textOf(b.name, 80)) return bad(res, 'NAME_REQUIRED', 'Name the campaign');
  if (c.deal_type === 'exclusivity') {
    const g = exclusiveGoalRefusal(b.goal);
    if (g) return bad(res, ...g);
  } else if (b.goal != null && b.goal !== '') {
    const [, wrong] = goalOf(b.goal);
    if (wrong) return bad(res, ...wrong);
  }
  const wrongTargeting = targetingRefusal(b.targeting);
  if (wrongTargeting) return bad(res, ...wrongTargeting);
  /* Half a flight moves that half (8 Dec 2026, UAT polish): a day that is sent is checked — an empty
     one refused by name, "found nothing" — and a day that is not sent keeps the flight's own. */
  const flight = b.flight === undefined ? undefined
    : b.flight && typeof b.flight === 'object' && !Array.isArray(b.flight)
      ? { starts: 'starts' in b.flight ? b.flight.starts : c.flight.starts, ends: 'ends' in b.flight ? b.flight.ends : c.flight.ends }
      : b.flight;
  if (flight !== undefined) {
    const wrongFlight = flightRefusal(flight);
    if (wrongFlight) return bad(res, ...wrongFlight);
  }
  if (b.creatives !== undefined && !Array.isArray(b.creatives)) return bad(res, 'CREATIVES_INVALID', 'creatives is a list of { creative_id }');
  if (b.rotation !== undefined && !ROTATIONS.some(r => r.id === b.rotation)) {
    return bad(res, 'ROTATION_UNKNOWN', `Rotation is one of ${ROTATIONS.map(r => r.id).join(', ')} — found ${JSON.stringify(b.rotation)}`);
  }

  const before = JSON.parse(JSON.stringify(c));
  const next = { ...c };
  for (const k of EDITABLE) if (b[k] !== undefined) next[k] = b[k];
  if (b.name !== undefined) next.name = textOf(b.name, 80);
  if (b.note !== undefined) next.note = textOf(b.note, 600) || null;
  if (b.goal !== undefined) next.goal = c.deal_type === 'exclusivity' || b.goal == null || b.goal === '' ? null : goalOf(b.goal)[0];
  if (flight !== undefined) next.flight = { starts: flight.starts, ends: flight.ends };

  next.targeting = normaliseTargeting(next.targeting);
  const named = b.targeting !== undefined && namedFeedsIn(b.targeting);
  if (named) return bad(res, 'NAMED_FEEDS_NOT_YET', `Live is bought by property and kind of viewing — ${named} cannot be booked by name`);
  const allowed = placementsFor(c.format);
  const pl = placementById(next.placement) || allowed[0];
  if (!allowed.some(x => x.id === pl.id)) return bad(res, 'PLACEMENT_NOT_POSSIBLE', `${aType(fmt.name)} can’t run as ${pl.name}`);
  next.placement = pl.id;
  if (b.exposure !== undefined) {
    const wrong = checkExposure(c.format, { ...defaultExposure(c.format), ...b.exposure });
    if (wrong.length) return bad(res, 'SCHEDULE_NOT_POSSIBLE', wrong.join('; '));
  }
  next.exposure = normaliseExposure(next);
  const wrongRotation = rotationRefusal(formatById(c.format), next.rotation, next.exposure);
  if (wrongRotation) return bad(res, ...wrongRotation);
  const wrongBreak = breakRefusal(c.format, next.exposure, next.targeting);
  if (wrongBreak) return bad(res, ...wrongBreak);

  if (c.status !== 'draft' && !next.targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose the streams');
  if (next.flight.ends < next.flight.starts) {
    return bad(res, 'DATES_BACKWARDS', `The flight ends ${dayOf(next.flight.ends)}, before it starts ${dayOf(next.flight.starts)}`);
  }
  if (outsideDeal(res, next.flight, agreement(c.agreement_id))) return;
  if (c.status !== 'draft' && c.deal_type === 'impressions' && !(Number(next.goal) > 0)) return bad(res, 'GOAL_REQUIRED', 'Set the goal');
  const moved = next.flight.starts !== c.flight.starts || next.flight.ends !== c.flight.ends;
  const flightWrong = moved && (flightCutsDelivery(c, next.flight) || (c.status !== 'draft' && flightOverRefusal(next.flight)));
  if (flightWrong) return bad(res, ...flightWrong);

  // the same clash rule as booking — an edit cannot take what someone else already owns
  const avail = checkAvailability({ targeting: next.targeting, flight: next.flight, deal_type: c.deal_type,
    goal: Number(next.goal) || null, placement: next.placement, exclude_campaign: c.id,
    advertiser_id: agreement(c.agreement_id)?.advertiser_id });
  if (c.status !== 'draft' && avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });
  if (b.creatives !== undefined || b.creative_ids !== undefined) next.creatives = normaliseCreatives(b);
  next.creatives = (next.creatives || []).filter(a => creative(a.creative_id));
  /* Only what this edit ADDS is held to "can it be booked" (UAT P1): a creative already on the campaign
     whose offer has since ended stays there as history and simply doesn't air — it must never block
     the very edit that adds its replacement. Whose it is, and where it may play, are checked for all. */
  const had = new Set((c.creatives || []).map(a => a.creative_id));
  const added = next.creatives.filter(a => !had.has(a.creative_id));
  const refusal = attachRefusal(added, c.format)
    || attachmentRefusal(next.creatives, { targeting: next.targeting, flight: next.flight })
    || advertiserRefusal(next.creatives, agreement(c.agreement_id));
  if (refusal) return bad(res, ...refusal);
  Object.assign(c, next);
  c.owns = describeCampaign(c);
  if (c.status !== 'paused' && c.status !== 'draft') c.status = deriveStatus(c);
  const changes = diffOf(before, c);
  if (changes.length) (c.history ||= []).push({ at: Date.now(), by: user(req), changes });
  res.json({ campaign: c, changes, availability: avail });
});

/* A draft holds no inventory, so activation is where it finally meets everyone else's bookings.
   Between drafting and activating, someone else may have taken the zone. */
app.post('/v2/campaigns/:id/activate', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (STOPPED.includes(c.status)) return bad(res, 'CAMPAIGN_STOPPED', stoppedWords(c));
  if (c.status !== 'draft') return bad(res, 'NOT_A_DRAFT', 'This campaign is already live');
  const deal = agreement(c.agreement_id);
  if (DEAL_DONE.includes(deal?.status)) return bad(res, 'DEAL_CLOSED', `${closedWords(deal)} — nothing more can run on it`);
  if (c.deal_type === 'impressions' && !(Number(c.goal) > 0)) return bad(res, 'GOAL_REQUIRED', 'Set the goal first');
  if (!c.targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose the streams first');
  if (!(c.creatives || []).length) return bad(res, 'CREATIVE_REQUIRED', 'Attach a creative first');
  const over = flightOverRefusal(c.flight);
  if (over) return bad(res, ...over);

  const avail = checkAvailability({ targeting: c.targeting, flight: c.flight, deal_type: c.deal_type,
    goal: Number(c.goal) || null, placement: c.placement, exclude_campaign: c.id,
    advertiser_id: agreement(c.agreement_id)?.advertiser_id });
  if (avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });

  c.status = 'live';
  c.status = deriveStatus(c);
  c.booked_on = today();       // counts from tomorrow; the past is never re-seeded (reporting.js)
  (c.history ||= []).push({ at: Date.now(), by: user(req), changes: ['Activated'] });
  const ag = agreement(c.agreement_id);
  if (ag && ag.status === 'draft') ag.status = 'live';
  res.json({ campaign: c, availability: avail });
});

app.post('/v2/campaigns/:id/:action(pause|resume)', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (STOPPED.includes(c.status)) return bad(res, 'CAMPAIGN_STOPPED', stoppedWords(c));
  if (c.status === 'draft') return bad(res, 'IS_A_DRAFT', 'A draft isn’t delivering');
  /* A move that changes nothing is refused, so the history only says what happened (UAT S10): pausing
     what is paused, resuming what is not, and either on a campaign that has run its course. */
  if (c.status === 'complete') return bad(res, 'GOAL_REACHED', 'It reached its goal — there is nothing left to pause');
  if (c.flight.ends < today()) return bad(res, 'FLIGHT_OVER', `Its flight ended ${c.flight.ends}`);
  if (req.params.action === 'pause' && c.status === 'paused') return bad(res, 'ALREADY_PAUSED', 'It is already paused');
  if (req.params.action === 'resume' && c.status !== 'paused') return bad(res, 'NOT_PAUSED', 'It isn’t paused');
  if (req.params.action === 'pause') {
    c.status = 'paused';
    (c.history ||= []).push({ at: Date.now(), by: user(req), changes: ['Paused'] });
  } else {
    c.status = deriveStatus(c);
    (c.history ||= []).push({ at: Date.now(), by: user(req), changes: ['Resumed'] });
  }
  res.json(c);
});

app.delete('/v2/campaigns/:id', (req, res) => {
  const i = db.campaigns.findIndex(c => c.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  const c = db.campaigns[i];
  if ((c.delivered || 0) > 0) {
    const n = c.delivered.toLocaleString('en-IN');
    const running = !STOPPED.includes(c.status) && c.status !== 'complete' && c.flight.ends >= today();
    return bad(res, 'CAMPAIGN_HAS_DELIVERY', running ? `It has delivered ${n} — end it instead; it stays on record`
      : `It delivered ${n} — it stays on record`);
  }
  db.campaigns.splice(i, 1);
  res.json({ ok: true });
});

/* ---------- reporting: a report engine ---------- */
const cfgFrom = q => {
  const to = q.to || today();
  const from = q.from || (q.range ? addDays(to, -(parseInt(q.range) - 1)) : addDays(to, -13));
  const list = v => !v ? [] : Array.isArray(v) ? v : String(v).split(',').filter(Boolean);
  const filters = {};
  for (const d of DIMENSIONS) {
    const v = list(q[`f_${d.id}`]), not = list(q[`fx_${d.id}`]);   // f_ is, fx_ is not
    if (v.length) filters[d.id] = v;
    else if (not.length) filters[d.id] = { not };
  }
  return { from, to, dimensions: list(q.dimensions), metrics: list(q.metrics), filters };
};

app.get('/v2/reporting/schema', (_req, res) => res.json({
  dimensions: DIMENSIONS.map(d => ({ id: d.id, name: d.name })),
  metrics: METRICS,
}));
app.get('/v2/reporting/values/:dim', (req, res) => res.json({ values: dimensionValues(req.params.dim) }));
app.post('/v2/reporting/run', (req, res) => res.json(runReport(req.body || {})));
app.get('/v2/reporting/export', (req, res) => {
  res.setHeader('content-type', 'text/csv');
  res.setHeader('content-disposition', 'attachment; filename="streamads-report.csv"');
  res.send(reportCsv(cfgFrom(req.query)));
});

app.get('/v2/reports', (_req, res) => res.json({ reports: db.reports.sort((a, b) => b.updated_at - a.updated_at) }));
/* A SAVED REPORT MUST BE ONE THAT CAN RUN (UAT S16). One saved with no setup used to blank the whole
   Reports room. The setup is checked like any other body: known rows (at least one), known columns (at
   least one), a range the room can read, filters by known rows. */
const RANGE_PRESETS = ['7', '14', '30', '90'];
function reportRefusal(cfg) {
  const no = (field, hint) => ['REPORT_INVALID', hint, { field }];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return no('config', 'Choose rows and columns for the report');
  const dims = cfg.dimensions, mets = cfg.metrics;
  if (!Array.isArray(dims) || !dims.length || dims.some(d => !DIMENSIONS.some(x => x.id === d)))
    return no('dimensions', `Rows are any of ${DIMENSIONS.map(d => d.id).join(', ')} — at least one`);
  if (new Set(dims).size !== dims.length) return no('dimensions', 'A row is used once');
  if (!Array.isArray(mets) || !mets.length || mets.some(m => !METRICS.some(x => x.id === m)))
    return no('metrics', `Columns are any of ${METRICS.map(m => m.id).join(', ')} — at least one`);
  const r = cfg.range;
  const rangeOk = r == null || RANGE_PRESETS.includes(String(r))
    || (typeof r === 'object' && (RANGE_PRESETS.includes(String(r.preset)) || (isDay(r.from) && isDay(r.to) && r.from <= r.to)));
  if (!rangeOk) return no('range', 'A range is the last 7, 14, 30 or 90 days, or two dates in order');
  const f = cfg.filters;
  // each filter is a list of values (is) or { not: list } (is not)
  const words = v => Array.isArray(v) && v.every(x => typeof x === 'string');
  const oneFilter = v => words(v) || (v && typeof v === 'object' && Object.keys(v).length === 1 && words(v.not));
  if (f != null && (typeof f !== 'object' || Array.isArray(f)
    || Object.entries(f).some(([k, v]) => !DIMENSIONS.some(x => x.id === k) || !oneFilter(v))))
    return no('filters', 'Filters are rows, each with a list of values or { not: a list }');
  return null;
}

app.post('/v2/reports', (req, res) => {
  const b = req.body || {};
  const long = lengthRefusal(b, LIMITS.report);
  if (long) return bad(res, ...long);
  if (!b.id || b.config !== undefined) {
    const wrong = reportRefusal(b.config);
    if (wrong) return bad(res, ...wrong);
  }
  const r = saveReport({ id: b.id, name: b.name == null ? undefined : textOf(b.name), config: b.config, by: user(req) });
  return r ? res.json(r) : res.status(404).json({ error: 'REPORT_UNKNOWN' });
});
app.delete('/v2/reports/:id', (req, res) => {
  const i = db.reports.findIndex(r => r.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'REPORT_UNKNOWN' });
  db.reports.splice(i, 1);
  res.json({ ok: true });
});

/* monitoring belongs with the campaign, not in the report engine */
app.get('/v2/campaigns/:id/delivery', (req, res) => {
  const d = campaignDelivery(req.params.id);
  return d ? res.json(d) : res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
});

/* ---------- serving: the answer a live player gets ---------- */
/* One overlay or none, for one viewer, right now. Everything it needs is in memory, so it answers in
   under a millisecond and says how long it took — the player's setup names how long it will wait. */
app.post('/v2/serve', (req, res) => { const { status, body } = answerFor(req.body || {}); res.status(status).json(body); });

/* ---------- on cue: the moment trigger (8 Dec 2026, user call) ----------
   Live ops shows an overlay at a moment — a wicket, a timeout, a goal — on top of its timed showings.
   The console writes the cue down; the players on that property and kind of live poll for it
   (GET /v2/cues/now, every few seconds) and ask for it by id (POST /v2/serve with `cue_id`). A cue is
   refused by name where the campaign could not air right now, and one cue is on air per property ×
   kind of live at a time — until its hold and the pick-up window have passed. */
const istNow = () => {
  const f = opts => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...opts }).format(new Date());
  return { hour: Number(f({ hour: 'numeric', hourCycle: 'h23' })), dow: f({ weekday: 'short' }).toLowerCase().slice(0, 3),
    time: f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) };
};
const clockWords = ms => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit',
  second: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
const propertyName = id => PROPERTIES.find(p => p.id === id)?.name || id;
const streamName = id => STREAMS.find(s => s.id === id)?.name || id;

app.post('/v2/campaigns/:id/cue', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (c.status !== 'live') return bad(res, 'CAMPAIGN_NOT_LIVE', `${c.name} is ${c.status} — only a live campaign can be shown`);
  if (isSpot(c)) return bad(res, 'CUE_NOT_ON', `${c.name} is a video spot — it plays when the stream gives it a break, never on cue`);
  if (!c.exposure?.on_cue) return bad(res, 'CUE_NOT_ON', `${c.name} is timed only — switch on Also on cue first`);
  const b = req.body || {};
  const t = normaliseTargeting(c.targeting);
  const runsOn = t.properties.length ? t.properties : PROPERTIES.map(p => p.id);
  if (!runsOn.includes(b.property)) {
    return bad(res, 'CUE_NOT_HERE', `It runs on ${runsOn.map(propertyName).join(', ')} — found ${b.property ? propertyName(b.property) : 'nothing'}`,
      { found: b.property ?? null, allowed: runsOn });
  }
  const kind = b.live_kind ?? (t.streams.length === 1 ? t.streams[0] : null);
  if (!kind) return bad(res, 'LIVE_KIND_REQUIRED', `Say which live — ${t.streams.map(streamName).join(' or ')}`, { allowed: t.streams });
  if (!t.streams.includes(kind)) {
    return bad(res, 'CUE_NOT_HERE', `It runs on ${t.streams.map(streamName).join(', ')} — found ${streamName(kind)}`, { found: kind, allowed: t.streams });
  }
  // it can only be shown where and when it could air right now: its flight, its days, its hours
  const clock = istNow();
  if (today() < c.flight.starts || today() > c.flight.ends) {
    return bad(res, 'CUE_OUTSIDE_WINDOW', `It runs ${dayOf(c.flight.starts)} – ${dayOf(c.flight.ends)} — today is ${dayOf(today())}`);
  }
  if (t.days.length && !t.days.includes(clock.dow)) return bad(res, 'CUE_OUTSIDE_WINDOW', `It does not run on ${clock.dow[0].toUpperCase()}${clock.dow.slice(1)}days`);
  const window = t.daypart_by[kind] || t.daypart || 'all';
  if (window !== 'all' && window !== daypartOf(clock.hour)) {
    const dp = DAYPARTS.find(d => d.id === window);
    return bad(res, 'CUE_OUTSIDE_WINDOW', `It runs in ${(dp?.name || window).toLowerCase()}${dp?.hours ? ` (${dp.hours})` : ''} — it is ${clock.time}`);
  }
  if (!(c.creatives || []).some(a => creative(a.creative_id)?.status === 'ready')) {
    return bad(res, 'NOTHING_TO_SHOW', `${c.name} has no ready creative`);
  }
  const now = Date.now();
  const onAir = db.cues.find(x => x.property === b.property && x.live_kind === kind && x.until > now);
  if (onAir) {
    return bad(res, 'CUE_ON_AIR', `${campaign(onAir.campaign_id)?.name || 'A cue'} is on air until ${clockWords(onAir.until)} — ${Math.ceil((onAir.until - now) / 1000)}s from now`,
      { cue: onAir });
  }
  const cue = { id: nextId('cue'), campaign_id: c.id, property: b.property, live_kind: kind, at: now,
    until: now + (c.exposure.hold_s + CUE_PICKUP_S) * 1000, hold_s: c.exposure.hold_s, by: user(req) };
  db.cues.push(cue);
  c.history.push({ at: now, by: cue.by, changes: [`Shown on cue — ${propertyName(cue.property)} · ${streamName(kind)}`] });
  res.json({ cue });
});

/* What a player polls: the cue it can still pick up on this property (and kind of live), or nothing.
   Cheap by design — the players ask it every few seconds while a stream plays. */
app.get('/v2/cues/now', (req, res) => {
  const now = Date.now();
  const cue = db.cues.filter(x => x.property === req.query.property && (!req.query.live_kind || x.live_kind === req.query.live_kind)
    && now <= x.at + CUE_PICKUP_S * 1000).at(-1) || null;
  res.json({ cue, poll_s: 5 });
});
app.get('/v2/serve', (req, res) => { const { status, body } = answerFor(req.query || {}); res.status(status).json(body); });
/* The pre-roll break's Special line points here (30 Nov 2026): the player's ad library asks a URL and
   reads XML. Always a 200 — an empty answer is how "none" is said, so the player falls through to the
   next line of its setup — with the decision in a header for whoever is debugging. Since 9 Dec 2026 the
   stream's own breaks ask the same way: `/midroll` on a marker the stream carries, `/postroll` when a
   Special Live event ends — each its own line, answered only with the spot campaigns that took it. */
app.get('/v2/serve/:brk(preroll|midroll|postroll)', (req, res) => {
  const { body } = answerFor(req.query || {}, req.params.brk);
  res.set('x-console-answer', body.answer === 'spot'
    ? `spot; campaign=${body.campaign_id}; creative=${body.creative.id}; serving=${body.serving_id}` : `none; reason=${body.reason}`);
  res.set('x-answered-in-ms', String(body.answered_in_ms));
  res.type('application/xml').send(vastFor(body, `${req.protocol}://${req.get('host')}`));
});

/* Our own VAST Impression (UAT P10). It acknowledges the showing and counts nothing: Slike counts
   (user call, 1 Nov 2026). It exists because a strict player SDK refuses an InLine ad without one. */
app.get('/v2/serve/seen', (_req, res) => res.status(204).end());

/* ---------- availability ---------- */
app.post('/v2/availability', (req, res) => {
  const b = req.body || {};
  const targeting = normaliseTargeting(b.targeting);
  /* Live is bought by property and kind (1 Nov 2026, user call): events enter the Slike catalogue
     minutes before they air, so there is nothing to book by name — a request naming one is refused,
     never quietly trimmed to the property. */
  const named = namedFeedsIn(b.targeting);
  if (named) return bad(res, 'NAMED_FEEDS_NOT_YET', `Live is bought by property and kind of viewing — ${named} cannot be booked by name`);
  const askedPl = placementById(b.placement);
  const flight = { starts: b.flight?.starts || today(), ends: b.flight?.ends || addDays(today(), 27) };
  const out = checkAvailability({
    targeting, flight,
    deal_type: b.deal_type || 'impressions',
    goal: Number(b.goal) || null,
    exclude_campaign: b.exclude_campaign,
    placement: b.placement,
    advertiser_id: agreement(b.agreement_id)?.advertiser_id,
  });
  out.describes = describeCampaign({ targeting, placement: b.placement, exposure: b.exposure });
  /* Pre-roll and the overlay strip are different seats: a spot shares the pre-roll with other spots,
     and an overlay shares the strip with other overlays — so capacity is counted per slot, and the
     strip's queue means nothing to a spot. Exclusivity above stays zone-wide, every format. */
  const slot = b.format ? slotOf(b.format) : askedPl?.accepts?.includes('spot') ? 'preroll' : 'outstream';
  // a spot that takes mid-roll or post-roll draws on those seats too (9 Dec 2026) — counted together
  const slots = b.format ? slotsOf({ format: b.format, exposure: normaliseExposure({ format: b.format, exposure: b.exposure }) }) : [slot];
  // the SAME defaulted flight as the block check — two answers about two windows would disagree
  out.sharing = slot === 'outstream' ? sharingTheStrip({ targeting, flight, deal_type: b.deal_type, goal: Number(b.goal) || null,
    exclude_campaign: b.exclude_campaign, exposure: b.exposure }) : null;
  if (out.verdict === 'clear') {
    out.capacity = zoneCapacity({ targeting, flight, goal: Number(b.goal) || null,
      exclude_campaign: b.exclude_campaign, slot, slots });
  }
  res.json(out);
});

/* WHICH TARGETING OPTIONS ARE EVEN WORTH OFFERING.
   Per option, per the asker's dates: is it held outright by an exclusivity, or does the projection
   say there is nothing left to promise? Those options grey out at the point of choice, each with the
   reason — a seller should never be allowed to pick a thing the platform already knows it will
   refuse or under-deliver to nothing. A PARTIAL hold never gates a whole property: the property only
   greys when every one of its buckets is unusable. */
app.post('/v2/availability/options', (req, res) => {
  const b = req.body || {};
  const flight = { starts: b.flight?.starts || today(), ends: b.flight?.ends || addDays(today(), 27) };
  const asked = Number(b.goal) || null;
  const advertiser_id = agreement(b.agreement_id)?.advertiser_id;
  const slot = b.format ? slotOf(b.format) : placementById(b.placement)?.accepts?.includes('spot') ? 'preroll' : 'outstream';

  const verdictFor = t => {
    const targeting = normaliseTargeting(t);
    const avail = checkAvailability({ targeting, flight, deal_type: 'impressions',
      exclude_campaign: b.exclude_campaign, placement: b.placement, advertiser_id });
    if (avail.verdict === 'blocked') {
      const bl = avail.blockers[0];
      return { status: 'held', why: `${bl.advertiser} holds this until ${bl.until} — free from ${avail.free_from}` };
    }
    if (asked) {
      const cap = zoneCapacity({ targeting, flight, goal: asked, exclude_campaign: b.exclude_campaign, slot });
      if (cap.history_days && cap.free <= 0) {
        return { status: 'full', why: `Everything this carries (~${cap.per_day.toLocaleString('en-IN')}/day, counted) is already promised in your dates` };
      }
    }
    return { status: 'ok' };
  };

  /* Per property, per kind of viewing: the viewing card greys where every picked property is shut
     for that kind, and a property only greys when every kind on it is. Nothing per named stream —
     nothing is bought by name (1 Nov 2026). */
  const KINDS = ['fast', 'special', 'loop'];
  const out = { properties: {}, buckets: {} };
  for (const p of PROPERTIES) {
    const per = KINDS.map(st => {
      const v = verdictFor({ streams: [st], properties: [p.id] });
      out.buckets[`${p.id}:${st}`] = v;
      return v;
    });
    const open = per.find(v => v.status === 'ok');
    out.properties[p.id] = open ? { status: 'ok' }
      : { status: per.every(v => v.status === 'held') ? 'held' : 'full', why: per[0].why };
  }
  res.json(out);
});

/* ---------- the mock world ---------- */
/* Everything invented is behind mock/. The console boots on the demo scenario; QA (and anyone
   demoing a particular corner) can swap the whole world in one call to /v2/mock/reset. */
mockRoutes(app, { uploads: UPLOADS });
loadScenario(process.env.SCENARIO || 'demo', { uploads: UPLOADS });

/* Nothing answers in HTML (UAT P6): a body that isn't JSON, or a value of a type no route expected,
   comes back as `{ error, hint }` like every other refusal — never a stack trace. */
app.use('/v2', (_req, res) => res.status(404).json({ error: 'NOT_FOUND', hint: 'No such route' }));
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'BODY_NOT_JSON', hint: 'The body must be JSON' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'BODY_TOO_LARGE', hint: 'That request is too large' });
  console.error(err);
  res.status(500).json({ error: 'SERVER_ERROR', hint: 'Something went wrong on our side — nothing was saved' });
});

const PORT = process.env.PORT || 4100;
app.listen(PORT, () => console.log(`Campaign Console → http://localhost:${PORT}`));
