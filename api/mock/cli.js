/* ═════ mock/cli.js — put the running console into a named world. ═════

   npm run scenario                 list them
   npm run scenario overbooked      load one, then reload the browser tab                            */

const BASE = process.env.BASE || 'http://localhost:4100';
const want = process.argv[2];

const reach = async (path, init) => {
  try { const r = await fetch(BASE + path, init); return { ok: r.ok, body: await r.json() }; }
  catch { console.log(`Nothing answering at ${BASE}. Start it with:  npm run v2`); process.exit(2); }
};

const { body: list } = await reach('/v2/mock/scenarios');

if (!want) {
  console.log(`\nScenarios (currently: ${list.current})\n`);
  for (const s of list.scenarios) console.log(`  ${s.id.padEnd(16)} ${s.what}`);
  console.log('\n  npm run scenario <id>\n');
  process.exit(0);
}

const r = await reach('/v2/mock/reset', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario: want }),
});
if (!r.ok) { console.log(`No scenario called "${want}". One of: ${list.scenarios.map(s => s.id).join(', ')}`); process.exit(1); }

const c = r.body.counts;
console.log(`\n  ${r.body.scenario} loaded — ${c.deals} deals, ${c.campaigns} campaigns, ${c.creatives} creatives. Reload the tab.\n`);
