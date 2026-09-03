/* ═════ test/harness.js — what a test case is, and what it gets to work with. ═════

   A case here is a record, not just a function. It carries an id, the journey it belongs to, and
   given/when/then in the words a reviewer would use — so the same file that runs also prints the
   test plan (npm run test:doc). One source, so the plan can never drift from the suite.

   Two surfaces:
     · api — talks HTTP only. Milliseconds, no browser. This is where rules belong.
     · ui  — drives the console in headless Chrome. This is where journeys belong.

   Each case names the scenario it needs. The runner resets the world to it before the case runs, so
   nothing inherits what the case before it booked.                                                 */

const CASES = [];

export const test = spec => {
  const c = { surface: 'ui', scenario: 'demo', tags: [], ...spec };
  if (!c.id || !c.title || !c.run) throw new Error('a case needs id, title and run: ' + JSON.stringify(spec.id || spec.title));
  if (CASES.some(x => x.id === c.id)) throw new Error('duplicate case id: ' + c.id);
  c.tags = [c.surface, ...c.tags];
  CASES.push(c);
  return c;
};

export const cases = () => CASES;

/* ---------- assertions ---------- */

export class Failed extends Error {}

const show = v => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 160 ? s.slice(0, 157) + '…' : s;
};

export const expect = (actual, label = 'value') => ({
  toBe(want) { if (actual !== want) throw new Failed(`${label}: expected ${show(want)}, got ${show(actual)}`); },
  toEqual(want) {
    if (JSON.stringify(actual) !== JSON.stringify(want)) throw new Failed(`${label}: expected ${show(want)}, got ${show(actual)}`);
  },
  toContain(want) {
    const hay = typeof actual === 'string' ? actual : JSON.stringify(actual);
    if (!hay?.includes(want)) throw new Failed(`${label}: ${show(hay)} does not contain ${show(want)}`);
  },
  toBeTruthy() { if (!actual) throw new Failed(`${label}: expected something, got ${show(actual)}`); },
  toBeFalsy() { if (actual) throw new Failed(`${label}: expected nothing, got ${show(actual)}`); },
  toBeAtLeast(n) { if (!(Number(actual) >= n)) throw new Failed(`${label}: expected at least ${n}, got ${show(actual)}`); },
  toBeAtMost(n) { if (!(Number(actual) <= n)) throw new Failed(`${label}: expected at most ${n}, got ${show(actual)}`); },
  toBeBetween(a, b) {
    const v = Number(actual);
    if (!(v >= a && v <= b)) throw new Failed(`${label}: expected ${a}–${b}, got ${show(actual)}`);
  },
});

/* ---------- the HTTP client the api cases use ---------- */

export function httpClient(base) {
  const call = async (method, path, body, headers) => {
    const r = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-user': 'qa@streamads', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let out = null;
    try { out = await r.json(); } catch { /* an empty body is fine */ }
    return { ok: r.ok, status: r.status, body: out };
  };
  return {
    get: p => call('GET', p),
    post: (p, b) => call('POST', p, b),
    patch: (p, b) => call('PATCH', p, b),
    del: p => call('DELETE', p),
    raw: (method, p, b, h) => call(method, p, b, h),
  };
}

export const wait = ms => new Promise(r => setTimeout(r, ms));
