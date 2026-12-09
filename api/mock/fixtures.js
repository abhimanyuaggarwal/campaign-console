/* ═════ mock/fixtures.js — every piece of made-up data in one place. ═════

   Nothing in here is logic. These are the records a scenario is assembled from: the advertisers we
   demo with, the deals they signed, the campaigns underneath, the creatives on file. Behaviour lives
   in store/availability/reporting; this file only says what exists.

   Two rules keep the fixtures usable as a test bed:
     · Dates are relative to today, so a scenario is never stale.
     · Ids are allocated in a fixed order, so cr_1011 is the same banner on every reset — tests and
       screenshots can address records by id and delivery stays deterministic (the RNG is seeded
       from the campaign id).                                                                       */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { nextId, today, addDays, normaliseTargeting } from '../store.js';
import { encodedNow } from './slike.js';

const OWNER = 'abhimanyu.aggarwal';
const here = dirname(fileURLToPath(import.meta.url));

/* The packaged demo creatives — one of every format × media kind — read from a manifest so they are
   always present to preview, not lost with the process. Files are served from /samples. */
export const SAMPLE_CREATIVES = (() => {
  try { return JSON.parse(readFileSync(join(here, '..', 'sample-creatives.json'), 'utf8')); }
  catch { return []; }
})();

/* ---------- the people we sell to ---------- */

export function advertisers() {
  return [
    { id: nextId('adv'), name: 'Maruti Suzuki', category: 'Auto' },
    { id: nextId('adv'), name: 'Tata Motors', category: 'Auto' },
    { id: nextId('adv'), name: 'Freshfizz', category: 'FMCG' },
  ];
}

/* ---------- deals ---------- */

export const deal = (over = {}) => ({
  id: nextId('ag'), advertiser_id: null, name: 'Untitled deal',
  starts: today(), ends: addDays(today(), 27), value: 1000000, owner: OWNER,
  contact: '', contact_name: '', agency: '', po_number: '', payment_terms: 'Net 30',
  rate_type: 'cpm', status: 'draft', created_at: Date.now(), ...over,
});

/* ---------- campaigns ---------- */

export const campaign = (over = {}) => ({
  id: nextId('cmp'), agreement_id: null, name: 'Untitled campaign',
  format: 'band', deal_type: 'impressions', goal: 1000000, pacing: 'even', freq_cap: null,
  placement: 'over', exposure: { hold_s: 10, gap_s: 300 },
  targeting: normaliseTargeting({}), flight: { starts: today(), ends: addDays(today(), 27) },
  creatives: [], delivered: 0, status: 'draft', created_at: Date.now(), ...over,
});

/* ---------- creatives ---------- */

/* A seeded creative is one that has already been through intake: checked, saved by ad-ops (saving is
   the approval), and — for a spot — encoded by Slike. A fixture that wants another state says so with
   `encoding`. */
export const creativeRecord = (over = {}) => {
  const at = over.created_at || Date.now();
  const by = over.uploaded_by || OWNER;
  return {
    id: nextId('cr'), format: 'band', name: 'untitled', advertiser_id: null, trackers: [],
    file: null, url: null, checks: [], status: 'ready', uploaded_by: by, created_at: at,
    language: [], labels: [], notes: '', ends_on: null, landing_url: null,
    version: 1, version_by: by, version_at: at, changes: ['Uploaded'],
    encoding: null, pending: null, versions: [], archived_at: null,
    history: [{ at, by, changes: ['Uploaded · version 1'] }],
    ...over,
  };
};

/* The gallery: one ready creative of every format × media kind, always here to preview. */
export function sampleCreatives(advs) {
  const out = [];
  for (const s of SAMPLE_CREATIVES) {
    const adv = advs.find(a => a.name === s.adv);
    if (!adv) continue;
    out.push(creativeRecord({
      format: s.format, name: s.name, advertiser_id: adv.id,
      file: s.text ? { text: s.text } : s.file, url: s.url || null,
      landing_url: s.landing_url || null, language: s.language || [], labels: s.labels || [],
      encoding: s.format === 'spot' ? encodedNow(s.url) : null,
      // the house gallery predates every seeded flight, so what aired existed on the day it aired
      created_at: Date.now() - 20 * 864e5,
    }));
  }
  return out;
}

/* ---------- saved reports ---------- */

export function reports() {
  return [
    { id: nextId('rep'), name: 'Delivery by day and campaign', by: OWNER,
      created_at: Date.now() - 5 * 864e5, updated_at: Date.now() - 5 * 864e5,
      config: { range: '14', dimensions: ['day', 'campaign'], metrics: ['imps', 'completes'], filters: {} } },
    { id: nextId('rep'), name: 'Where it ran — property and partner', by: OWNER,
      created_at: Date.now() - 2 * 864e5, updated_at: Date.now() - 2 * 864e5,
      config: { range: '30', dimensions: ['property', 'partner'], metrics: ['imps', 'completes'], filters: {} } },
  ];
}

/* ---------- where the Player Console asks us ---------- */
/* The live surfaces whose ad setup carries the Campaign Console line. Six properties wired on all
   five phase-1 platforms; Gadgets Now and Speaking Tree on the web only (their apps carry no live
   player); MensXP not at all — so the demo world shows every state a surface can be in. */
export function placements() {
  const WEB = ['desktop', 'mweb', 'amp'], APPS = ['android', 'ios'];
  const SHORT = { toi: 'TOI', et: 'ET', nbt: 'NBT', mt: 'MT', cb: 'Cricbuzz', tn: 'Times Now', gn: 'Gadgets Now', st: 'Speaking Tree' };
  const out = [];
  const wire = (property, platforms) => platforms.forEach(platform =>
    out.push({ property, platform, setup: `${SHORT[property]} · live player`, since: addDays(today(), -20) }));
  for (const p of ['toi', 'et', 'nbt', 'mt', 'cb', 'tn']) wire(p, [...WEB, ...APPS]);
  wire('gn', WEB);
  wire('st', WEB);
  /* The pre-roll break's line (30 Nov 2026) is wired separately, per surface: the four news and
     sport properties on every platform, Maharashtra Times not yet — so a spot bought there reads
     "not placed" while an overlay bought there airs. */
  for (const property of ['toi', 'et', 'nbt', 'cb', 'tn']) for (const platform of [...WEB, ...APPS]) {
    out.push({ property, platform, slot: 'preroll', setup: `${SHORT[property]} · live pre-roll`, since: addDays(today(), -6) });
  }
  /* The stream's own breaks (9 Dec 2026): the mid-roll line fires on the stream's markers and the
     post-roll line when a Special Live event ends — each its own line, wired after the pre-roll's.
     TOI, ET, Cricbuzz and Times Now carry both on every platform; NBT takes pre-roll only so far, so a
     spot that took mid-roll there says so on its campaign. */
  for (const property of ['toi', 'et', 'cb', 'tn']) for (const platform of [...WEB, ...APPS]) {
    out.push({ property, platform, slot: 'midroll', setup: `${SHORT[property]} · live mid-roll`, since: addDays(today(), -2) });
    out.push({ property, platform, slot: 'postroll', setup: `${SHORT[property]} · live post-roll`, since: addDays(today(), -2) });
  }
  return out;
}

export { OWNER };
