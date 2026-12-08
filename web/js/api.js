/* ═════ api.js — the whole backend, named. ═════

   Every request the console makes is declared here and nowhere else. Screens call API.deals.get(id),
   not fetch('/v2/agreements/' + id) — so a URL, a verb or a payload shape changes in one file, the
   surface can be read end to end without grepping, and there is a single seam to point at a real
   backend (API.base) or to stand in front of for a test (API.transport).

   Anything not on this page is not an endpoint we have.                                            */

/* Point the console anywhere: same origin by default, a host when one is given. */
const API_BASE = () => (window.STREAMADS_API || '');

/* The one place a request actually leaves. Tests replace this to stub, record or fail a call;
   nothing else in the console knows what a fetch looks like. */
let TRANSPORT = (method, path, body, headers) => api(API_BASE() + path, {
  method,
  headers,
  body: body === undefined ? undefined : (body instanceof Blob || body instanceof ArrayBuffer ? body : JSON.stringify(body)),
});

const GET = p => TRANSPORT('GET', p);
const POST = (p, b) => TRANSPORT('POST', p, b);
const PATCH = (p, b) => TRANSPORT('PATCH', p, b);
const DEL = p => TRANSPORT('DELETE', p);
const q = o => { const s = new URLSearchParams(Object.entries(o || {}).filter(([, v]) => v != null && v !== '')).toString(); return s ? '?' + s : ''; };

const API = {
  get base() { return API_BASE(); },
  /* swap the transport — used by the test harness, never by a screen */
  get transport() { return TRANSPORT; },
  set transport(fn) { TRANSPORT = fn; },

  /* ---------- what we have to sell ---------- */
  inventory: {
    get: () => GET('/v2/inventory'),
  },
  formats: {
    list: () => GET('/v2/formats'),
    reach: (id, params) => GET(`/v2/formats/${id}/reach${q(params)}`),
    templateUrl: id => `${API_BASE()}/v2/formats/${id}/template.svg`,
  },

  /* ---------- who we sell to ---------- */
  advertisers: {
    list: () => GET('/v2/advertisers'),
    create: body => POST('/v2/advertisers', body),
  },

  /* ---------- deals (insertion orders) ---------- */
  deals: {
    list: () => GET('/v2/agreements'),
    get: id => GET(`/v2/agreements/${id}`),
    create: body => POST('/v2/agreements', body),
    update: (id, body) => PATCH(`/v2/agreements/${id}`, body),
    addCampaign: (id, body) => POST(`/v2/agreements/${id}/campaigns`, body),
    close: id => POST(`/v2/agreements/${id}/close`),        // done — only once nothing on it can still run
    cancel: id => POST(`/v2/agreements/${id}/cancel`),      // pulled — everything on it stops today
  },

  /* ---------- campaigns ---------- */
  campaigns: {
    list: () => GET('/v2/campaigns'),     // the book: every campaign on every deal, for the Campaigns room
    get: id => GET(`/v2/campaigns/${id}`),
    update: (id, body) => PATCH(`/v2/campaigns/${id}`, body),
    remove: id => DEL(`/v2/campaigns/${id}`),
    activate: id => POST(`/v2/campaigns/${id}/activate`),
    pause: id => POST(`/v2/campaigns/${id}/pause`),
    resume: id => POST(`/v2/campaigns/${id}/resume`),
    end: id => POST(`/v2/campaigns/${id}/end`),             // stops today, stays on record — never removed once it delivered
    cue: (id, where) => POST(`/v2/campaigns/${id}/cue`, where),   // live ops shows it now: { property, live_kind }
    delivery: id => GET(`/v2/campaigns/${id}/delivery`),
  },

  /* ---------- creatives ---------- */
  creatives: {
    list: () => GET('/v2/creatives'),
    get: id => GET(`/v2/creatives/${id}`),
    preview: (format, file) => POST('/v2/creatives/preview', { format, file }),
    create: body => POST('/v2/creatives', body),
    update: (id, body) => PATCH(`/v2/creatives/${id}`, body),
    remove: id => DEL(`/v2/creatives/${id}`),
    /* the bytes, kept so every screen can show the file in place rather than only the uploader */
    putFile: (id, blob, type, version) => TRANSPORT('PUT', `/v2/creatives/${id}/file${q({ version })}`, blob,
      { 'content-type': type || 'application/octet-stream' }),
    /* The same PUT, with progress — a 300 MB master takes long enough that a silent wait reads as a
       hang. fetch cannot report upload progress, so this one operation rides XMLHttpRequest. It is
       still declared here, and still the only way bytes leave. */
    putFileProgress: (id, blob, type, version, onProgress) => new Promise(resolve => {
      const x = new XMLHttpRequest();
      x.open('PUT', `${API_BASE()}/v2/creatives/${id}/file${q({ version })}`);
      x.setRequestHeader('content-type', type || 'application/octet-stream');
      x.setRequestHeader('x-user', USER);
      x.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total);
      x.onload = () => { let body = null; try { body = JSON.parse(x.responseText); } catch { /* empty */ }
        resolve({ ok: x.status < 300, status: x.status, body }); };
      x.onerror = () => resolve({ ok: false, status: 0, body: { error: 'NETWORK', hint: 'The upload did not reach the server' } });
      x.send(blob);
    }),
    /* a corrected file: a new version of the same creative, checked, and on air once saved */
    replace: (id, body) => POST(`/v2/creatives/${id}/versions`, body),
    withdraw: id => DEL(`/v2/creatives/${id}/pending`),
    archive: id => POST(`/v2/creatives/${id}/archive`),
    restore: id => POST(`/v2/creatives/${id}/restore`),
  },

  /* ---------- booking, before anything is booked ---------- */
  availability: {
    check: body => POST('/v2/availability', body),
    options: body => POST('/v2/availability/options', body),
  },

  /* ---------- reporting ---------- */
  reporting: {
    schema: () => GET('/v2/reporting/schema'),
    values: dim => GET(`/v2/reporting/values/${dim}`),
    run: cfg => POST('/v2/reporting/run', cfg),
    exportUrl: cfg => `${API_BASE()}/v2/reporting/export${q(cfg)}`,
  },
  reports: {
    list: () => GET('/v2/reports'),
    save: body => POST('/v2/reports', body),
    remove: id => DEL(`/v2/reports/${id}`),
  },

  /* ---------- the mock world (goes away with the mock) ---------- */
  mock: {
    scenarios: () => GET('/v2/mock/scenarios'),
    state: () => GET('/v2/mock/state'),
    reset: scenario => POST('/v2/mock/reset', { scenario }),
  },
};
