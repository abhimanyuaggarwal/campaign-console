import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

import { ALL, PROPERTIES, PLATFORMS, REGIONS,
  CATEGORIES, RATE_TYPES, PAYMENT_TERMS } from './inventory.js';
import { FORMATS, PLACEMENTS, placementById, placementsFor, byId as formatById, check, reachOf,
  TRACK_EVENTS, trackEventsFor,
  EXPOSURE, EXPOSURE_DIALS, DIAL_GROUPS, dialsFor, defaultExposure, checkExposure,
  LAYOUTS, layoutPayload, formatsPayload } from './formats.js';
import { db, nextId, today, addDays, agreement, advertiser, campaign, creative, campaignsOf,
  EMPTY_TARGETING, normaliseTargeting, normaliseCreatives, ROTATIONS, normaliseExposure,
  deriveStatus, surfacesOf, namedFeedsIn } from './store.js';
import { checkAvailability, sharingTheStrip } from './availability.js';
import { mockRoutes, loadScenario } from './mock/index.js';
import { describeCampaign, everyWords } from './describe.js';
import { answerFor } from './serve.js';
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

/* ---------- what we have to sell ---------- */
app.get('/v2/inventory', (_req, res) => res.json(ALL));
app.get('/v2/formats', (_req, res) => res.json({ formats: formatsPayload(), placements: PLACEMENTS, rotations: ROTATIONS,
  exposure: EXPOSURE, dials: EXPOSURE_DIALS, dial_groups: DIAL_GROUPS, layouts: LAYOUTS,
  track_events: TRACK_EVENTS }));
/* An artwork template, so an agency designs against our geometry instead of discovering it through
   a rejection. SVG rather than PNG on purpose: it opens in Illustrator, Figma, XD and Photoshop,
   it carries the measurements as text, and the designer can place it as a guide layer at any scale. */
app.get('/v2/formats/:id/template.svg', (req, res) => {
  const f = formatById(req.params.id);
  if (!f) return res.status(404).json({ error: 'FORMAT_UNKNOWN' });
  const fp = formatsPayload().find(x => x.id === f.id);
  const [W, H] = f.id === 'lband' ? [1920, 1080]
    : fp.artwork ? [fp.artwork.min_width, fp.artwork.height] : [1920, 320];
  const label = (x, y, t, size = 26, fill = '#5B6B67', anchor = 'start', weight = 500) =>
    `<text x="${x}" y="${y}" font-family="Helvetica,Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${t}</text>`;

  let body;
  if (f.id === 'lband') {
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
  ${label(24, H - 22, `StreamAds · ${f.name} artwork template · ${W} × ${H} · PNG or JPG, RGB, under ${Math.round((fp.artwork?.max_bytes || f.max_bytes) / 1024)} KB`, 22, '#8B9995')}
</svg>`;
  res.type('image/svg+xml');
  res.setHeader('content-disposition', `attachment; filename="streamads-${f.id}-template.svg"`);
  res.send(svg);
});

app.get('/v2/formats/:id/reach', (req, res) => {
  const r = reachOf(req.params.id);
  return r ? res.json(r) : bad(res, 'FORMAT_UNKNOWN');
});

/* ---------- creatives ---------- */
app.get('/v2/creatives', (_req, res) => res.json({
  creatives: db.creatives.map(c => ({ ...c, used_by: db.campaigns.filter(x => (x.creatives || []).some(a => a.creative_id === c.id)).length })),
}));

/* A creative is only ever asked two things: where is it running, and where else could it go.
   Both are answered here, because the server is the only thing that knows every campaign. */
app.get('/v2/creatives/:id', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const advOf = x => agreement(x.agreement_id)?.advertiser_id;
  const brief = x => ({ id: x.id, name: x.name, status: x.status, format: x.format,
    agreement_id: x.agreement_id, agreement: agreement(x.agreement_id)?.name || '',
    flight: x.flight, deal_type: x.deal_type, goal: x.goal, delivered: x.delivered, owns: x.owns });
  const holds = x => (x.creatives || []).some(a => a.creative_id === c.id);

  res.json({
    ...c,
    reach: reachOf(c.format),
    used_by: db.campaigns.filter(holds).map(brief),
    /* Where else it may go: same advertiser (a creative can only run on its own advertiser's deals),
       same format (the file physically cannot play anywhere else), and still open to changes. */
    placeable: db.campaigns.filter(x => !holds(x)
      && x.format === c.format
      && advOf(x) === c.advertiser_id
      && !['complete', 'cancelled'].includes(x.status)).map(brief),
    // deals that could carry a brand-new campaign for it
    deals: db.agreements.filter(a => a.advertiser_id === c.advertiser_id
      && !['complete', 'cancelled'].includes(a.status))
      .map(a => ({ id: a.id, name: a.name, starts: a.starts, ends: a.ends })),
  });
});

app.post('/v2/creatives/preview', (req, res) => {
  const { format, file } = req.body || {};
  if (!formatById(format)) return bad(res, 'FORMAT_UNKNOWN');
  if (!file) return bad(res, 'FILE_REQUIRED');
  res.json({ checks: check(format, file) });
});

const httpsUrl = u => /^https:\/\/[^\s]+$/i.test(String(u || '').trim());

/* Everything the record carries besides the file. Validated here so the UI cannot be the only guard. */
function creativeMeta(b, format) {
  const errs = [];
  const allowed = trackEventsFor(format).map(e => e.id);
  const trackers = (b.trackers || [])
    .map(t => ({ event: t.event, url: String(t.url || '').trim() }))
    .filter(t => t.url);
  for (const t of trackers) {
    if (!allowed.includes(t.event)) errs.push(`${t.event} is not an event this format can fire`);
    if (!httpsUrl(t.url)) errs.push(`The ${t.event} pixel must be a full https:// address`);
  }
  return { errs, meta: { trackers } };
}

app.post('/v2/creatives', (req, res) => {
  const { format, name } = req.body || {};
  const fmt = formatById(format);
  if (!fmt) return bad(res, 'FORMAT_UNKNOWN', 'Pick what kind of ad this is');
  /* A ticker arrives as a strip the client drew. It used to take a typed line too; that path is
     refused by name until the player can draw type on every surface (user call, 1 Nov 2026). */
  const asText = fmt.asset === 'text' && !req.body?.file?.width;
  if (asText) return bad(res, 'TYPED_TEXT_NOT_YET', 'The player cannot draw typed text yet — upload a strip 120 px tall instead');
  const file = req.body?.file;
  if (!file) return bad(res, 'FILE_REQUIRED', 'Drop a file first');
  const checks = check(format, file);
  const failed = checks.filter(c => !c.ok);
  if (failed.length) {
    return res.status(422).json({
      error: 'CREATIVE_NOT_ACCEPTABLE', checks,
      hint: failed.map(f => `${f.label}: ${f.detail}`).join(' · '),
    });
  }
  const b = req.body || {};
  if (!advertiser(b.advertiser_id)) return bad(res, 'ADVERTISER_REQUIRED',
    'Say whose ad this is — a creative can only run on that advertiser\u2019s deals');
  const { errs, meta } = creativeMeta(b, format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));

  const cr = {
    id: nextId('cr'), format,
    name: (name || file.name || file.text || 'untitled').replace(/\.[a-z0-9]+$/i, '').slice(0, 60),
    advertiser_id: b.advertiser_id,
    ...meta,
    file, checks, status: checks.every(x => x.ok) ? 'ready' : 'refused',
    uploaded_by: user(req), created_at: Date.now(),
  };
  db.creatives.push(cr);
  res.status(201).json(cr);
});

const EXT = { 'video/mp4': 'mp4', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' };

app.put('/v2/creatives/:id/file', express.raw({ type: '*/*', limit: '120mb' }), (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const ext = EXT[c.file?.type] || 'bin';
  const name = `${c.id}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), req.body);
  c.url = `/uploads/${name}`;
  res.json({ ok: true, url: c.url });
});

app.patch('/v2/creatives/:id', (req, res) => {
  const c = creative(req.params.id);
  if (!c) return res.status(404).json({ error: 'CREATIVE_UNKNOWN' });
  const b = req.body || {};
  const { errs, meta } = creativeMeta({ ...c, ...b }, c.format);
  if (errs.length) return bad(res, 'CREATIVE_DETAILS_INVALID', errs.join(' · '));
  if (b.name !== undefined) c.name = String(b.name).trim().slice(0, 60) || c.name;
  /* Moving a creative to another advertiser is the fix for the commonest intake mistake — the wrong
     name picked at upload. Only while nothing is booked on it, because a campaign already running it
     was checked against the advertiser it had at the time. */
  if (b.advertiser_id && b.advertiser_id !== c.advertiser_id) {
    if (!advertiser(b.advertiser_id)) return bad(res, 'ADVERTISER_UNKNOWN', 'No such advertiser');
    const used = db.campaigns.filter(x => (x.creatives || []).some(a => a.creative_id === c.id));
    if (used.length) return bad(res, 'CREATIVE_IN_USE',
      `${c.name} is on ${used.length} campaign${used.length > 1 ? 's' : ''}. Take it off those first.`);
    c.advertiser_id = b.advertiser_id;
  }
  Object.assign(c, meta);
  res.json(c);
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
  const notCleared = creatives.find(a => creative(a.creative_id).status !== 'ready');
  if (notCleared) return bad(res, 'CREATIVE_NOT_CLEARED',
    `${creative(notCleared.creative_id).name} has not passed its checks, so it cannot be booked`);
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
    status: draft ? 'draft' : deriveStatus({ creatives, goal: b.goal, delivered: 0, targeting }),
    created_at: Date.now(),
    history: [{ at: Date.now(), by: user(req), changes: [draft ? 'Saved as a draft' : 'Campaign booked'] }],
  };
  c.owns = describeCampaign(c);
  db.campaigns.push(c);
  if (!draft) seedDelivery();
  if (!draft && ag.status === 'draft') ag.status = 'live';
  res.status(201).json({ campaign: c, availability: avail });
});

app.get('/v2/campaigns/:id', (req, res) => {
  const c = campaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'CAMPAIGN_UNKNOWN' });
  res.json({ ...c, coverage: coverage(c), surfaces: surfacesOf(c.targeting), layout: layoutPayload(c.format),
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

function diffOf(before, after) {
  const out = [];
  if (before.name !== after.name) out.push(`Renamed to “${after.name}”`);
  if ((before.goal || 0) !== (after.goal || 0)) out.push(`Goal ${(before.goal || 0).toLocaleString('en-IN')} → ${(after.goal || 0).toLocaleString('en-IN')}`);
  if (before.flight.starts !== after.flight.starts || before.flight.ends !== after.flight.ends)
    out.push(`Flight ${before.flight.starts}→${before.flight.ends} becomes ${after.flight.starts}→${after.flight.ends}`);
  if (JSON.stringify(before.targeting) !== JSON.stringify(after.targeting)) out.push('Targeting changed');
  const dials = diffExposure(before.exposure, after.exposure);
  if (dials.length) out.push(`How often it shows — ${dials.join(', ')}`);
  if (JSON.stringify(before.creatives) !== JSON.stringify(after.creatives)) out.push('Creatives changed');
  if (before.rotation !== after.rotation) out.push(`Rotation ${before.rotation} → ${after.rotation}`);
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
  const stillBad = next.creatives.find(a => creative(a.creative_id).status !== 'ready');
  if (stillBad) return bad(res, 'CREATIVE_NOT_CLEARED',
    `${creative(stillBad.creative_id).name} has not passed its checks, so it cannot be booked`);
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
  // the SAME defaulted flight as the block check — two answers about two windows would disagree
  out.sharing = sharingTheStrip({ targeting, flight, deal_type: b.deal_type,
    exclude_campaign: b.exclude_campaign, exposure: b.exposure });
  if (out.verdict === 'clear') {
    out.capacity = zoneCapacity({ targeting, flight, goal: Number(b.goal) || null,
      exclude_campaign: b.exclude_campaign });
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

  const verdictFor = t => {
    const targeting = normaliseTargeting(t);
    const avail = checkAvailability({ targeting, flight, deal_type: 'impressions',
      exclude_campaign: b.exclude_campaign, placement: b.placement, advertiser_id });
    if (avail.verdict === 'blocked') {
      const bl = avail.blockers[0];
      return { status: 'held', why: `${bl.advertiser} holds this until ${bl.until} — free from ${avail.free_from}` };
    }
    if (asked) {
      const cap = zoneCapacity({ targeting, flight, goal: asked, exclude_campaign: b.exclude_campaign });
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
