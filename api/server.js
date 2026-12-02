import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

import { ALL, PROPERTIES, PLATFORMS, REGIONS,
  CATEGORIES, RATE_TYPES, PAYMENT_TERMS } from './inventory.js';
import { FORMATS, PLACEMENTS, placementById, placementsFor, byId as formatById, check, reachOf,
  TRACK_EVENTS, trackEventsFor, LANGUAGES, REJECT_REASONS, SLOTS, slotOf, guessFormat,
  EXPOSURE, EXPOSURE_DIALS, DIAL_GROUPS, dialsFor, defaultExposure, checkExposure,
  LAYOUTS, layoutPayload, formatsPayload } from './formats.js';
import { db, nextId, today, addDays, agreement, advertiser, campaign, creative, campaignsOf,
  EMPTY_TARGETING, normaliseTargeting, normaliseCreatives, ROTATIONS, normaliseExposure,
  deriveStatus, surfacesOf, namedFeedsIn, versionState, creativeStatus, normaliseDetails,
  WAITING, rederive, VERSION_KEYS, promotePending } from './store.js';
import { versionOf, finishEncoding, submitForEncoding } from './encode.js';
import { checkAvailability, sharingTheStrip } from './availability.js';
import { mockRoutes, loadScenario } from './mock/index.js';
import { describeCampaign, everyWords } from './describe.js';
import { answerFor, vastFor } from './serve.js';
import { theBook } from './book.js';
import { runReport, reportCsv, seedDelivery, campaignDelivery, saveReport, coverage,
  zoneCapacity, DIMENSIONS, METRICS, dimensionValues } from './reporting.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const here = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(here, '..', 'web')));

/* We host the files, so we keep them. Every screen can then show a creative in place,
   not just the browser session that happened to upload it. */
const UPLOADS = path.join(here, '..', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
app.use('/uploads', express.static(UPLOADS, { maxAge: '1h' }));
// the packaged demo creatives (one of every format × media kind), served so the seed can point at them
app.use('/samples', express.static(path.join(here, '..', 'samples'), { maxAge: '1h' }));

const bad = (res, error, hint) => res.status(422).json({ error, hint });
const user = req => req.get('x-user') || 'abhimanyu.aggarwal';

/* Statuses follow the records and the calendar, so they are re-derived before any answer goes out
   (store.js rederive) — an offer that ended at midnight reads ended on the first request after it. */
app.use('/v2', (_req, _res, next) => { rederive(); next(); });

/* ---------- what we have to sell ---------- */
app.get('/v2/inventory', (_req, res) => res.json(ALL));
app.get('/v2/formats', (_req, res) => res.json({ formats: formatsPayload(), placements: PLACEMENTS, rotations: ROTATIONS,
  exposure: EXPOSURE, dials: EXPOSURE_DIALS, dial_groups: DIAL_GROUPS, layouts: LAYOUTS,
  track_events: TRACK_EVENTS, languages: LANGUAGES, reject_reasons: REJECT_REASONS, slots: SLOTS }));
/* An artwork template, so an agency designs against our geometry instead of discovering it through
   a rejection. SVG rather than PNG on purpose: it opens in Illustrator, Figma, XD and Photoshop,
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
  return r ? res.json(r) : bad(res, 'FORMAT_UNKNOWN');
});

/* ---------- creatives ----------

   30 Nov 2026 (user calls, after a study of Ad Manager, Campaign Manager, DV360, FreeWheel and Meta —
   docs/CREATIVE-INTAKE.md): a creative is checked by the platform, then approved by a person in
   ad-ops, before it may air. A corrected file is a new VERSION of the same creative: the approved one
   keeps airing until the new one is approved, and every version stays in its history. It carries a
   language, labels, a note and the date its offer ends; a website a viewer may open; and — on a video
   spot only — the agency's own pixels. Only a file, a website or the pixels send it back to review. */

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
       while the creative itself can still air (ready, or on its way through review). */
    placeable: !canGo ? [] : db.campaigns.filter(x => !holds(x)
      && x.format === c.format
      && advOf(x) === c.advertiser_id
      && !['complete', 'cancelled'].includes(x.status)).map(brief),
    // deals that could carry a brand-new campaign for it
    deals: !canGo ? [] : db.agreements.filter(a => a.advertiser_id === c.advertiser_id
      && !['complete', 'cancelled'].includes(a.status))
      .map(a => ({ id: a.id, name: a.name, starts: a.starts, ends: a.ends })),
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
  if (format && !formatById(format)) return bad(res, 'FORMAT_UNKNOWN');
  if (!file) return bad(res, 'FILE_REQUIRED');
  const dup = sameFile(file);
  const duplicate_of = dup ? { id: dup.id, name: dup.name } : null;
  if (format) return res.json({ checks: check(format, file), fits: guessFormat(file).fits, duplicate_of });
  const g = guessFormat(file);
  res.json({ ...g, checks: g.fits.find(x => x.format === g.format).checks, duplicate_of });
});

const httpsUrl = u => /^https:\/\/[^\s]+$/i.test(String(u || '').trim());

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
const onAir = c => c.review?.state === 'approved' && !(c.checks || []).some(x => !x.ok);
const isSpot = c => slotOf(c.format) === 'preroll';
const nextVersion = c => Math.max(c.version || 1, c.pending?.version || 0, ...(c.versions || []).map(v => v.version)) + 1;
const note = (c, by, ...changes) => (c.history ||= []).push({ at: Date.now(), by, changes });

/* A new version: a new file, or the same file with a new website or new pixels. If nothing of this
   creative has been approved yet there is nothing on air to protect, so it simply takes the old one's
   place; otherwise it waits beside the approved one, which keeps airing until this is approved. */
function startVersion(c, fields, what, by, approve = false) {
  const at = Date.now();
  const n = nextVersion(c);
  const fresh = fields.file !== undefined;
  const v = {
    ...pick(c, VERSION_KEYS), ...fields, version: n,
    encoding: fresh ? (isSpot(c) ? { state: 'processing', since: at } : null) : c.encoding,
    review: approve ? { state: 'approved', by, at } : { state: 'pending' }, version_by: by, version_at: at, changes: what,
  };
  if (fresh) v.url = null;
  const withSlike = v.encoding?.state === 'processing';
  if (!onAir(c)) {
    c.versions = [...(c.versions || []), { ...pick(c, VERSION_KEYS), retired_at: at, retired: 'replaced before approval' }];
    if (c.pending) c.versions.push({ ...c.pending, retired_at: at, retired: 'replaced' });
    Object.assign(c, v);
    c.pending = null;
    note(c, by, `Version ${n} · ${what.join(' · ')}`);
  } else {
    if (c.pending) c.versions = [...(c.versions || []), { ...c.pending, retired_at: at, retired: 'replaced' }];
    c.pending = v;
    if (approve && !withSlike) promotePending(c, by, `Version ${n} · ${what.join(' · ')} — on air`);
    else note(c, by, `Version ${n} · ${what.join(' · ')} — ${approve ? 'on air once Slike finishes' : 'waits for approval'}; version ${c.version} keeps airing`);
  }
  return n;
}

app.post('/v2/creatives', (req, res) => {
  const b = req.body || {};
  const fmt = formatById(b.format);
  if (!fmt) return bad(res, 'FORMAT_UNKNOWN', 'Pick what kind of ad this is');
  /* A ticker arrives as a strip the client drew. It used to take a typed line too; that path is
     refused by name until the player can draw type on every surface (user call, 1 Nov 2026). */
  const asText = fmt.asset === 'text' && !b.file?.width;
  if (asText) return bad(res, 'TYPED_TEXT_NOT_YET', 'The player cannot draw typed text yet — upload a strip 120 px tall instead');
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

  const at = Date.now(), by = user(req);
  const cr = {
    id: nextId('cr'), format: b.format,
    name: (b.name || file.name || 'untitled').replace(/\.[a-z0-9]+$/i, '').trim().slice(0, 60) || 'untitled',
    advertiser_id: b.advertiser_id,
    language: [], labels: [], notes: '', ends_on: null,
    ...normaliseDetails(b, LANGUAGE_IDS),
    ...meta,
    file, url: null, checks,
    version: 1, version_by: by, version_at: at, changes: ['Uploaded'],
    encoding: fmt.slot === 'preroll' ? { state: 'processing', since: at } : null,
    // saving approves when ad-ops says so (decision 2, 1 Dec 2026) — the uploader is the approver
    review: b.approve ? { state: 'approved', by, at } : { state: 'pending' },
    pending: null, versions: [], archived_at: null,
    uploaded_by: by, created_at: at,
    history: [{ at, by, changes: [b.approve ? 'Uploaded and approved · version 1' : 'Uploaded · version 1'] }],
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
  const n = startVersion(c, { file: b.file, checks, ...meta }, ['New file'], user(req), !!b.approve);
  rederive();
  res.status(201).json({ ...withPending(c), new_version: n });
});

/* Withdraw a replacement that is still waiting — the version on air simply carries on. */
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
  const by = user(req);
  const { errs, meta } = creativeMeta(pick(b, ['landing_url', 'trackers']), c.format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));
  /* Moving a creative to another advertiser is the fix for the commonest intake mistake — the wrong
     name picked at upload. Only while nothing is booked on it, because a campaign already running it
     was checked against the advertiser it had at the time. */
  if (b.advertiser_id && b.advertiser_id !== c.advertiser_id) {
    if (!advertiser(b.advertiser_id)) return bad(res, 'ADVERTISER_UNKNOWN', 'No such advertiser');
    const used = usedBy(c);
    if (used.length) return bad(res, 'CREATIVE_IN_USE',
      `${c.name} is on ${used.length} campaign${used.length > 1 ? 's' : ''}. Take it off those first.`);
    note(c, by, `Advertiser → ${advertiser(b.advertiser_id).name}`);
    c.advertiser_id = b.advertiser_id;
  }

  // what never needs a second look: the creative's own words about itself
  const said = [];
  if (b.name !== undefined) {
    const nm = String(b.name).trim().slice(0, 60);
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

  /* What a viewer meets or what fires: a new website or new pixels are a new version, approved
     before they air. On a replacement still waiting, they simply join it. */
  const base = c.pending || c;
  const moved = Object.keys(meta).filter(k => JSON.stringify(meta[k]) !== JSON.stringify(base[k] ?? (k === 'trackers' ? [] : null)));
  if (moved.length) {
    const what = moved.map(k => k === 'landing_url' ? 'Website changed' : 'Pixels changed');
    if (c.pending && versionState(c.pending) !== 'rejected') {
      Object.assign(c.pending, pick(meta, moved));
      c.pending.changes = [...new Set([...(c.pending.changes || []), ...what])];
      note(c, by, `Version ${c.pending.version} · ${what.join(' · ')}`);
    } else if (!onAir(c) && versionState(c) === 'in review') {
      Object.assign(c, pick(meta, moved));
      note(c, by, `Version ${c.version} · ${what.join(' · ')}`);
    } else {
      startVersion(c, pick(meta, moved), what, by);
    }
  }
  rederive();
  res.json(withPending(c));
});

/* ---------- the review ----------
   Ad-ops approves what the checks passed (user call, 30 Nov 2026: anyone in ad-ops, their own uploads
   included). A reviewer looks at the replacement when one waits, else at the creative itself. */
const awaitingReview = c => {
  if (c.archived_at) return null;
  if (c.pending && versionState(c.pending) === 'in review') return c.pending;
  if (versionState(c) === 'in review') return c;
  return null;
};
const notReviewable = (res, c) => {
  const s = c.pending ? versionState(c.pending) : versionState(c);
  if (s === 'processing') return res.status(409).json({ error: 'STILL_PROCESSING',
    hint: 'Slike is still encoding it — it can be reviewed once that finishes' });
  return res.status(409).json({ error: 'NOTHING_TO_REVIEW', hint: `${c.name} is not waiting for approval` });
};

app.post('/v2/creatives/:id/approve', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const v = awaitingReview(c);
  if (!v) return notReviewable(res, c);
  const at = Date.now(), by = user(req);
  v.review = { state: 'approved', by, at };
  if (v === c.pending) {
    promotePending(c, by, `Approved version ${v.version} — it is now the one that airs`);
  } else {
    note(c, by, `Approved version ${v.version}`);
  }
  rederive();
  res.json(withPending(c));
});

app.post('/v2/creatives/:id/reject', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const b = req.body || {};
  const reason = REJECT_REASONS.find(r => r.id === b.reason);
  if (!reason) return bad(res, 'REASON_REQUIRED', 'Say why — pick a reason, so the fix is obvious');
  const said = String(b.note || '').trim().slice(0, 400);
  if (reason.needs_note && !said) return bad(res, 'NOTE_REQUIRED', 'Say in a line what is wrong');
  const v = awaitingReview(c);
  if (!v) return notReviewable(res, c);
  const at = Date.now(), by = user(req);
  v.review = { state: 'rejected', by, at, reason: reason.id, reason_name: reason.name, note: said || null };
  note(c, by, `Rejected version ${v.version} — ${reason.name}${said ? `: ${said}` : ''}`
    + (v === c.pending ? ` · version ${c.version} keeps airing` : ''));
  rederive();
  res.json(withPending(c));
});

/* ---------- archive ----------
   A creative that has run can never be deleted (its delivery points at it), so the library is kept
   clean by archiving: out of every list and picker, history intact, back in one click. Not while a
   campaign that can still run holds it — that would take it off air behind the seller's back. */
const stillRunning = x => !['complete'].includes(x.status) && x.flight.ends >= today()
  && agreement(x.agreement_id)?.status !== 'cancelled';

app.post('/v2/creatives/:id/:act(archive|restore)', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const by = user(req);
  if (req.params.act === 'archive') {
    if (c.archived_at) return bad(res, 'ALREADY_ARCHIVED');
    const live = usedBy(c).filter(stillRunning);
    if (live.length) return bad(res, 'CREATIVE_IN_USE',
      `${live.map(x => x.name).join(', ')} can still run it — take it off ${live.length > 1 ? 'those campaigns' : 'that campaign'} first`);
    c.archived_at = Date.now(); c.archived_by = by;
    note(c, by, 'Archived');
  } else {
    if (!c.archived_at) return bad(res, 'NOT_ARCHIVED');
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
  db.creatives.splice(i, 1);
  res.json({ ok: true });
});

/* ---------- advertisers ---------- */
app.get('/v2/advertisers', (_req, res) => res.json({ advertisers: db.advertisers }));
app.post('/v2/advertisers', (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return bad(res, 'NAME_REQUIRED');
  const found = db.advertisers.find(a => a.name.toLowerCase() === name.toLowerCase());
  if (found) return res.json(found);
  // the sector is what separates competitors — recorded at intake, where it is known
  const category = CATEGORIES.includes(req.body?.category) ? req.body.category : null;
  const a = { id: nextId('adv'), name, category };
  db.advertisers.push(a);
  res.status(201).json(a);
});

/* ---------- agreements ---------- */
const hydrate = ag => {
  const cs = campaignsOf(ag.id);
  const adv = advertiser(ag.advertiser_id);
  return {
    ...ag,
    advertiser: adv?.name || '',
    category: adv?.category || null,
    campaigns: cs.length,
    delivered: cs.reduce((a, c) => a + (c.delivered || 0), 0),
    goal: cs.reduce((a, c) => a + (c.goal || 0), 0),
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
  agency: (b.agency || '').trim() || null,
  po_number: (b.po_number || '').trim() || null,
  payment_terms: PAYMENT_TERMS.includes(b.payment_terms) ? b.payment_terms : null,
  rate_type: RATE_TYPES.some(r => r.id === b.rate_type) ? b.rate_type : null,
  contact_name: (b.contact_name || '').trim() || null,
});

app.post('/v2/agreements', (req, res) => {
  const b = req.body || {};
  const { advertiser_id, name, starts, ends, value, contact } = b;
  if (!advertiser(advertiser_id)) return bad(res, 'ADVERTISER_REQUIRED', 'Pick or add the advertiser');
  if (!(name || '').trim()) return bad(res, 'NAME_REQUIRED', 'Give the deal a name the client would recognise');
  if (!starts || !ends) return bad(res, 'DATES_REQUIRED');
  if (ends < starts) return bad(res, 'DATES_BACKWARDS', 'The end date is before the start date');
  if (contact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(contact).trim())) {
    return bad(res, 'CONTACT_INVALID', 'That does not look like an email address');
  }
  const ag = {
    id: nextId('ag'), advertiser_id, name: name.trim(), starts, ends,
    value: Number(value) || 0, owner: user(req), contact: (contact || '').trim(),
    ...dealFields(b),
    status: 'draft', created_at: Date.now(),
  };
  db.agreements.push(ag);
  res.status(201).json(ag);
});

app.patch('/v2/agreements/:id', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  const b = req.body || {};
  // the POST path refuses backwards dates; the PATCH path must refuse them too
  const starts = b.starts ?? ag.starts, ends = b.ends ?? ag.ends;
  if (ends < starts) return bad(res, 'DATES_BACKWARDS', 'The end date is before the start date');
  if (b.status !== undefined && !['draft', 'live', 'complete', 'cancelled'].includes(b.status)) {
    return bad(res, 'STATUS_UNKNOWN');
  }
  for (const k of ['name', 'starts', 'ends', 'value', 'contact', 'status',
    'agency', 'po_number', 'payment_terms', 'rate_type', 'contact_name']) {
    if (b[k] !== undefined) ag[k] = b[k];
  }
  res.json(hydrate(ag));
});

/* ---------- campaigns ---------- */

/* What may be put on a campaign (30 Nov 2026): a creative that is ready, or one still on its way
   through Slike and review — the campaign then waits (`awaiting approval`) and airs the moment it is
   approved, so booking never queues behind a reviewer. Never one that was refused, rejected, whose
   offer ended or that is archived; never one of another format. Each refusal names why. */
const WHY_NOT = {
  refused: 'has not passed its checks', rejected: 'was rejected in review',
  ended: 'carries an offer that has ended', archived: 'is archived',
};
function attachRefusal(list, format) {
  for (const a of list) {
    const cr = creative(a.creative_id);
    if (format && cr.format !== format) return ['CREATIVE_WRONG_FORMAT',
      `${cr.name} cannot play here — this campaign plays ${formatById(format)?.name} creatives only`];
    if (WHY_NOT[cr.status]) return ['CREATIVE_NOT_CLEARED', `${cr.name} ${WHY_NOT[cr.status]}, so it cannot be booked`];
  }
  return null;
}

app.post('/v2/agreements/:id/campaigns', (req, res) => {
  const ag = agreement(req.params.id);
  if (!ag) return res.status(404).json({ error: 'AGREEMENT_UNKNOWN' });
  const b = req.body || {};
  const draft = !!b.draft;
  const fmt = formatById(b.format);
  if (!fmt) return bad(res, 'FORMAT_REQUIRED', 'Pick what kind of ad this is');
  if (!['impressions', 'exclusivity'].includes(b.deal_type)) return bad(res, 'DEAL_TYPE_REQUIRED', 'Say how it was sold');
  if (!draft && b.deal_type === 'impressions' && !(Number(b.goal) > 0)) return bad(res, 'GOAL_REQUIRED', 'An impressions deal needs a number');

  // where and when it shows — a property of the campaign, never of the file
  const allowed = placementsFor(b.format);
  const pl = placementById(b.placement) || allowed[0];
  if (!pl || !allowed.some(x => x.id === pl.id)) {
    return bad(res, 'PLACEMENT_NOT_POSSIBLE', `A ${fmt.name.toLowerCase()} cannot run ${pl ? pl.name.toLowerCase() : 'there'}`);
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
  if (badStream) return bad(res, 'STREAM_NOT_POSSIBLE', `A ${fmt.name.toLowerCase()} cannot run on ${badStream}`);
  if (!draft && !targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose what is playing');

  const flight = { starts: b.flight?.starts || ag.starts, ends: b.flight?.ends || ag.ends };
  if (flight.ends < flight.starts) return bad(res, 'DATES_BACKWARDS');

  const avail = checkAvailability({ targeting, flight, deal_type: b.deal_type,
    goal: Number(b.goal) || null, placement: pl.id, advertiser_id: ag.advertiser_id });
  // a draft reserves nothing, so it is never blocked — the check happens when it is activated
  if (!draft && avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });

  const creatives = normaliseCreatives(b).filter(a => creative(a.creative_id));
  const refusal = attachRefusal(creatives, b.format);
  if (refusal) return bad(res, ...refusal);
  const wrongAdv = creatives.find(a => creative(a.creative_id).advertiser_id
    && creative(a.creative_id).advertiser_id !== ag.advertiser_id);
  if (wrongAdv) return bad(res, 'CREATIVE_WRONG_ADVERTISER',
    `${creative(wrongAdv.creative_id).name} belongs to a different advertiser`);
  const rotation = ROTATIONS.some(r => r.id === b.rotation) ? b.rotation : 'even';

  const c = {
    id: nextId('cmp'), agreement_id: ag.id,
    name: (b.name || `${fmt.name} — ${ag.name}`).slice(0, 80),
    format: b.format, deal_type: b.deal_type,
    goal: b.deal_type === 'impressions' ? Number(b.goal) : null,
    note: (b.note || '').trim() || null,
    placement: pl.id, exposure,
    targeting, flight, creatives, rotation,
    delivered: 0,
    status: draft ? 'draft' : deriveStatus({ format: b.format, creatives, goal: b.goal, delivered: 0, targeting }),
    created_at: Date.now(),
    history: [{ at: Date.now(), by: user(req), changes: [draft ? 'Saved as a draft' : 'Campaign booked'] }],
  };
  c.owns = describeCampaign(c);
  db.campaigns.push(c);
  if (!draft) seedDelivery();
  if (!draft && ag.status === 'draft') ag.status = 'live';
  res.status(201).json({ campaign: c, availability: avail });
});

/* THE BOOK — every campaign on every deal, for the Campaigns room (30 Nov 2026): where each one stands
   and the one thing, if any, that needs ad-ops. Derived per request from the records and the counted
   delivery; book.js says how. */
app.get('/v2/campaigns', (_req, res) => res.json({ campaigns: theBook(), today: today() }));

app.get('/v2/campaigns/:id', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  res.json({ ...c, coverage: coverage(c), surfaces: surfacesOf(c.targeting, slotOf(c.format)), layout: layoutPayload(c.format),
    creatives: (c.creatives || []).map(a => ({ ...a, file: creative(a.creative_id) })) });
});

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
const DIAL_WORD = {
  first_at_s: v => `first at ${everyWords(v)}`, hold_s: v => `stays ${v}s`, gap_s: v => `every ${everyWords(v)}`,
  part: v => ({ any: 'anywhere in the programme', first: 'first half only', second: 'second half only' })[v],
  align: v => `${v}`,
  width_pct: v => `${v}% wide`, inset_pct: v => `${v}% clear of the edge`,
  band_h: v => `${v}px band`,
  motion: v => v === 'flip' ? 'holds and flips' : 'slides across',
  speed_px_s: v => `${v} px/s`, direction: v => v === 'ltr' ? 'left to right' : 'right to left',
  opacity: v => `${v}% backing`, entry: v => `appears by ${v === 'none' ? 'cutting in' : v + 'ing in'}`,
};
function diffExposure(a = {}, b = {}) {
  const out = [];
  for (const k of Object.keys(DIAL_WORD)) {
    if (a[k] !== b[k]) out.push(`${DIAL_WORD[k](a[k])} → ${DIAL_WORD[k](b[k])}`);
  }
  return out;
}

/* "19 Nov" — the history reads dates the way every screen does, never as ISO strings */
const dayOf = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const rotationName = id => ROTATIONS.find(r => r.id === id)?.name || id;

/* What moved among the creatives, by name (30 Nov 2026 — the campaign page swaps, adds and removes in
   place, so "Creatives changed" told whoever reads the history nothing). A swap is one creative out
   and another in at the same place; anything else is named as added and removed. */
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
  if (out.length) return out;
  if (was.join() !== now.join()) return ['Creatives reordered'];
  return JSON.stringify(before) !== JSON.stringify(after) ? ['Where or when a creative runs changed'] : [];
}

function diffOf(before, after) {
  const out = [];
  if (before.name !== after.name) out.push(`Renamed to “${after.name}”`);
  if ((before.goal || 0) !== (after.goal || 0)) out.push(`Goal ${(before.goal || 0).toLocaleString('en-IN')} → ${(after.goal || 0).toLocaleString('en-IN')}`);
  if (before.flight.starts !== after.flight.starts || before.flight.ends !== after.flight.ends)
    out.push(`Flight ${dayOf(before.flight.starts)} – ${dayOf(before.flight.ends)} → ${dayOf(after.flight.starts)} – ${dayOf(after.flight.ends)}`);
  if (JSON.stringify(before.targeting) !== JSON.stringify(after.targeting)) out.push('Targeting changed');
  const dials = diffExposure(before.exposure, after.exposure);
  if (dials.length) out.push(`How often it shows — ${dials.join(', ')}`);
  out.push(...creativesDiff(before.creatives, after.creatives));
  if (before.rotation !== after.rotation) out.push(`Rotation ${rotationName(before.rotation)} → ${rotationName(after.rotation)}`);
  return out;
}

app.patch('/v2/campaigns/:id', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  const b = req.body || {};
  if (b.format && b.format !== c.format)
    return bad(res, 'FORMAT_LOCKED', 'What kind of file plays cannot change. Book a new campaign instead.');
  if (b.deal_type && b.deal_type !== c.deal_type)
    return bad(res, 'DEAL_TYPE_LOCKED', 'How it was sold cannot change. Book a new campaign instead.');

  const fmt = formatById(c.format);
  const before = JSON.parse(JSON.stringify(c));
  const next = { ...c };
  for (const k of EDITABLE) if (b[k] !== undefined) next[k] = b[k];

  next.targeting = normaliseTargeting(next.targeting);
  const named = b.targeting !== undefined && namedFeedsIn(b.targeting);
  if (named) return bad(res, 'NAMED_FEEDS_NOT_YET', `Live is bought by property and kind of viewing — ${named} cannot be booked by name`);
  const allowed = placementsFor(c.format);
  const pl = placementById(next.placement) || allowed[0];
  if (!allowed.some(x => x.id === pl.id)) return bad(res, 'PLACEMENT_NOT_POSSIBLE', `A ${fmt.name.toLowerCase()} cannot run ${pl.name.toLowerCase()}`);
  next.placement = pl.id;
  if (b.exposure !== undefined) {
    const wrong = checkExposure(c.format, { ...defaultExposure(c.format), ...b.exposure });
    if (wrong.length) return bad(res, 'SCHEDULE_NOT_POSSIBLE', wrong.join('; '));
  }
  next.exposure = normaliseExposure(next);

  if (c.status !== 'draft' && !next.targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose what is playing');
  if (next.flight.ends < next.flight.starts) return bad(res, 'DATES_BACKWARDS');
  if (c.status !== 'draft' && c.deal_type === 'impressions' && !(Number(next.goal) > 0)) return bad(res, 'GOAL_REQUIRED', 'An impressions deal needs a number');

  // the same clash rule as booking — an edit cannot take what someone else already owns
  const avail = checkAvailability({ targeting: next.targeting, flight: next.flight, deal_type: c.deal_type,
    goal: Number(next.goal) || null, placement: next.placement, exclude_campaign: c.id,
    advertiser_id: agreement(c.agreement_id)?.advertiser_id });
  if (c.status !== 'draft' && avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });
  if (b.creatives !== undefined || b.creative_ids !== undefined) next.creatives = normaliseCreatives(b);
  next.creatives = (next.creatives || []).filter(a => creative(a.creative_id));
  const refusal = attachRefusal(next.creatives, c.format);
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
  if (c.status !== 'draft') return bad(res, 'NOT_A_DRAFT', 'This campaign is already live');
  if (c.deal_type === 'impressions' && !(Number(c.goal) > 0)) return bad(res, 'GOAL_REQUIRED', 'Set the number of impressions first');
  if (!c.targeting.streams.length) return bad(res, 'STREAM_REQUIRED', 'Choose what is playing first');
  if (!(c.creatives || []).length) return bad(res, 'CREATIVE_REQUIRED', 'Attach a creative first');

  const avail = checkAvailability({ targeting: c.targeting, flight: c.flight, deal_type: c.deal_type,
    goal: Number(c.goal) || null, placement: c.placement, exclude_campaign: c.id,
    advertiser_id: agreement(c.agreement_id)?.advertiser_id });
  if (avail.verdict === 'blocked') return res.status(409).json({ error: 'ZONE_ALREADY_PROMISED', availability: avail });

  c.status = 'live';
  c.status = deriveStatus(c);
  seedDelivery();
  (c.history ||= []).push({ at: Date.now(), by: user(req), changes: ['Activated'] });
  const ag = agreement(c.agreement_id);
  if (ag && ag.status === 'draft') ag.status = 'live';
  res.json({ campaign: c, availability: avail });
});

app.post('/v2/campaigns/:id/:action(pause|resume)', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  if (c.status === 'draft') return bad(res, 'IS_A_DRAFT', 'A draft is not delivering, so there is nothing to pause');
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
    const v = list(q[`f_${d.id}`]);
    if (v.length) filters[d.id] = v;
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
app.post('/v2/reports', (req, res) => {
  const r = saveReport({ id: req.body?.id, name: req.body?.name, config: req.body?.config, by: user(req) });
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
app.get('/v2/serve', (req, res) => { const { status, body } = answerFor(req.query || {}); res.status(status).json(body); });
/* The pre-roll break's Special line points here (30 Nov 2026): the player's ad library asks a URL and
   reads XML. Always a 200 — an empty answer is how "none" is said, so the player falls through to the
   next line of its setup — with the decision in a header for whoever is debugging. */
app.get('/v2/serve/preroll', (req, res) => {
  const { body } = answerFor(req.query || {}, 'preroll');
  res.set('x-console-answer', body.answer === 'spot'
    ? `spot; campaign=${body.campaign_id}; creative=${body.creative.id}` : `none; reason=${body.reason}`);
  res.set('x-answered-in-ms', String(body.answered_in_ms));
  res.type('application/xml').send(vastFor(body, `${req.protocol}://${req.get('host')}`));
});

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
  // the SAME defaulted flight as the block check — two answers about two windows would disagree
  out.sharing = slot === 'outstream' ? sharingTheStrip({ targeting, flight, deal_type: b.deal_type,
    exclude_campaign: b.exclude_campaign, exposure: b.exposure }) : null;
  if (out.verdict === 'clear') {
    out.capacity = zoneCapacity({ targeting, flight, goal: Number(b.goal) || null,
      exclude_campaign: b.exclude_campaign, slot });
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

const PORT = process.env.PORT || 4100;
app.listen(PORT, () => console.log(`Campaign Console → http://localhost:${PORT}`));
