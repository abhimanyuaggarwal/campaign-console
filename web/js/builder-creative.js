/* ═════ builder-creative.js — steps 3–4: creatives film, rotation, rhythm ribbon, review. ═════ */

function setDial(k, v) {
  const spec = (S.exposure || {})[B.format]?.[k];
  const d = (S.dials || []).find(x => x.id === k);
  let next = v;
  if (d?.kind !== 'choice') {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return;
    next = Math.min(spec.max, Math.max(spec.min, n));
    if (next !== n) toast(`${spec.min}–${spec.max} seconds only`);
  }
  B.exposure = { ...B.exposure, [k]: next };
  closePickers();
  stepCreative(); runAvailability();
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

/* Editing reuses the builder. Format and deal type are shown locked, because both were the
   basis of the availability check and of the creative already attached. */

/* What may go on a campaign (30 Nov 2026): ready, or on its way through Slike and review — the
   campaign then waits and airs the moment ad-ops approves. The server says the same (attachRefusal). */
const ATTACHABLE = ['ready', 'in review', 'processing'];
const UNATTACHABLE_WHY = { refused: 'did not pass its checks', rejected: 'rejected in review',
  ended: 'its offer has ended', archived: 'archived' };

function filmItem(a, i) {
  const c = S.creatives.find(x => x.id === a.creative_id);
  if (!c) return '';
  const sel = (B.previewOf || B.creatives[0]?.creative_id) === a.creative_id;
  const many = B.creatives.length > 1;
  /* The rotation's controls live ON the cards it orders: in turn-order the number grows arrows,
     in a set split the percentage IS the button that edits it — never a setting hidden elsewhere. */
  let badge = '';
  if (many && B.rotation === 'order') badge = `<span class="fnum">
      <i class="fmv" onclick="event.stopPropagation();moveAttach('${a.creative_id}',-1)">‹</i>${i + 1}<i class="fmv" onclick="event.stopPropagation();moveAttach('${a.creative_id}',1)">›</i></span>`;
  else if (many && B.rotation === 'share') badge = `<span class="fshare edit"
      onclick="event.stopPropagation();editAttach('${a.creative_id}')">${sharePct(a)}% ✎</span>`;
  else if (many) badge = `<span class="fshare">${evenPct()}</span>`;
  return `<button class="filmcard ${sel ? 'sel' : ''}" onclick="selectPreview('${a.creative_id}')">
    <span class="fprev" id="cp-${a.creative_id}"></span>
    ${badge}
    <span class="fname ell">${esc(c.name)}</span>
    ${c.status !== 'ready' ? `<span class="fwait">${c.status === 'processing' ? 'Processing' : 'In review'}</span>` : ''}
    <span class="fx" onclick="event.stopPropagation();dropAttach('${a.creative_id}')">✕</span>
  </button>`;
}

/* What a viewer actually gets over successive showings/* What a viewer actually gets over successive showings — the question the rotation setting answers,
   answered with the creatives in front of you rather than with a paragraph. */

function sequenceHtml() {
  const names = B.creatives.map(a => S.creatives.find(c => c.id === a.creative_id)?.name || '?');
  if (names.length < 2) return '';
  if (B.rotation === 'order') {
    const seq = [0, 1, 2, 3].map(n => names[n % names.length]);
    return `<div class="seq">${seq.map((n, i) => `<span><i>${i + 1}${['st', 'nd', 'rd'][i] || 'th'}</i>${esc(n)}</span>`).join('')}<span class="more">then round again</span></div>`;
  }
  if (B.rotation === 'share') {
    const sm = shareMap();
    return `<div class="seq">${B.creatives.map(a => `<span><i>${sm.map[a.creative_id]}%</i>${esc(S.creatives.find(c => c.id === a.creative_id)?.name || '')}</span>`).join('')}</div>`;
  }
  return `<div class="seq"><span class="more">Picked at random each time — over the whole run they land near ${evenPct()} each.</span></div>`;
}

/* The strip thumbnails render still; the hero animates. */

function paintFilm() {
  B.creatives.forEach(a => {
    const c = S.creatives.find(x => x.id === a.creative_id);
    if (c) renderStage($(`cp-${a.creative_id}`), c.format, c.url, c.file,
      { bare: true, still: true, exposure: B.exposure });
  });
}

function selectPreview(id) { B.previewOf = id; stepCreative(); }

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

const sharePct = a => shareMap().map[a.creative_id] ?? 0;

const evenPct = () => `${Math.round(100 / Math.max(1, B.creatives.length))}%`;

function coverageHtml() {
  const f = fmt();
  const rows = B.creatives.map(a => S.creatives.find(c => c.id === a.creative_id)).filter(Boolean);
  if (!rows.length) return '<div class="smallnote">Nothing attached yet.</div>';
  const out = [];
  if (f.durations) {
    const have = new Set(rows.map(c => c.file?.duration_s).filter(Boolean));
    const missing = f.durations.filter(d => !have.has(d));
    out.push(`<div class="cvr ok"><span class="pill green">Covered</span>
      ${f.durations.filter(d => have.has(d)).join('s · ')}s slots</div>`);
    if (missing.length) out.push(`<div class="cvr no"><span class="pill red">Gap</span>
      <b>${missing.join('s and ')}s breaks have nothing to play.</b>
      Add a film of that length, or those breaks go to someone else.</div>`);
  }
  if (f.artwork && B.exposure) {
    const strips = rows.filter(c => c.file?.width);
    const wide = strips.filter(c => c.file.width > f.artwork.min_width);
    if (B.exposure.motion === 'flip' && wide.length) {
      out.push(`<div class="cvr no"><span class="pill red">Mismatch</span>
        <b>${esc(wide.map(c => c.name).join(', '))}</b> ${wide.length > 1 ? 'are' : 'is'} wider than the frame.
        A strip that holds still can only ever show the first ${f.artwork.min_width} px —
        set it to slide across, or supply a strip exactly ${f.artwork.min_width} px wide.</div>`);
    }
    const slow = B.exposure.motion !== 'flip'
      ? strips.filter(c => c.file.width / f.artwork.speed_px_s > B.exposure.hold_s) : [];
    if (slow.length) {
      out.push(`<div class="cvr no"><span class="pill red">Cut off</span>
        <b>${esc(slow.map(c => c.name).join(', '))}</b> takes
        ${Math.round((slow[0].file.width / f.artwork.speed_px_s) * 10) / 10}s to pass, but the strip is only
        up for ${B.exposure.hold_s}s — the end of the message never appears. Hold it longer, or send a shorter strip.</div>`);
    }
    if (strips.length && !wide.length + !slow.length) { /* both clear */ }
  }
  // a clip loops to fill the hold; if it is longer than the hold, a viewer never sees one full pass
  if (B.exposure?.hold_s) {
    const longClips = rows.filter(c => c.file?.kind === 'video' && c.file.duration_s > B.exposure.hold_s + 0.05);
    if (longClips.length) out.push(`<div class="cvr no"><span class="pill red">Longer than the hold</span>
      <b>${esc(longClips.map(c => c.name).join(', '))}</b> ${longClips.length > 1 ? 'run' : 'runs'}
      ${Math.round(Math.max(...longClips.map(c => c.file.duration_s)) * 10) / 10}s, but the hold is only ${B.exposure.hold_s}s —
      a viewer never sees one full pass. Hold it longer, or send a shorter clip.</div>`);
  }
  const props = B.propMode === 'all' ? S.inv.properties.map(p => p.id) : B.t.properties;
  const bare = props.filter(pid => !B.creatives.some(a => !a.properties.length || a.properties.includes(pid)));
  out.push(bare.length
    ? `<div class="cvr no"><span class="pill red">Gap</span>
        <b>${esc(listNames('properties', bare))}</b> has no creative that may run on it.</div>`
    : '<div class="cvr ok"><span class="pill green">Covered</span> Every property has at least one eligible creative.</div>');
  return out.join('');
}

/* Seconds are what is stored; minutes are what a person says. Show whichever reads better. */

const secLabel = v => v % 60 === 0 && v >= 60
  ? `${v / 60} min`
  : v > 60 ? `${Math.floor(v / 60)} min ${v % 60} s` : `${v} seconds`;


/* The four dials, plus what they add up to. An overlay has no natural start, so somebody has to say
   when it appears and how often it comes back — this is that decision, made once, at booking. */
/* Only one overlay is on screen, so campaigns in the same zone take turns. This is who else is in
   the queue — what a seller needs before promising a cadence, not after. */

function sharingHtml() {
  const sh = B.avail?.sharing;
  if (!sh || !sh.others.length) return '';
  const open = B.shareOpen;
  const queue = (sh.queue || []).map((q, i) => `<span class="q ${q.mine ? 'me' : ''}"><i>${i + 1}</i>${esc(q.who)}</span>`).join('');
  const rows = sh.others.slice(0, 4).map(o => `<div class="shrow">
    <b class="ell">${esc(o.advertiser)}</b><span class="n">${o.hold_s}s / ${secLabel(o.gap_s)}</span>
    <span class="pc">${o.share}%</span></div>`).join('');
  return `<div class="sharing ${sh.crowded ? 'crowded' : ''}">
    <div class="shline">
      <b>${sh.combined}%</b> of the strip, yours included
      <span class="${sh.crowded ? 'warn' : 'ok'}">· ${sh.crowded ? `busy over ${sh.ceiling}%` : 'no waiting'}</span>
    </div>
    ${queue ? `<div class="queue">${queue}</div>` : ''}
    <button class="link shmore" onclick="B.shareOpen=!B.shareOpen;stepCreative()">${open ? 'Hide' : `Who else (${sh.others.length})`}</button>
    ${open ? rows : ''}
  </div>`;
}

const DIAL_LABEL = {
  first_at_s: v => secLabel(v),
  hold_s: v => `${v} seconds`,
  gap_s: v => secLabel(v),
  width_pct: v => v === 100 ? 'Full width' : `${v}%`,
  inset_pct: v => v === 0 ? 'Flush' : `${v}%`,
  band_h: v => `${v} px`,
  speed_px_s: v => ({ 150: 'Slow', 200: 'Normal', 250: 'Fast' }[v] ? `${{ 150: 'Slow', 200: 'Normal', 250: 'Fast' }[v]} · ${v} px/s` : `${v} px/s`),
  opacity: v => v === 100 ? 'Solid' : `${v}% · see-through`,
};

const dialLabel = (d, v) => d.kind === 'choice' ? (d.labels?.[v] || v)
  : (DIAL_LABEL[d.id] ? DIAL_LABEL[d.id](v) : `${v}${d.unit ? ' ' + d.unit : ''}`);

/* Every dial the format offers, grouped, with the ones asked for every time in front and the rest a
   click away. Nothing is dropped to make room — a client who wants it can have it. */
/* Each setting is a ROW — its name, then its control — the way the Player Console lays out a break's
   delivery settings. The two values that matter lead; where it sits follows as a fact (the player's layout, with its preview);
   the derived line sits under the rows as their consequence; the rare dials sit behind a single
   "Fine-tune", never a "More" per group. */

function rhythmHtml() {
  const e = B.exposure, spec = (S.exposure || {})[B.format];
  if (!e || !spec) return '';
  const dflt = defaultExposure(B.format) || {};
  const mine = (S.dials || []).filter(d => (!d.only || d.only.includes(B.format)) && spec[d.id]);
  const byId = id => mine.find(d => d.id === id);

  /* a short choice is the segmented control; anything longer is a picker, with the door left open
     for a number nobody thought to suggest */
  const ctl = d => {
    const sp = spec[d.id];
    if (d.kind === 'choice' && sp.options.length <= 3) {
      return `<div class="seg small">${sp.options.map(v => `<button class="${e[d.id] === v ? 'on' : ''}"
          onclick="setDial('${d.id}','${v}')">${esc(dialLabel(d, v))}</button>`).join('')}</div>`;
    }
    return pickerHtml(`pk-${d.id}`, dialLabel(d, e[d.id]), 0, null,
      sp.options.map(v => `<button class="opt${e[d.id] === v ? ' on' : ''}"
        onclick="setDial('${d.id}',${typeof v === 'string' ? `'${v}'` : v})">
        <span class="nm">${esc(dialLabel(d, v))}</span></button>`).join(''),
      d.kind === 'choice' ? '' : `<div class="custom">
        <label>Custom</label>
        <input type="number" id="cu-${d.id}" min="${sp.min}" max="${sp.max}" value="${e[d.id]}"
          onkeydown="if(event.key===\'Enter\'){event.preventDefault();setDial(\'${d.id}\',this.value)}">
        <span class="u">${esc(d.unit || '')}</span>
        <button class="btn ghost small" onclick="setDial('${d.id}',$('cu-${d.id}').value)">Set</button></div>`);
  };
  const row = d => d ? `<div class="rule"><label>${esc(d.name)}</label><div class="rctl">${ctl(d)}</div></div>` : '';

  // arithmetic on the dials: the first showing, then one more every gap, inside a half-hour view
  const first = e.first_at_s ?? 0;
  const times = !e.gap_s || first > 1800 ? 0 : 1 + Math.floor((1800 - first) / e.gap_s);
  const lead = [byId('first_at_s'), byId('hold_s'), byId('gap_s'), byId('motion')].map(row).join('');

  /* Where it sits is the player's layout (1 Nov 2026, user call): a fact with a preview, never a
     dial — a seller choosing corners would have one channel behave differently every eight minutes. */
  const lay = fmt()?.layout;
  const place = lay ? `<div class="rule"><label>Drawn as</label><div class="rctl fact">${esc(lay.name)}
      <span>· the player's layout — set per surface, never sold</span></div></div>` : '';

  const rest = mine.filter(d => d.advanced);
  const open = B.moreOpen?.all;
  const changedHidden = rest.filter(d => e[d.id] !== dflt[d.id]).length;
  const fine = rest.length ? `<div class="finetune">
    <button class="link" onclick="toggleMore('all')">${open ? 'Hide fine-tuning' : 'Fine-tune'}${!open && changedHidden ? ` \u00b7 ${changedHidden} changed` : ''}</button>
    ${open ? `<div class="rules">${rest.map(row).join('')}</div>` : ''}
  </div>` : '';

  return `<div class="rules">${lead}${place}</div>
    <div class="rnote">A half-hour viewer meets it ${times === 0 ? 'never' : times === 1 ? 'once' : `${times} times`}</div>${fine}${layoutCardsHtml(B.format)}`;
}

/* Every dial as a pill on the preview. One click = the next option, and the player redraws — the
   fastest way to learn what a setting does is to watch it happen. */

function toggleRibbon() { B.ribbonOpen = !B.ribbonOpen; renderRail(); }

function ribbonHtml() {
  const e = B.exposure, spec = (S.exposure || {})[B.format];
  if (!e || !spec) return '';
  const mine = (S.dials || []).filter(d => (!d.only || d.only.includes(B.format)) && spec[d.id]);
  return `<div class="ribbon">
    ${mine.map(d => `<button class="rbt" onclick="cycleDial('${d.id}')">
        <i>${esc(d.name)}</i><b>${esc(dialLabel(d, e[d.id]))}</b></button>`).join('')}
    <span class="rbnote">click a pill · the player shows it</span>
  </div>`;
}

function cycleDial(id) {
  const spec = (S.exposure || {})[B.format]?.[id];
  if (!spec) return;
  const i = spec.options.indexOf(B.exposure[id]);
  const next = spec.options[(i + 1) % spec.options.length];
  B.exposure = { ...B.exposure, [id]: next };
  B.heroPulse = true;
  stepCreative(); runAvailability();
}

function toggleMore(g) { B.moreOpen = { ...(B.moreOpen || {}), [g]: !B.moreOpen?.[g] }; stepCreative(); }

function resetDials() { B.exposure = { ...defaultExposure(B.format) }; stepCreative(); runAvailability(); }

/* The hero — big, animated, reflecting the selected creative and every current setting. It is the
   thing that makes the dials concrete, so it gets the room. */

function paintHero() {
  const host = $('heroPrev');
  if (!host) return;
  const chosen = B.creatives.find(a => a.creative_id === (B.previewOf || B.creatives[0]?.creative_id));
  const c = chosen && S.creatives.find(x => x.id === chosen.creative_id);
  renderStage(host, B.format, c?.url, c?.file, { bare: true, exposure: B.exposure });
  if (B.heroPulse) {
    B.heroPulse = false;
    const st = host.querySelector('.stage');
    if (st) { st.classList.add('pulse'); setTimeout(() => st.classList.remove('pulse'), 350); }
  }
}

function stepCreative() {
  const f = fmt();
  const usable = S.creatives.filter(c => c.format === B.format
    && c.advertiser_id === B.agreement.advertiser_id
    && ATTACHABLE.includes(c.status) && !B.creatives.some(a => a.creative_id === c.id));
  const rot = S.rotations || [];
  const sm = B.rotation === 'share' ? shareMap() : null;
  const many = B.creatives.length > 1;

  $('buildBody').innerHTML = `
    <div class="rsflow">
      <section class="rsb">
        <div class="rsh"><h2>The creative</h2>
          <span>${B.creatives.length ? `${B.creatives.length} attached` : 'none yet'}</span></div>
        <div class="film">
          ${B.creatives.map(filmItem).join('')}
          <div class="filmadd">
            <button class="btn ghost block" onclick="chooseCreative()">Choose existing${usable.length ? ` · ${usable.length}` : ''}</button>
            <button class="btn ghost block" onclick="addNewCreative()">Upload new</button>
          </div>
        </div>
        ${B.creatives.length ? `<div class="cvrline">${coverageHtml()}</div>` : ''}
      </section>

      ${many ? `<section class="rsb">
        <div class="rsh"><h2>Which one shows each time</h2></div>
        <div class="seg">${rot.map(r => `
          <button class="${B.rotation === r.id ? 'on' : ''}" onclick="setRotation('${r.id}')">${esc(r.name)}</button>`).join('')}</div>
        <div class="smallnote">${esc(rot.find(r => r.id === B.rotation)?.what || '')}</div>
        ${sequenceHtml()}
        ${sm?.over ? `<div class="cvr no"><span class="pill red">Over</span>
          The shares come to ${sm.claimed}%. Bring them under 100.</div>` : ''}
      </section>` : ''}

      ${f.slot === 'preroll' ? `<section class="rsb">
        <div class="rsh"><h2>When it plays</h2></div>
        <div class="rules"><div class="rule"><label>Plays</label><div class="rctl fact">Once, as the viewer arrives
          <span>· before the live stream, with sound</span></div></div>
          <div class="rule"><label>Skippable</label><div class="rctl fact">As the player's pre-roll is set
          <span>· the break's setting in the Player Console, never the file's</span></div></div></div>
      </section>` : `<section class="rsb">
        <div class="rsh"><h2>How often it shows</h2>
          ${(S.dials || []).some(d => B.exposure && d.id in B.exposure && B.exposure[d.id] !== (defaultExposure(B.format) || {})[d.id])
            ? `<button class="link" onclick="resetDials()">Reset</button>` : ''}</div>
        ${rhythmHtml()}
      </section>`}
    </div>`;

  restorePickers();
  paintFilm();
  renderRail();   // the rail hosts the hero preview on this step
}

/* THE LIBRARY PICKER — one sheet wherever a creative is put on a campaign: the builder's creative
   step, and the campaign page's Add creative and Swap (30 Nov 2026). You pick a creative by looking at
   it, not by reading a filename off a dropdown. `ctx` says what fits and what to do with the choice:
     { format, advertiser_id, advertiser, attached: [ids], exposure, single, title, cta(n), onPick(ids), onUpload } */

let PICK = { chosen: [], ctx: null };

function pickCreatives(ctx) {
  PICK = { chosen: [], ctx };
  openSheet(`<div class="sh"><h2>${esc(ctx.title)}</h2>
      ${ctx.onUpload ? '<button class="btn ghost small" onclick="closeSheet();PICK.ctx.onUpload()">Upload new</button>' : ''}
      <button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb"><div class="pickgrid" id="pickGrid"></div>
      <div class="smallnote" id="pickNote"></div></div>
    <div class="sf" id="pickFoot"></div>`, true);
  paintPick();
}

const anA = name => `${/^[aeiou]|^l-/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}`;

function chooseCreative() {
  const f = fmt();
  pickCreatives({
    format: B.format, advertiser_id: B.agreement.advertiser_id, advertiser: B.agreement.advertiser,
    attached: B.creatives.map(a => a.creative_id), exposure: B.exposure,
    title: `Choose ${anA(f.name)}`, cta: n => (n ? `Add ${n}` : 'Add'),
    onPick: ids => {
      ids.forEach(id => { if (!B.creatives.some(a => a.creative_id === id)) B.creatives.push(blankAttach(id)); });
      stepCreative(); runAvailability();
    },
    onUpload: addNewCreative,
  });
}

// a creative on a campaign with no restrictions of its own: wherever and whenever the campaign runs
const blankAttach = id => ({ creative_id: id, share: null, properties: [], platforms: [], starts: null, ends: null });

/* Show EVERY creative of this format, not only the ones that happen to qualify. Someone who cannot
   see the file they uploaded yesterday assumes the screen is broken; showing it greyed, with the
   reason and the fix, is the difference between a dead end and a next step. */

function paintPick() {
  const grid = $('pickGrid');
  if (!grid || !PICK.ctx) return;
  const x = PICK.ctx;
  // archived creatives are out of every picker; everything else shows, the unusable ones with why
  const all = S.creatives.filter(c => c.format === x.format && c.status !== 'archived');
  const state = c => x.attached.includes(c.id) ? 'on this campaign'
    : c.advertiser_id !== x.advertiser_id ? 'other' : ATTACHABLE.includes(c.status) ? 'ok' : (UNATTACHABLE_WHY[c.status] || c.status);

  grid.innerHTML = all.length ? all.map(c => {
    const st = state(c);
    const advName = (S.advertisers.find(a => a.id === c.advertiser_id) || {}).name || 'another advertiser';
    return `<div class="pcard ${st === 'ok' ? '' : 'off'} ${PICK.chosen.includes(c.id) ? 'on' : ''}"
      ${st === 'ok' ? `onclick="togglePick('${c.id}')" role="button" tabindex="0"` : ''}>
      <span class="pprev" id="pp-${c.id}"></span>
      <span class="pn ell">${esc(c.name)}</span>
      ${st === 'ok' ? `<span class="ptick">✓</span>${c.status !== 'ready'
          ? `<span class="pwait">${c.status === 'processing' ? 'Slike is preparing it' : 'In review'} · airs once approved</span>` : ''}`
        : `<span class="pwhy">${st === 'other'
            ? (c.used_by
                ? `${esc(advName)}'s · on ${c.used_by} campaign${c.used_by > 1 ? 's' : ''}`
                : `${esc(advName)}'s · <button class="link" onclick="event.stopPropagation();moveCreative('${c.id}')">Move to ${esc(x.advertiser)}</button>`)
            : esc(st)}</span>`}
    </div>`;
  }).join('') : `<div class="smallnote">No ${esc(formatName(x.format).toLowerCase())}s uploaded yet.</div>`;

  all.forEach(c => renderStage($(`pp-${c.id}`), c.format, c.url, c.file,
    { bare: true, still: true, exposure: x.exposure }));
  const ok = all.filter(c => state(c) === 'ok').length;
  $('pickNote').textContent = `${ok} of ${all.length} can run on ${x.advertiser}'s deals`;
  const n = PICK.chosen.length;
  $('pickFoot').innerHTML = `<button class="btn ghost" onclick="closeSheet()">Cancel</button>
    <button class="btn" onclick="pickDone()" ${n ? '' : 'disabled'}>${esc(x.cta(n))}</button>`;
}

/* The commonest intake mistake is the wrong advertiser at upload. Fix it here rather than sending
   someone back to the creative to do it. */

async function moveCreative(id) {
  const x = PICK.ctx;
  const r = await API.creatives.update(id, { advertiser_id: x.advertiser_id });
  if (!r.ok) return toast(r.body?.hint || 'Could not move it', true);
  await refresh();
  paintPick();
  toast(`Moved to ${x.advertiser}`);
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
   nothing else. Several at once; each passing one is handed back — one still waiting for approval
   too, and the campaign airs it the moment ad-ops says yes. Shared by the builder and the campaign page. */
function uploadCreatives({ format, advertiser_id, advertiser, onSaved }) {
  const name = formatName(format);
  const u = makeUploader({
    id: 'inline', mode: 'inline', format, advertiser_id: advertiser_id || '',
    onSaved: list => { closeSheet(); onSaved(list); },
    onCancel: () => closeSheet(),
  });
  openSheet(`<div class="sh"><h2>Upload ${esc(name.toLowerCase())}s for ${esc(advertiser)}</h2>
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
  stepCreative();
}

function addAttach(id) {
  if (!B.creatives.some(a => a.creative_id === id)) B.creatives.push(blankAttach(id));
  B.previewOf = id;      // show what was just added
  closePickers(); stepCreative();
}

function dropAttach(id) { B.creatives = B.creatives.filter(a => a.creative_id !== id); stepCreative(); }

function setRotation(r) { B.rotation = r; stepCreative(); }

/* Restrictions stay at property, screen and dates — the three that vary in practice. */

function editAttach(id) {
  const a = B.creatives.find(x => x.creative_id === id);
  const c = S.creatives.find(x => x.id === id);
  if (!a || !c) return;
  const f = fmt();
  openSheet(`
    <div class="sh"><h2>${esc(c.name)}</h2><button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      ${B.rotation === 'share' ? `<div class="field"><label>Share of delivery</label>
        <div class="inline"><input type="number" id="atShare" min="1" max="100" value="${sharePct(a)}"> %</div>
        <span class="hint">Re-spread among whichever creatives are eligible for a request.</span></div>` : ''}
      <div class="field"><label>Only on these properties</label>
        <div class="chips">${S.inv.properties.map(p => `
          <button class="chip ${a.properties.includes(p.id) ? 'on' : ''}" onclick="atToggle('${id}','properties','${p.id}')">${esc(p.name)}</button>`).join('')}</div>
        <span class="hint">Leave all off to run wherever the campaign runs.</span></div>
      <div class="field"><label>Only on these screens</label>
        <div class="chips">${S.inv.platforms.filter(p => f.platforms.includes(p.id)).map(p => `
          <button class="chip ${a.platforms.includes(p.id) ? 'on' : ''}" onclick="atToggle('${id}','platforms','${p.id}')">${esc(p.name)}</button>`).join('')}</div></div>
      <div class="field"><label>Only between</label>
        ${(() => {
          ATD.range = a.starts && a.ends ? { starts: a.starts, ends: a.ends } : null;
          ATD.cal = null;
          RANGE_CTX.attach = {
            id: 'pkAttach', min: () => B.flight.starts, max: () => B.flight.ends,
            get: () => ATD.range || B.flight,
            set: v => { ATD.range = v; },
            cal: () => ATD.cal, setCal: v => { ATD.cal = v; },
            done() { closePickers(); }, jump() {},
          };
          return pickerHtml('pkAttach', ATD.range ? `${fmtDate(ATD.range.starts)} – ${fmtDate(ATD.range.ends)}` : 'The whole flight',
            0, null, rangeCalHtml('attach'),
            `<div class="dpresets"><button class="dpreset ${ATD.range ? '' : 'on'}" onclick="ATD.range=null;repaintRange('attach');closePickers();">The whole flight</button></div>`);
        })()}
        <span class="hint">The campaign's dates are the outer wall — this only narrows within them.</span></div>
    </div>
    <div class="sf"><button class="btn ghost" onclick="closeSheet()">Cancel</button>
      <button class="btn" onclick="saveAttach('${id}')">Done</button></div>`);
}

function atToggle(id, key, v) {
  const a = B.creatives.find(x => x.creative_id === id);
  toggleIn(a[key], v);
  editAttach(id);
}

function saveAttach(id) {
  const a = B.creatives.find(x => x.creative_id === id);
  if ($('atShare')) a.share = Number($('atShare').value) || null;
  a.starts = ATD.range?.starts || null;
  a.ends = ATD.range?.ends || null;
  closeSheet(); stepCreative();
}

/* ---------- step 4: review ----------
   The last look before money changes hands, laid out like the order it is: what plays (the hero
   preview), what was agreed (one sentence + a quiet fact grid), and anything this edit costs. */

function stepReview() {
  const f = fmt();
  const cs = B.creatives.map(a => S.creatives.find(c => c.id === a.creative_id)).filter(Boolean);
  const dp = describeDays();
  const facts = [
    ['Runs', `${fmtDate(B.flight.starts)} – ${fmtDate(B.flight.ends)}${dp ? ` · ${dp} only` : ''}`],
    ['Where', readbackOf(B.t) || 'Everywhere'],
    ['Rhythm', scheduleLine(B)],
    cs.length > 1 ? ['Rotation', (S.rotations || []).find(r => r.id === B.rotation)?.name || ''] : null,
  ].filter(Boolean);

  $('buildBody').innerHTML = `
    <div class="review">
      <div class="rvmain">
        <div class="rvsold">${esc(B.agreement.advertiser)} is buying</div>
        <div class="rvhead">${B.deal_type === 'impressions'
          ? `${num(B.goal)} <span>impressions of ${f && /^[aeioul]/i.test(f.name) ? 'an' : 'a'} ${esc(f?.name || '')}</span>`
          : `<span>Exclusivity on the</span> ${esc(f?.name || '')}`}</div>
        <dl class="rvfacts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${cs.length
          ? `<div class="rvcreatives">${cs.map(c => `<span class="rvchip">${esc(c.name)}</span>`).join('')}</div>`
          : '<div class="rvwarn">No creative attached — it will not air until one is.</div>'}
      </div>
      <div class="rvside">
        ${cs.length ? `<div class="hero" id="rvPrev"></div>` : ''}
        ${cs.length > 1 ? `<div class="smallnote" style="padding:6px 2px 0">${cs.length} creatives — showing the first</div>` : ''}
      </div>
    </div>
    ${B.editing ? '<div class="section" id="diffBox"></div>' : ''}
    <div class="section" id="availBox" style="padding:0"></div>`;
  if (cs.length) renderStage($('rvPrev'), cs[0].format, cs[0].url, cs[0].file, { bare: true, exposure: B.exposure });
  if (B.editing) renderDiff();
  renderAvail();
}
