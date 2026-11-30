/* ═════ stage.js — The player preview stage: scene, chrome, renderStage for every format and media kind. ═════ */

const SCENE = `<span class="sky"></span><span class="field"></span><span class="figure"></span>
  <span class="score"><i></i><i></i></span>`;

const CHROME = `<span class="chrome"><i class="pl">▶</i><i class="bar"><b></b></i><i class="tm">12:04</i>
  <i class="ic">⛶</i></span>`;

function renderStage(mount, format, objectUrl, file, opts = {}) {
  if (!mount) return;
  const f = S.formats.find(x => x.id === format);
  const kind = f?.preview?.kind || 'video';
  const E = opts.exposure || {};
  const geom = {
    corner: E.corner ?? f?.preview?.corner ?? 'tl',
    cw: E.content_w ?? f?.preview?.content?.w ?? 75,
    ch: E.content_h ?? f?.preview?.content?.h ?? 75,
    edge: E.edge ?? f?.preview?.edge ?? 'bottom',
    bandH: E.band_h != null ? +(E.band_h / 1080 * 100).toFixed(2) : (f?.preview?.band_h ?? 11),
    align: E.align ?? 'center',
    widthPct: E.width_pct ?? 100,
    inset: E.inset_pct ?? 0,
    opacity: (E.opacity ?? 100) / 100,
    motion: E.motion ?? 'crawl',
    dir: E.direction ?? 'rtl',
  };
  const url = objectUrl;
  const w = Number(file?.width) || 0, h = Number(file?.height) || 0;
  const isText = f?.asset === 'text';
  const pw = w ? Math.min(100, (w / 1920) * 100) : 100;
  // with no file yet, stand in at the size the format usually arrives at rather than filling the frame
  const ph = h ? Math.min(100, (h / 1080) * 100) : (kind === 'lower_third' ? 30 : 100);
  // the KIND of file decides the element; the geometry above is the same for all three. A video is
  // masked by the very same clip-path an image gets — the browser masks it live as it plays — and it
  // carries its own first frame as a poster, so a clip that will not decode degrades to that still
  // rather than to a hole.
  const mediaKind = file?.kind
    || (/^video\//i.test(file?.type || '') ? 'video' : /gif/i.test(file?.type || '') ? 'gif' : 'image');
  const poster = file?.poster;
  const img = style => {
    if (!url) return `<span class="adslot" style="${style}">your ad</span>`;
    if (mediaKind === 'video') return `<video class="adimg" src="${url}"${poster ? ` poster="${poster}"` : ''} autoplay muted loop playsinline style="${style}"></video>`;
    return `<img class="adimg" src="${url}" alt="" style="${style}">`;   // a GIF animates inside <img> on its own
  };
  const scene = extra => `<span class="scene" ${extra || ''}>${SCENE}</span>`;

  let stage = '', caption = '';

  if (kind === 'video') {
    /* A spot takes the whole picture, with sound, before the stream — so the preview is a player:
       its own controls, the sound on when you press play, the length where a viewer sees it. A still
       (a thumbnail) is the poster Slike's copies fall back to. */
    const len = file?.duration_s ? `0:${String(Math.round(file.duration_s)).padStart(2, '0')}` : '';
    stage = url
      ? (opts.still
        ? `${poster ? `<img src="${poster}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : scene()}
           <span class="badge">Ad${len ? ` · ${len}` : ''}</span><span class="playmark">▶</span>`
        : `<video src="${url}"${poster ? ` poster="${poster}"` : ''} controls playsinline preload="metadata"
             style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000"></video>
           <span class="badge">Ad${len ? ` · ${len}` : ''}</span>`)
      : `${scene()}${CHROME}<span class="veil"></span><span class="badge">the spot plays here</span>`;
    caption = 'Takes the whole picture, with sound, before the live stream starts.';

  } else if (kind === 'squeeze') {
    const cw = geom.cw, ch = geom.ch;
    const right = geom.corner === 'tr';
    // the window is cut here, not in the file — so an ordinary full-frame image renders as an L
    const cut = right
      ? `clip-path:polygon(0 0, ${100 - cw}% 0, ${100 - cw}% ${ch}%, 100% ${ch}%, 100% 100%, 0 100%)`
      : `clip-path:polygon(${cw}% 0, 100% 0, 100% 100%, 0 100%, 0 ${ch}%, ${cw}% ${ch}%)`;
    const at = right ? 'right:0;top:0' : 'left:0;top:0';
    stage = `<span class="squeeze" style="${at};width:${cw}%;height:${ch}%">${scene()}</span>
      <span class="guide" style="${at};width:${cw}%;height:${ch}%"></span>
      ${img(`inset:0;width:100%;height:100%;object-fit:fill;${cut}`)}${CHROME}`;
    caption = `The programme is resized into ${cw}% × ${ch}% and keeps playing. We cut that window out of your frame — anything you put behind it is never seen.`;

  } else if (kind === 'ticker') {
    const art = url && !file?.text;
    const words = art ? `<img src="${url}" alt="">`
      : file?.text ? esc(file.text) : 'your line of text goes here';
    const move = geom.motion === 'flip' ? 'flip' : 'crawl';
    const top = geom.edge === 'top';
    stage = `${scene()}
      ${top ? '' : `<span class="subs" style="bottom:${geom.bandH + 16}%">the programme's subtitles</span>`}
      <span class="tick" style="height:${geom.bandH}%;opacity:${geom.opacity};${top ? 'top:0;bottom:auto' : ''}">
        <span class="run ${move}${geom.dir === 'ltr' ? ' ltr' : ''}${opts.still ? ' still' : ''}${file?.text || art ? '' : ' idle'}">${words}</span></span>${CHROME}`;
    caption = `${move === 'flip' ? 'Holds still long enough to be read, then flips away' : 'Travels the width of the picture and repeats'} while it is up. Subtitles move above the strip.`
      + (art && file?.width ? ` One pass takes ${Math.round((file.width / 200) * 10) / 10}s.` : '');

  } else if (kind === 'lower_third') {
    const edge = geom.edge === 'top' ? `top:${geom.inset}%` : `bottom:${geom.inset}%`;
    const across = geom.align === 'left' ? `left:${geom.inset}%`
      : geom.align === 'right' ? `right:${geom.inset}%`
      : 'left:50%;transform:translateX(-50%)';
    const w = (pw * geom.widthPct) / 100;
    stage = `${scene()}${img(`${across};${edge};width:${w}%;height:${ph}%;object-fit:fill;opacity:${geom.opacity}`)}${CHROME}`;
    caption = h ? `Covers the bottom ${Math.round(ph)}% of the picture for ten seconds while it plays.`
      : 'Sits over the bottom of the picture while it plays.';

  } else if (kind === 'pause') {
    const full = w && Math.abs(w / h - 16 / 9) < 0.2;
    stage = `${scene('style="filter:brightness(.34)"')}<span class="badge">paused</span>
      ${full ? img('inset:0;width:100%;height:100%;object-fit:cover')
        : img(`right:6%;top:50%;transform:translateY(-50%);width:32%;aspect-ratio:${w && h ? `${w}/${h}` : '1/1'};object-fit:cover`)}
      ${CHROME}`;
    caption = full ? 'Fills the screen while the viewer is paused.' : 'Sits beside the paused picture.';

  } else if (kind === 'endcard') {
    stage = `${scene('style="filter:brightness(.3)"')}<span class="badge">video ended</span>
      ${img('inset:8%;width:84%;height:84%;object-fit:cover;border-radius:4px')}`;
    caption = 'Holds the screen for five seconds once the video finishes.';
  }

  if (opts.bare) { mount.innerHTML = `<div class="stage">${stage}</div>`; return; }
  const sub = isText ? esc(caption) : url ? esc(caption) : 'Drop the file to see it in a player';
  mount.innerHTML = `<div class="stage">${stage}</div>
    <div class="stagebar">${sub}${w ? ` · ${w} × ${h}` : ''}</div>
    ${url && kind !== 'video' ? `<div class="stagebar"><button class="link" onclick="toggleRaw(this)">See the file on its own</button></div>` : ''}`;
  if (url && kind !== 'video') { mount.dataset.raw = url; mount.dataset.mediaKind = mediaKind; }
}

/* A spot has no display slot — it IS the picture — so its tile shows the picture taken over. */
function spotPreviewHtml() {
  return `<div class="stage mini"><span class="scene" style="filter:brightness(.35)">${SCENE}</span>
    <span class="adslot" style="inset:0;background:linear-gradient(135deg,var(--accent),#22B8CF)">▶</span>
    <span class="badge" style="left:6px;top:6px;font-size:8px;padding:1px 5px">Ad · 0:15</span></div>`;
}

/* THE PLAYER'S LAYOUTS (1 Nov 2026, user call) — each slot the player can draw, previewed clean:
   the scene, the ad's place, nothing else. Not a dial; the thing a seller shows a client who asks
   "where will it sit?". One card per layout the player can draw for the format; the list grows as
   the player builds more, and the drawn one is lit. */
function layoutPreviewHtml(format, l) {
  const f = S.formats.find(x => x.id === format);
  const g = l?.geometry || {};
  const scene = `<span class="scene">${SCENE}</span>`;
  let body;
  if (format === 'lband') {
    const cw = g.content_w ?? 75, ch = g.content_h ?? 75, right = g.corner === 'tr';
    const at = right ? 'right:0;top:0' : 'left:0;top:0';
    const cut = right
      ? `polygon(0 0, ${100 - cw}% 0, ${100 - cw}% ${ch}%, 100% ${ch}%, 100% 100%, 0 100%)`
      : `polygon(${cw}% 0, 100% 0, 100% 100%, 0 100%, 0 ${ch}%, ${cw}% ${ch}%)`;
    body = `<span class="squeeze" style="${at};width:${cw}%;height:${ch}%">${scene}</span>
      <span class="adslot" style="inset:0;clip-path:${cut}"></span>`;
  } else {
    const h = format === 'ticker' ? +((g.band_h ?? 120) / 1080 * 100).toFixed(2) : (f?.preview?.band_h ?? 30);
    body = `${scene}<span class="adslot" style="left:0;right:0;height:${h}%;${g.edge === 'top' ? 'top:0' : 'bottom:0'}"></span>`;
  }
  return `<div class="stage mini" title="${esc(l?.name || '')}">${body}</div>`;
}

function layoutCardsHtml(format) {
  const f = S.formats.find(x => x.id === format);
  const list = f?.layouts || [];
  if (!list.length) return '';
  return `<div class="layouts">${list.map(l => `
    <div class="laycard ${l.drawn ? 'on' : ''}">
      ${layoutPreviewHtml(format, l)}
      <div class="laytx"><b>${esc(l.name)}</b>
        <small>${esc(l.drawn ? l.what : `${l.what}. The player can draw it; not used for campaigns yet`)}</small></div>
    </div>`).join('')}</div>`;
}

/* The in-player render answers the real question; the flat file is a second opinion. */

function toggleRaw(btn) {
  const mount = btn.closest('div').parentElement;
  const showing = mount.querySelector('.rawfile');
  if (showing) { showing.remove(); btn.textContent = 'See the file on its own'; return; }
  const el = document.createElement('div');
  el.className = 'rawfile';
  el.innerHTML = mount.dataset.mediaKind === 'video'
    ? `<video src="${mount.dataset.raw}" autoplay muted loop playsinline></video>`
    : `<img src="${mount.dataset.raw}" alt="">`;
  mount.insertBefore(el, btn.closest('div'));
  btn.textContent = 'Hide the file';
}

/* ================= reporting =================
   A report engine. You build a query, then you RUN it — running is expensive, so nothing fires on a
   click. Changes stage up and the results stay honest about being from the last run until you say go. */
