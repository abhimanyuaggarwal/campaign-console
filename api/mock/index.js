/* ═════ mock/index.js — the one seam between the console and a real backend. ═════

   Everything invented lives under this folder. The rest of the API imports behaviour from
   store/availability/reporting and never reaches for a fixture; the day a real backend exists, this
   folder and the three routes below are what gets deleted.

   loadScenario() is also the QA primitive. Resetting to a named world takes milliseconds, so a test
   can start from a known state instead of inheriting whatever the test before it booked. Ids are
   re-issued from the same counter every time, which keeps records addressable (cr_1011 is always the
   Arena banner) and keeps delivery deterministic — the RNG is seeded from the campaign id.         */

import { db, resetIds, normaliseTargeting, normaliseCreatives, normaliseExposure, deriveStatus,
  creativeStatus } from '../store.js';
import { useEncoder } from '../encode.js';
import { mockSlike, forgetSlike } from './slike.js';
import { describeCampaign } from '../describe.js';
import { check } from '../formats.js';
import { seedDelivery, seedViewing } from '../reporting.js';
import { ensureArtwork } from './artwork.js';
import { SCENARIOS, scenarioById } from './scenarios.js';

export { SCENARIOS, scenarioById };

/* Control routes are for the mock. A build pointed at a real backend must not be able to wipe it. */
export const MOCK_CONTROL = process.env.STREAMADS_MOCK !== '0';

let current = null;

export const currentScenario = () => current;

export function loadScenario(id = 'demo', { uploads } = {}) {
  const s = scenarioById(id);
  if (!s) return null;

  forgetSlike();                       // nothing the old world sent to Slike answers into this one
  for (const k of Object.keys(db)) db[k].length = 0;
  resetIds();

  const w = s.build();
  for (const k of Object.keys(w)) db[k].push(...w[k]);

  // creatives first: a campaign's state reads theirs
  if (uploads) ensureArtwork(db.creatives, uploads, check);
  for (const c of db.creatives) {
    if (!c.checks?.length && c.file) c.checks = check(c.format, c.file);
    if (c.pending && !c.pending.checks?.length && c.pending.file) c.pending.checks = check(c.format, c.pending.file);
    c.status = creativeStatus(c);
  }

  for (const ag of db.agreements) ag.history ||= [{ at: ag.created_at, by: ag.owner || 'abhimanyu.aggarwal', changes: ['Deal created'] }];
  for (const c of db.campaigns) {
    c.targeting = normaliseTargeting(c.targeting);
    c.creatives = normaliseCreatives(c);
    c.exposure = normaliseExposure(c);
    c.rotation = c.rotation || 'even';
    // a fixture may not claim a state the platform would never produce
    if (c.status !== 'draft' && c.status !== 'paused') c.status = deriveStatus(c);
    c.owns = describeCampaign(c);
    c.history ||= [{ at: c.created_at, by: c.owner || 'abhimanyu.aggarwal', changes: ['Campaign booked'] }];
  }
  seedDelivery();
  // what the zones offered, counted — a world may have none yet (`empty`), and the fit card then says so
  seedViewing(s.viewing !== false);

  current = s.id;
  return summary();
}

export const summary = () => ({
  scenario: current,
  counts: {
    advertisers: db.advertisers.length, deals: db.agreements.length,
    campaigns: db.campaigns.length, creatives: db.creatives.length, reports: db.reports.length,
  },
});

/* Three routes, all of them about the fixtures rather than the product. */
export function mockRoutes(app, { uploads } = {}) {
  if (!MOCK_CONTROL) return;
  // Slike's pipeline, stood in: a spot's bytes come back "encoded" a moment later (mock/slike.js)
  useEncoder(mockSlike);

  app.get('/v2/mock/scenarios', (_req, res) => res.json({
    current, scenarios: SCENARIOS.map(({ id, name, what }) => ({ id, name, what })),
  }));

  app.get('/v2/mock/state', (_req, res) => res.json(summary()));

  app.post('/v2/mock/reset', (req, res) => {
    const id = req.body?.scenario || 'demo';
    const out = loadScenario(id, { uploads });
    return out ? res.json(out)
      : res.status(422).json({ error: 'SCENARIO_UNKNOWN', hint: SCENARIOS.map(s => s.id).join(', ') });
  });
}
