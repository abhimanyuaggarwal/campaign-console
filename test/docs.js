/* ═════ test/docs.js — print the test plan from the suite itself. ═════

   node v2/test/docs.js   →   v2/TEST-CASES.md

   The plan is generated, never written by hand, so it cannot drift from what actually runs. A case
   deleted from a spec disappears from the plan; a case added shows up in it.                       */

import { writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { cases } from './harness.js';
import { SCENARIOS } from '../api/mock/scenarios.js';

const here = dirname(fileURLToPath(import.meta.url));
for (const f of readdirSync(join(here, 'specs')).filter(f => f.endsWith('.spec.js')).sort()) {
  await import(pathToFileURL(join(here, 'specs', f)).href);
}

const all = cases();
const journeys = [...new Set(all.map(c => c.journey))];
const out = [];

out.push('# Test cases');
out.push('');
out.push('Generated from `v2/test/specs/*.spec.js` — run `npm run test:doc` to refresh. Do not edit by hand.');
out.push('');
out.push(`${all.length} cases across ${journeys.length} journeys. ` +
  `${all.filter(c => c.surface === 'api').length} run over HTTP alone (about half a second for the lot); ` +
  `${all.filter(c => c.surface === 'ui').length} drive the console in headless Chrome.`);
out.push('');

out.push('## How to run');
out.push('');
out.push('```');
out.push('npm run v2                 # the server must be up — the suite talks to a real one');
out.push('npm test                   # everything');
out.push('npm run test:api           # rules only, no browser');
out.push('npm run test:smoke         # the set that must be green before a demo');
out.push('npm test -- --grep AV-02   # one case');
out.push('npm test -- --headed       # watch it happen');
out.push('```');
out.push('');
out.push('A failing UI case leaves a screenshot in `v2/test/failures/<id>.png`.');
out.push('');

out.push('## Starting states');
out.push('');
out.push('Each case names the world it needs. The runner loads it before the case runs, so no case ');
out.push('inherits what the one before it booked.');
out.push('');
out.push('| Scenario | What it is | Cases |');
out.push('|---|---|---|');
for (const s of SCENARIOS) {
  const used = all.filter(c => c.scenario === s.id).map(c => c.id);
  out.push(`| \`${s.id}\` | ${s.what} | ${used.length ? used.join(', ') : '—'} |`);
}
out.push('');

for (const j of journeys) {
  out.push(`## ${j}`);
  out.push('');
  out.push('| ID | Case | Given | When | Then | Starts from | Where |');
  out.push('|---|---|---|---|---|---|---|');
  for (const c of all.filter(x => x.journey === j)) {
    out.push(`| **${c.id}** | ${c.title} | ${c.given || '—'} | ${c.when || '—'} | ${c.then || '—'} | \`${c.scenario}\` | ${c.surface === 'api' ? 'HTTP' : 'Console'} |`);
  }
  out.push('');
}

const smoke = all.filter(c => c.tags.includes('smoke'));
out.push('## The smoke set');
out.push('');
out.push(`${smoke.length} cases, one per rule that would make a demo embarrassing if it broke. \`npm run test:smoke\`.`);
out.push('');
out.push(smoke.map(c => `- **${c.id}** — ${c.title}`).join('\n'));
out.push('');

const path = join(here, '..', 'TEST-CASES.md');
writeFileSync(path, out.join('\n'));
console.log(`${all.length} cases → ${path}`);
