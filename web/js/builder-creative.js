/* ═════ builder-creative.js — the editor's Schedule and Creatives sections; the library and upload sheets the campaign page shares. ═════
   8 Dec 2026 (walkthrough, user call "fix all of them"): both sections draw run.js's pieces — the same
   rotation, rows (letters, ↑↓, weights, Limits), On screen controls and 30-minute view as the campaign
   page — with the editor's acts, which are kept until Save changes. */

// the editor's acts, by name, for run.js
const H_EDIT = {
  rotate: 'setRotation', dial: 'setDial', move: 'moveAttach', weight: 'bWeight', show: 'selectPreview',
  acts: a => `<button class="link" onclick="peekCreative('${a.creative_id}')">Open</button>
    <button class="link" onclick="bLimits('${a.creative_id}')">Limits</button>
    <button class="link" onclick="bSwap('${a.creative_id}')">Swap</button>
    <button class="link danger" onclick="dropAttach('${a.creative_id}')">Remove</button>`,
};
// the campaign as the editor holds it, and its rows carrying their library record — what run.js draws from
const bCamp = () => ({ format: B.format, rotation: B.rotation, exposure: B.exposure, flight: B.flight, targeting: B.t });
const bRows = () => B.creatives.map(a => ({ ...a, file: S.creatives.find(c => c.id === a.creative_id) })).filter(a => a.file);

function setDial(k, v) {
  closePickers();
  v = clampDial(B.format, k, v);
  if (v === null || B.exposure?.[k] === v) return;
  B.exposure = { ...B.exposure, [k]: v };
  afterDelivery();
}
/* Built from whatever dials the server currently offers, so removing one never leaves the console
   reading a key that no longer exists. */

const defaultExposure = format => {
  const spec = (S.exposure || {})[format];
  if (!spec) return null;
  const out = {};
  (S.dials || []).forEach(d => { if (spec[d.id]) out[d.id] = spec[d.id].def; });
  return out;
};

// a delivery change moves the player, the zone's turn-taking, and whether a clip still fits the hold
function afterDelivery() { paintDeliverySec(); paintAttached(); paintRailPreview(); runAvailability(); }
// a creatives change moves the player and the list of changes (the zone does not care which file plays)
// …and the 30-minute view, whose letters follow the rows
function afterCreatives() { paintDeliverySec(); paintAttached(); paintRailPreview(); syncBook(); }

/* What may go on a campaign: ready, or a spot still with Slike — the campaign then airs it the moment
   Slike finishes. The server says the same (attachRefusal). */
const ATTACHABLE = ['ready', 'processing'];
const UNATTACHABLE_WHY = { 'needs fix': 'needs a fix', ended: 'its offer has ended', archived: 'archived' };

// the rail's player shows the row you pick; only the rows' highlight and the player repaint
function selectPreview(id) {
  B.previewOf = id;
  document.querySelectorAll('#secCreatives .cp-row').forEach(r => r.classList.toggle('on', r.dataset.id === id));
  paintHero();
}

/* Explicit shares are respected; whatever is left over is split between the creatives that have
   none. So setting one to 20% moves the other two to 40% each rather than leaving the total at 86. */

function shareMap(list = B.creatives) {   // the campaign page passes its own list — one rule for both
  const set = list.filter(a => a.share > 0);
  const claimed = set.reduce((t, a) => t + a.share, 0);
  const unset = list.length - set.length;
  const rest = Math.max(0, 100 - claimed);
  const out = {};
  list.forEach(a => {
    out[a.creative_id] = a.share > 0 ? a.share : (unset ? Math.round(rest / unset) : 0);
  });
  return { map: out, claimed, over: claimed > 100 };
}

/* WHAT WON'T PLAY — only the problems, each a fact with its numbers: a strip wider than a still
   frame, a strip that can't finish crawling in the hold, a clip longer than the hold, a property
   no creative may run on. When everything is covered the section says nothing. */
function coverageHtml() {
  const f = fmt();
  const rows = B.creatives.map(a => S.creatives.find(c => c.id === a.creative_id)).filter(Boolean);
  if (!rows.length) return '';
  const out = [];
  const line = (tag, html) => out.push(`<div class="cvr no"><span class="pill red">${tag}</span>${html}</div>`);
  if (f.durations) {
    const have = new Set(rows.map(c => c.file?.duration_s).filter(Boolean));
    const missing = f.durations.filter(d => !have.has(d));
    if (missing.length) line('Gap', `<b>${missing.join('s and ')}s breaks have nothing to play</b>`);
  }
  if (f.artwork && B.exposure) {
    const strips = rows.filter(c => c.file?.width);
    const wide = strips.filter(c => c.file.width > f.artwork.min_width);
    if (B.exposure.motion === 'flip' && wide.length) {
      line('Too wide', `<b>${esc(wide.map(c => c.name).join(', '))}</b> — a held strip shows only the first ${f.artwork.min_width} px`);
    }
    const slow = B.exposure.motion !== 'flip'
      ? strips.filter(c => c.file.width / f.artwork.speed_px_s > B.exposure.hold_s) : [];
    if (slow.length) {
      line('Cut off', `<b>${esc(slow.map(c => c.name).join(', '))}</b> takes
        ${Math.round((slow[0].file.width / f.artwork.speed_px_s) * 10) / 10}s to pass; it is up for ${secShort(B.exposure.hold_s)}`);
    }
  }
  // a clip loops to fill the hold; longer than the hold, a viewer never sees one full pass
  if (B.exposure?.hold_s) {
    const longClips = rows.filter(c => c.file?.kind === 'video' && c.file.duration_s > B.exposure.hold_s + 0.05);
    if (longClips.length) line('Longer than the hold', `<b>${esc(longClips.map(c => c.name).join(', '))}</b>
      runs ${Math.round(Math.max(...longClips.map(c => c.file.duration_s)) * 10) / 10}s; the hold is ${secShort(B.exposure.hold_s)}`);
  }
  if (B.rotation === 'carousel' && rows.length > 1 && B.exposure?.flip_s * 2 > B.exposure?.hold_s) {
    line('Too short', `On screen ${secShort(B.exposure.hold_s)} fits one ${secShort(B.exposure.flip_s)} turn — keep it up ${secShort(B.exposure.flip_s * 2)} or more`);
  }
  const bare = pickedProps().filter(pid => !B.creatives.some(a => !a.properties.length || a.properties.includes(pid)));
  if (bare.length) line('Gap', `<b>${esc(listNames('properties', bare))}</b> — no creative may run there`);
  return out.join('');
}

/* Only one overlay is on screen, so campaigns in the same zone take turns. This is who else wants
   them, and each one's share of a contested turn — known before the cadence is promised, not after. */
function sharingHtml() {
  const sh = B.avail?.sharing;
  if (!sh || !sh.others.length) return '';
  const open = B.shareOpen;
  // contested turns are shared by what each is still owed per day left — the share, not a place in line
  const queue = (sh.queue || []).map(q => `<span class="q ${q.mine ? 'me' : ''}"><i>${q.first ? 'first' : q.pct == null ? '—' : `${q.pct}%`}</i>${esc(q.who)}</span>`).join('');
  const rows = sh.others.slice(0, 4).map(o => `<div class="shrow">
    <b class="ell">${esc(o.advertiser)}</b><span class="n">${secShort(o.hold_s)} / ${secShort(o.gap_s)}</span>
    <span class="pc">${o.share}%</span></div>`).join('');
  return `<div class="sharing ${sh.crowded ? 'crowded' : ''}">
    <div class="shline">
      Strip <b>${sh.combined}%</b> full, with this one
      <span class="${sh.crowded ? 'warn' : 'ok'}">· ${sh.crowded ? `over ${sh.ceiling}% — slots wait` : 'no queue'}</span>
    </div>
    ${queue ? `<div class="queue">${queue}</div>` : ''}
    <button class="link shmore" onclick="B.shareOpen=!B.shareOpen;$('sharingBox').innerHTML=sharingHtml()">${open ? 'Hide' : `Who else (${sh.others.length})`}</button>
    ${open ? rows : ''}
  </div>`;
}

/* The rail's player — big, animated, the selected creative under every current setting. */
function paintHero() {
  const host = $('heroPrev');
  if (!host) return;
  const chosen = B.creatives.find(a => a.creative_id === (B.previewOf || B.creatives[0]?.creative_id));
  const c = chosen && S.creatives.find(x => x.id === chosen.creative_id);
  renderStage(host, B.format, c?.url, c?.file, { bare: true, exposure: B.exposure });
  if ($('heroCap')) $('heroCap').innerHTML = chosen ? previewCapHtml(bRows(), chosen.creative_id) : '';
}

/* ---------- Schedule ----------
   An overlay has no natural start, so somebody says when it appears and how often it comes back. The
   campaign page's controls and 30-minute view, with the editor's acts. A spot has no clock of its own:
   it plays when the stream gives it a moment — so its section is Breaks (9 Dec 2026), the same card the
   campaign page draws: pre-roll as the fact, mid-roll and post-roll as the campaign's choice, Skippable. */
function paintDeliverySec() {
  const el = $('secDelivery');
  if (!el || !fmt()) return;
  if (fmt().slot === 'preroll') {
    el.innerHTML = `<div class="bsh"><h2>Breaks</h2></div>
      ${B.exposure ? onScreenDialsHtml(bCamp(), false, H_EDIT) : ''}`;
    return;
  }
  el.innerHTML = `<div class="bsh"><h2>Schedule</h2></div>
    ${B.exposure ? onScreenDialsHtml(bCamp(), false, H_EDIT) + timelineHtml(bCamp(), bRows()) : ''}`;
  restorePickers();
}

/* ---------- Creatives ----------
   The campaign page's rows and rotation; the same library sheet (with Upload new inside it). A campaign
   may book with none — the Campaigns room then flags it. */
function paintAttached() {
  const el = $('secCreatives');
  if (!el || !fmt()) return;
  const c = bCamp(), list = bRows(), n = list.length, many = n > 1;
  const sm = many && B.rotation === 'share' ? shareMap(B.creatives) : null;
  const sel = list.some(a => a.creative_id === B.previewOf) ? B.previewOf : list[0]?.creative_id;
  el.innerHTML = `<div class="bsh"><h2>Creatives</h2>${n ? `<span class="aside">${n}</span>` : ''}
      <span class="grow"></span>${n ? rotationHtml(c, list, false, H_EDIT) : ''}
      <button class="btn ghost small" id="bAdd" onclick="chooseCreative()">Add creative</button></div>
    ${n ? `<div class="cp-rows ${many ? 'many' : ''}">${list.map((a, i) => creativeRowHtml(c, a, i,
        { many, shares: sm?.map, ended: false, sel: a.creative_id === sel, count: n }, H_EDIT)).join('')}</div>`
      : '<div class="bnone">None</div>'}
    ${sm?.over ? `<div class="cvr no"><span class="pill red">Over</span>Weights come to ${sm.claimed}% — bring them under 100</div>` : ''}
    <div class="cvrline">${coverageHtml()}</div>`;
  restorePickers();
}

/* THE LIBRARY PICKER — one sheet wherever a creative is put on a campaign: the editor's Creatives
   section, and the campaign page's Add creative and Swap (30 Nov 2026). You pick a creative by looking at
   it, not by reading a filename off a dropdown. `ctx` says what fits and what to do with the choice:
     { format, advertiser_id, advertiser, attached: [ids], exposure, single, title, cta(n), onPick(ids), onUpload } */

let PICK = { chosen: [], ctx: null };

function pickCreatives(ctx) {
  PICK = { chosen: [], ctx };
  // the side sheet (2 Dec 2026): the campaign you are choosing for stays in view beside the library
  openSide(`<div class="sh"><h2>${esc(ctx.title)}</h2>
      ${ctx.onUpload ? '<button class="btn ghost small" onclick="closeSheet();PICK.ctx.onUpload()">Upload new</button>' : ''}
      <button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb"><div class="pickgrid" id="pickGrid"></div>
      <div class="smallnote" id="pickNote"></div></div>
    <div class="sf" id="pickFoot"></div>`);
  paintPick();
}

function chooseCreative() {
  const f = fmt();
  pickCreatives({
    format: B.format, advertiser_id: B.agreement.advertiser_id, advertiser: B.agreement.advertiser,
    attached: B.creatives.map(a => a.creative_id), exposure: B.exposure,
    title: `Choose ${anA(f.name)}`, cta: n => (n ? `Add ${n}` : 'Add'),
    onPick: ids => {
      const fresh = ids.filter(id => !B.creatives.some(a => a.creative_id === id));
      B.creatives = fitShares([...B.creatives, ...fresh.map(blankAttach)], fresh);
      afterCreatives();
    },
    onUpload: addNewCreative,
  });
}

// a creative on a campaign with no restrictions of its own: wherever and whenever the campaign runs
const blankAttach = id => ({ creative_id: id, share: null, properties: [], platforms: [], starts: null, ends: null });

/* Every creative of this format that belongs to THIS advertiser, not only the ones that qualify —
   someone who cannot see the file they uploaded yesterday assumes the screen is broken, so the ones
   that cannot run show greyed, with why. Another advertiser's creatives are never in here (8 Dec 2026:
   a one-click "Move to" in this grid put brands on the wrong campaign); one line counts them, and a
   creative uploaded under the wrong name is moved from its own sheet, behind a confirm. */

function paintPick() {
  const grid = $('pickGrid');
  if (!grid || !PICK.ctx) return;
  const x = PICK.ctx;
  // archived creatives are out of every picker
  const all = S.creatives.filter(c => c.format === x.format && c.status !== 'archived');
  const mine = all.filter(c => c.advertiser_id === x.advertiser_id);
  const others = all.length - mine.length;
  const state = c => x.attached.includes(c.id) ? 'on this campaign'
    : ATTACHABLE.includes(c.status) ? 'ok' : (UNATTACHABLE_WHY[c.status] || c.status);
  const kind = typeWord(formatName(x.format));   // banner · ticker · video spot · L-band

  grid.innerHTML = mine.length ? mine.map(c => {
    const st = state(c);
    return `<div class="pcard ${st === 'ok' ? '' : 'off'} ${PICK.chosen.includes(c.id) ? 'on' : ''}"
      ${st === 'ok' ? `onclick="togglePick('${c.id}')" role="button" tabindex="0"` : ''}>
      <span class="pprev" id="pp-${c.id}"></span>
      <span class="pn ell">${esc(c.name)}</span>
      ${st === 'ok' ? `<span class="ptick">✓</span>${c.status !== 'ready'
          ? '<span class="pwait">Processing</span>' : ''}`
        : `<span class="pwhy">${esc(st)}</span>`}
    </div>`;
  }).join('') : `<div class="smallnote">No ${esc(kind)}s for ${esc(x.advertiser)} yet.</div>`;

  mine.forEach(c => renderStage($(`pp-${c.id}`), c.format, c.url, c.file,
    { bare: true, still: true, exposure: x.exposure }));
  $('pickNote').textContent = !others ? ''
    : others === 1 ? `1 ${kind} belongs to another advertiser` : `${others} ${kind}s belong to other advertisers`;
  const n = PICK.chosen.length;
  $('pickFoot').innerHTML = `<button class="btn ghost" onclick="closeSheet()">Cancel</button>
    <button class="btn" onclick="pickDone()" ${n ? '' : 'disabled'}>${esc(x.cta(n))}</button>`;
}

// one at a time when swapping; any number when adding
function togglePick(id) {
  const on = PICK.chosen.includes(id);
  PICK.chosen = PICK.ctx?.single ? (on ? [] : [id]) : on ? PICK.chosen.filter(x => x !== id) : [...PICK.chosen, id];
  paintPick();
}

function pickDone() {
  const { chosen, ctx } = PICK;
  closeSheet();
  if (chosen.length) ctx.onPick(chosen);
}

/* A file you need mid-campaign should cost one dialog, not a detour. Upload straight into the
   campaign: the ad type and the advertiser are the campaign's, so the sheet asks for the files and
   nothing else. Several at once; each passing one is handed back — a spot still with Slike too, and
   the campaign airs it the moment Slike finishes. Shared by the builder and the campaign page. */
function uploadCreatives({ format, advertiser_id, advertiser, onSaved }) {
  const name = formatName(format);
  const u = makeUploader({
    id: 'inline', mode: 'inline', format, advertiser_id: advertiser_id || '',
    onSaved: list => { closeSheet(); onSaved(list); },
    onCancel: () => closeSheet(),
  });
  openSheet(`<div class="sh"><h2>Upload ${esc(typeWord(name))}s for ${esc(advertiser)}</h2>
      <button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb"><div id="up-inline"></div></div>
    <div class="sf upfoot" id="upfoot-inline"></div>`, true);
  upPaint(u);
}

function addNewCreative() {
  uploadCreatives({ format: B.format, advertiser_id: B.agreement.advertiser_id, advertiser: B.agreement.advertiser,
    onSaved: list => list.forEach(c => addAttach(c.id)) });
}

function moveAttach(id, dir) {
  const i = B.creatives.findIndex(a => a.creative_id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= B.creatives.length) return;
  [B.creatives[i], B.creatives[j]] = [B.creatives[j], B.creatives[i]];
  afterCreatives();
}

function addAttach(id) {
  if (!B.creatives.some(a => a.creative_id === id)) B.creatives = fitShares([...B.creatives, blankAttach(id)], [id]);
  B.previewOf = id;      // show what was just added
  closePickers(); afterCreatives();
}

/* SWAP — one creative for another at the same place, keeping its weight and its limits (the campaign
   page's Swap; 9 Dec 2026: the editor's rows had no Swap). An upload swaps its first file in and adds
   any others after it. */
function bSwap(id) {
  const into = newId => B.creatives.map(a => (a.creative_id === id ? { ...a, creative_id: newId } : a));
  const done = list => { B.creatives = list; afterCreatives(); };
  pickCreatives({
    format: B.format, advertiser_id: B.agreement.advertiser_id, advertiser: B.agreement.advertiser,
    attached: B.creatives.map(a => a.creative_id), exposure: B.exposure, single: true,
    title: `Swap ${S.creatives.find(c => c.id === id)?.name || ''} for…`, cta: () => 'Swap in',
    onPick: ([newId]) => { B.previewOf = newId; done(into(newId)); },
    onUpload: () => uploadCreatives({ format: B.format, advertiser_id: B.agreement.advertiser_id, advertiser: B.agreement.advertiser,
      onSaved: list => {
        if (!list.length) return;
        const more = list.slice(1).map(c => c.id).filter(x => !B.creatives.some(a => a.creative_id === x));
        B.previewOf = list[0].id;
        done(fitShares([...into(list[0].id), ...more.map(blankAttach)], more));
      } }),
  });
}

function dropAttach(id) { B.creatives = fitShares(B.creatives.filter(a => a.creative_id !== id)); afterCreatives(); }

function setRotation(r) {
  if (r === B.rotation) return;
  B.rotation = r;
  const turn = r === 'carousel' && carouselExposure(bCamp());   // keeps two turns inside the hold
  if (turn) { B.exposure = turn; afterDelivery(); } else afterCreatives();
}

// a weight typed on its row (run.js weightEdit) wins, the others share the rest; null is Escape
function bWeight(id, v) {
  if (v === null) return paintAttached();
  const r = reweigh(B.creatives, id, Math.round(Number(v)));
  if (r.why) { toast(r.why, true); return paintAttached(); }
  B.creatives = r.list;
  afterCreatives();
}

// where and when one creative may run inside the campaign — the campaign page opens the same sheet
function bLimits(id) {
  const a = B.creatives.find(x => x.creative_id === id);
  const c = S.creatives.find(x => x.id === id);
  if (!a || !c) return;
  limitsSheet(a, { name: c.name, flight: B.flight, format: B.format, properties: pickedProps(), platforms: placedOn(B.surfaces),
    onDone: next => { Object.assign(a, next); afterCreatives(); } });
}
