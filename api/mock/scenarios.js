/* ═════ mock/scenarios.js — named worlds the platform can be put into. ═════

   A scenario is a starting state with a point to make. QA does not want "a database"; it wants the
   moment before the interesting thing happens — the zone already promised to someone else, the two
   campaigns that have to share, the goal nobody can hit. Each one is a pure function that returns a
   world; the loader clears the store and installs it.

   Adding one is three lines of data and an entry in SCENARIOS. Nothing else in the platform knows
   these exist, which is the point: this file is the only thing to delete on the day the real
   backend arrives.                                                                                 */

import { today, addDays, normaliseTargeting } from '../store.js';
import { advertisers, deal, campaign, creativeRecord, sampleCreatives, reports, placements, OWNER } from './fixtures.js';

const world = () => ({ advertisers: [], agreements: [], campaigns: [], creatives: [], reports: [], placements: placements() });

const attach = (c, cr) => { c.creatives = [{ creative_id: cr.id, share: null, properties: [], platforms: [], starts: null, ends: null }]; };

/* Part-way through a flight, so there is a trend to read rather than a flat line. */
const RUN = () => ({ starts: addDays(today(), -11), ends: addDays(today(), 16) });

/* A moment on a given day, Indian time. Every record is stamped BEFORE the flight it belongs to
   starts (8 Dec 2026, UAT P11): a campaign that has delivered since the 27th was booked before the
   27th, and so was the creative that aired. */
const on = (day, hours = 11) => Date.parse(`${day}T${String(hours).padStart(2, '0')}:00:00+05:30`);
const before = (day, n, hours) => on(addDays(day, -n), hours);

/* ---------- the world the demo opens on ---------- */

function demo() {
  const w = world();
  w.advertisers = advertisers();
  const [maruti, tata, fresh] = w.advertisers;
  const { starts, ends } = RUN();

  // one live exclusivity deal, so the availability block has something to find
  const ag1 = deal({ advertiser_id: fresh.id, name: 'Freshfizz — live cricket',
    starts, ends, value: 3200000, contact: 'media@freshfizz.example', contact_name: 'Rhea Menon',
    agency: 'Madison Media', po_number: 'FF/2026/0814', payment_terms: 'Net 45', rate_type: 'sponsorship',
    status: 'live', created_at: before(starts, 4) });
  w.agreements.push(ag1);
  // Special Live never carries a daypart (principle 4) — an event airs when it airs
  const cmp1 = campaign({ agreement_id: ag1.id, name: 'L-band through the cricket',
    format: 'lband', deal_type: 'exclusivity', goal: null, placement: 'around',
    // the sponsor's moments: live ops shows it at a wicket or a timeout, on top of every 8 minutes
    exposure: { hold_s: 20, gap_s: 480, on_cue: true },
    targeting: normaliseTargeting({ properties: ['cb', 'toi'], streams: ['special'] }),
    flight: { starts, ends }, delivered: 41200, status: 'live', created_at: before(starts, 2, 15) });
  cmp1.history = [{ at: cmp1.created_at, by: OWNER, changes: ['Campaign booked'] }];
  w.campaigns.push(cmp1);

  const ag2 = deal({ advertiser_id: maruti.id, name: 'Arena — year-end push',
    starts, ends, value: 5000000, contact: 'planning@agency.example', contact_name: 'Karan Shah',
    agency: 'GroupM', po_number: 'MSIL/YE/4471', payment_terms: 'Net 30', rate_type: 'cpm',
    status: 'live', created_at: before(starts, 5) });
  w.agreements.push(ag2);
  const cmp2 = campaign({ agreement_id: ag2.id, name: 'Arena banner — news and business',
    format: 'band', goal: 2000000, freq_cap: 3, placement: 'over',
    exposure: { hold_s: 10, gap_s: 300 },
    targeting: normaliseTargeting({ properties: ['toi', 'et'], streams: ['fast'], countries: ['India'] }),
    flight: { starts, ends }, delivered: 486000, status: 'live', created_at: before(starts, 3) });
  w.campaigns.push(cmp2);

  w.agreements.push(deal({ advertiser_id: tata.id, name: 'Tata Punch — teaser',
    starts: addDays(today(), 2), ends: addDays(today(), 16), value: 1800000,
    agency: 'Dentsu', status: 'draft', created_at: Date.now() - 864e5 }));

  w.reports = reports();

  const banner = creativeRecord({ format: 'band', name: 'arena_banner', advertiser_id: maruti.id,
    trackers: [{ event: 'impression', url: 'https://tps.doubleverify.example/visit.jpg?ctx=1' }],
    landing_url: 'https://marutisuzuki.example/arena/offers',   // a tap opens it, so its taps are counted (UAT S3)
    file: { name: 'arena_banner.png', type: 'image/png', bytes: 96_000, width: 1920, height: 320 },
    created_at: before(starts, 4, 16) });
  const ticker = creativeRecord({ format: 'ticker', name: 'Arena — 0% interest', advertiser_id: maruti.id,
    file: { text: 'Maruti Arena. 0% interest till 31 December. Book at your nearest showroom.' },   // typed before the console drew strips — no strip, so it needs a fix
    created_at: Date.now() - 2 * 864e5 });
  const lband = creativeRecord({ format: 'lband', name: 'freshfizz_lband', advertiser_id: fresh.id,
    file: { name: 'freshfizz_lband.png', type: 'image/png', bytes: 218_000, width: 1920, height: 1080 },
    created_at: before(starts, 3, 12) });
  w.creatives.push(banner, ticker, lband);

  // a live campaign delivering with nothing attached is not a state the platform would ever allow
  attach(cmp1, lband);
  attach(cmp2, banner);

  w.creatives.push(...sampleCreatives(w.advertisers));

  cmp2.history = [{ at: cmp2.created_at, by: OWNER, changes: ['Campaign booked'] },
    { at: Date.now() - 36 * 36e5, by: OWNER, changes: ['Goal 15L → 20L', 'Properties + Economic Times'] }];

  /* 30 Nov 2026 — the video spot on pre-roll, and two creatives a colleague added since: a Tata
     L-band saved this morning, and a Hindi cut of the Punch spot that Slike could not encode — the
     library's one "Needs a fix" (1 Dec 2026: saving is the approval, so nothing waits for a person).
     Allocated last, so every older id stays put. */
  const arenaSpot = w.creatives.find(c => c.format === 'spot' && c.advertiser_id === maruti.id);
  arenaSpot.landing_url = 'https://marutisuzuki.example/arena/offers';
  const cmp3 = campaign({ agreement_id: ag2.id, name: 'Arena spot — before the news',
    format: 'spot', goal: 800000, placement: 'preroll', exposure: { midroll: true, postroll: false, skip_after_s: 5 },
    targeting: normaliseTargeting({ properties: ['toi', 'et', 'nbt'], streams: ['fast', 'loop'] }),
    flight: { starts, ends }, status: 'live', created_at: before(starts, 3, 14) });
  cmp3.history = [{ at: cmp3.created_at, by: OWNER, changes: ['Campaign booked'] }];
  attach(cmp3, arenaSpot);
  w.campaigns.push(cmp3);

  const hour = 36e5;
  const PEER = 'neha.kapoor';
  w.creatives.push(creativeRecord({ format: 'lband', name: 'Punch teaser L-band', advertiser_id: tata.id,
    url: '/samples/punch_teaser_lband.png', language: ['en'], labels: ['punch launch'],
    landing_url: 'https://tatamotors.example/punch',
    notes: 'Teaser for the launch week — swap for the price version on day 3.',
    file: { name: 'punch_teaser_lband.png', type: 'image/png', kind: 'image', bytes: 43435, width: 1920, height: 1080 },
    uploaded_by: PEER, created_at: Date.now() - 3 * hour }));
  const failedAt = Date.now() - 20 * hour;
  const slikeSaid = 'Slike could not read the sound track — export it again with AAC sound';
  w.creatives.push(creativeRecord({ format: 'spot', name: 'Punch launch — 15s, Hindi', advertiser_id: tata.id,
    url: '/samples/spot_tata_punch_15s.mp4', language: ['hi'], labels: ['punch launch'],
    landing_url: 'https://tatamotors.example/punch',
    file: { name: 'punch_launch_15s_hindi.mp4', type: 'video/mp4', kind: 'video', bytes: 5851119, duration_s: 15,
      codec: 'avc1', fps: 25, fps_constant: true, width: 1920, height: 1080, audio: true, audio_codec: 'mp4a',
      loudness_lufs: -16.7, poster: '/samples/spot_tata_punch_15s.jpg' },
    encoding: { state: 'failed', at: failedAt, error: slikeSaid },
    uploaded_by: PEER, created_at: Date.now() - 20.2 * hour,
    history: [{ at: Date.now() - 20.2 * hour, by: PEER, changes: ['Uploaded · version 1'] },
      { at: failedAt, by: 'Slike', changes: [`Version 1 could not be encoded — ${slikeSaid}`] }] }));

  /* 30 Nov 2026 — the Campaigns room needs a book with something to say, one campaign per thing it
     flags. Every one sits on a feed no other demo campaign or test books into (NBT Live, Times Now
     Live, Maharashtra Times' events, ET's events), so the counted history of the three above never
     moves. The flags come from real contention, not typed numbers, and hold on any day:
       · NBT Live carries at most 30,000 turns a day; this banner wants ~45,000 → always behind.
       · Times Now Live carries at most 20,000 a day; 2L over nine days is past its whole capacity
         → it ended short, and says how much is owed.
       · Maharashtra Times has no pre-roll line wired → not placed.
       · the weekend banner starts in two days with nothing attached → no creative.
       · the cricket L-band's only creative's offer ends in three days → it runs out mid-flight.
     Both banners run the live Arena banner (cr_1011), so the library's unused banners stay unused.
     Allocated last, so every older id stays put. */
  // booked two days before a flight that has started, yesterday for one still to come
  const bookedFor = f => (f.starts <= today() ? before(f.starts, 2, 17) : Date.now() - 864e5);
  const book = (over, cr) => { const c = campaign({ agreement_id: ag2.id, format: 'band', placement: 'over',
    exposure: { hold_s: 10, gap_s: 300 }, status: 'live', created_at: bookedFor(over.flight), ...over });
    if (cr) attach(c, cr);
    c.history = [{ at: c.created_at, by: OWNER, changes: [c.status === 'draft' ? 'Saved as draft' : 'Campaign booked'] }];
    w.campaigns.push(c); return c; };
  book({ name: 'Arena banner — NBT Live', goal: 1000000,
    targeting: normaliseTargeting({ properties: ['nbt'], streams: ['fast'] }),
    flight: { starts: addDays(today(), -5), ends } }, banner);
  book({ name: 'Arena spot — Maharashtra Times', format: 'spot', placement: 'preroll', exposure: { midroll: false, postroll: false, skip_after_s: 0 }, goal: 300000,
    targeting: normaliseTargeting({ properties: ['mt'], streams: ['special'] }),
    flight: { starts: addDays(today(), -4), ends } }, arenaSpot);
  // sized to what Times Now's loop lives offer over its flight (≈2.2L counted) — it needs a creative, nothing more
  book({ name: 'Arena banner — Times Now weekend', goal: 150000,
    targeting: normaliseTargeting({ properties: ['tn'], streams: ['loop'] }),
    flight: { starts: addDays(today(), 2), ends } });
  book({ name: 'Arena banner — Times Now evenings', goal: 200000,
    targeting: normaliseTargeting({ properties: ['tn'], streams: ['loop'] }),
    flight: { starts, ends: addDays(today(), -3) } }, banner);
  book({ agreement_id: ag1.id, name: 'Christmas week L-band', format: 'lband', placement: 'around',
    exposure: { hold_s: 20, gap_s: 480 }, goal: 400000, status: 'draft',
    targeting: normaliseTargeting({ properties: ['et'], streams: ['special'] }),
    flight: { starts: addDays(today(), 9), ends } });
  lband.ends_on = addDays(today(), 3);
  return w;
}

/* ---------- nothing sold yet ---------- */

function empty() {
  const w = world();
  w.advertisers = advertisers();
  w.creatives = sampleCreatives(w.advertisers);
  return w;
}

/* ---------- one holder owns a zone outright ---------- */

function exclusiveHold() {
  const w = world();
  w.advertisers = advertisers();
  const fresh = w.advertisers[2];
  const { starts, ends } = RUN();
  const ag = deal({ advertiser_id: fresh.id, name: 'Freshfizz — Cricbuzz Special Live',
    starts, ends, value: 4000000, agency: 'Madison Media', rate_type: 'sponsorship',
    status: 'live', created_at: before(starts, 4) });
  w.agreements.push(ag);
  w.campaigns.push(campaign({ agreement_id: ag.id, name: 'Exclusive on Cricbuzz Special Live',
    format: 'lband', deal_type: 'exclusivity', goal: null, placement: 'around',
    exposure: { hold_s: 20, gap_s: 480 },
    targeting: normaliseTargeting({ properties: ['cb'], streams: ['special'] }),
    flight: { starts, ends }, delivered: 62000, status: 'live', created_at: before(starts, 2) }));
  // somebody else who wants the same zone — exclusivity only means anything against another deal
  w.agreements.push(deal({ advertiser_id: w.advertisers[0].id, name: 'Arena — wants the same zone',
    starts, ends, value: 2500000, agency: 'GroupM', status: 'draft', created_at: Date.now() - 864e5 }));
  w.creatives = sampleCreatives(w.advertisers);
  return w;
}

/* ---------- two non-exclusive campaigns on one zone, both reachable ---------- */

function contended() {
  return shared(400000, 300000, 'Shared zone');
}

/* ---------- the same zone, asked for more than it has ---------- */

function overbooked() {
  return shared(60000000, 45000000, 'Overbooked zone');
}

function shared(goalA, goalB, label) {
  const w = world();
  w.advertisers = advertisers();
  const [maruti, tata] = w.advertisers;
  const { starts, ends } = RUN();
  const zone = () => normaliseTargeting({ properties: ['toi', 'et'], streams: ['fast'] });
  for (const [adv, goal, name] of [[maruti, goalA, 'Arena — always on'], [tata, goalB, 'Punch — always on']]) {
    const ag = deal({ advertiser_id: adv.id, name: `${adv.name} — ${label.toLowerCase()}`,
      starts, ends, value: 5000000, agency: 'GroupM', status: 'live', created_at: before(starts, 4) });
    w.agreements.push(ag);
    w.campaigns.push(campaign({ agreement_id: ag.id, name, goal,
      targeting: zone(), flight: { starts, ends }, status: 'live', created_at: before(starts, 2, 11 + w.campaigns.length) }));
  }
  w.creatives = sampleCreatives(w.advertisers);
  for (let i = 0; i < w.campaigns.length; i++) {
    const cr = w.creatives.find(c => c.format === 'band' && c.advertiser_id === w.advertisers[i].id)
      || w.creatives.find(c => c.format === 'band');
    if (cr) attach(w.campaigns[i], cr);
  }
  return w;
}

/* ---------- live, booked, and nothing to run ---------- */

function noCreative() {
  const w = world();
  w.advertisers = advertisers();
  const maruti = w.advertisers[0];
  const { starts, ends } = RUN();
  const ag = deal({ advertiser_id: maruti.id, name: 'Arena — awaiting artwork',
    starts, ends, value: 2000000, agency: 'GroupM', status: 'live', created_at: before(starts, 4) });
  w.agreements.push(ag);
  w.campaigns.push(campaign({ agreement_id: ag.id, name: 'Banner with nothing attached',
    goal: 1000000, targeting: normaliseTargeting({ properties: ['toi'], streams: ['fast'] }),
    flight: { starts, ends }, status: 'live', created_at: before(starts, 2) }));
  w.creatives = sampleCreatives(w.advertisers);
  return w;
}

/* ---------- booked on a property whose live players do not ask us ---------- */

function notPlaced() {
  const w = world();
  w.advertisers = advertisers();
  const maruti = w.advertisers[0];
  const { starts, ends } = RUN();
  const ag = deal({ advertiser_id: maruti.id, name: 'Arena — MensXP push',
    starts, ends, value: 1500000, agency: 'GroupM', status: 'live', created_at: before(starts, 4) });
  w.agreements.push(ag);
  const c = campaign({ agreement_id: ag.id, name: 'Banner on MensXP',
    goal: 800000, targeting: normaliseTargeting({ properties: ['mx'], streams: ['loop'] }),
    flight: { starts, ends }, status: 'live', created_at: before(starts, 2) });
  w.campaigns.push(c);
  w.creatives = sampleCreatives(w.advertisers);
  const cr = w.creatives.find(x => x.format === 'band' && x.advertiser_id === maruti.id)
    || w.creatives.find(x => x.format === 'band');
  if (cr) attach(c, cr);
  return w;
}

export const SCENARIOS = [
  { id: 'demo', name: 'Demo world', what: 'Three advertisers, eight campaigns — one for each thing the Campaigns room flags — and the full creative gallery. What the console opens on.', build: demo },
  { id: 'empty', name: 'Nothing sold yet', what: 'Advertisers and creatives only — no deals, no campaigns, no saved reports, no counted viewing yet. Empty states.', build: empty, viewing: false },
  { id: 'exclusive-hold', name: 'Zone already promised', what: 'One exclusivity campaign owns Special Live on Cricbuzz. Every booking into it must be refused.', build: exclusiveHold },
  { id: 'contended', name: 'Two campaigns, one zone', what: 'Non-exclusive campaigns sharing FAST on TOI and ET. Sharing, and how contested turns split by what each is owed.', build: contended },
  { id: 'overbooked', name: 'Overbooked zone', what: 'The same zone with goals far past capacity, so both run visibly behind.', build: overbooked },
  { id: 'no-creative', name: 'Live with no artwork', what: 'A live campaign with nothing attached — the “no creative” status and its gate.', build: noCreative },
  { id: 'not-placed', name: 'Booked, nowhere to show', what: 'A live campaign on a property whose live players do not carry the Campaign Console line — the “not placed” status.', build: notPlaced },
];

export const scenarioById = id => SCENARIOS.find(s => s.id === id);
