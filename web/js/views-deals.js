/* ═════ views-deals.js — Deals listing + deal page + campaign page + deal peek (a sheet). ═════ */

function viewAgreements() {
  $('main').innerHTML = `
    <div class="page-head"><h1>Deals</h1>
      <button class="btn" onclick="newAgreement()">New deal</button></div>
    ${toolbarHtml('deals', { placeholder: 'Search deals, advertisers, agencies, PO…', dates: 'flight',
      fields: [{ k: 'status', name: 'Status', options: STATUS_OPTS(['draft', 'live', 'complete', 'cancelled']) }] })}
    <div class="card">
      <div id="list-deals"></div>
    </div>`;
  REPAINT.deals = paintDeals;
  paintDeals();
}

function paintDeals() {
  const { q, status, dates } = FL.deals;
  const all = S.agreements;
  const rows = all.filter(a =>
    matches(q, hay(a.name, a.advertiser, a.agency, a.po_number, a.category, a.owner))
    && (!status || a.status === status)
    && inDateFilter(dates, a, 'flight'));
  paintCount('deals', rows.length, all.length);
  $('list-deals').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Deal</th><th>Advertiser</th><th>Runs</th><th class="num">Value</th>
          <th class="num">Delivered</th><th>Status</th></tr></thead>
        <tbody>${pageOf('deals', rows).map(a => `
          <tr class="click" onclick="go('agreement',{id:'${a.id}'})">
            <td><b>${esc(a.name)}</b>
              <div class="smallnote">${a.campaigns ? `${a.campaigns} campaign${a.campaigns > 1 ? 's' : ''} · ${a.formats.map(formatName).join(', ')}` : 'No campaigns yet'}${a.po_number ? ` · PO ${esc(a.po_number)}` : ''}</div></td>
            <td>${esc(a.advertiser)}
              <div class="smallnote">${a.agency ? `via ${esc(a.agency)}` : esc(a.category || 'Direct')}</div></td>
            <td>${fmtDate(a.starts)} – ${fmtDate(a.ends)}</td>
            <td class="num">${money(a.value)}
              ${a.rate_type ? `<div class="smallnote">${esc(rateName(a.rate_type))}</div>` : ''}</td>
            <td class="num">${a.goal ? `${num(a.delivered)} <span class="smallnote">/ ${num(a.goal)}</span>` : num(a.delivered)}</td>
            <td>${statusPill(a.status)}</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? '<div class="empty"><b>Nothing matches</b>No deal fits that search and those filters.</div>'
      : '<div class="empty"><b>No deals yet</b>A deal is what the client signed. Add the campaigns underneath it.</div>';
}

async function viewAgreement() {
  const r = await API.deals.get(S.params.id);
  if (!r.ok) { go('agreements'); return; }
  const a = r.body, cs = a.campaign_list;
  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="go('agreements')">←</button>
      <div class="eh-title">
        <h1>${esc(a.name)}</h1>
        <div class="eh-sub">${esc(a.advertiser)} · ${fmtDate(a.starts)} – ${fmtDate(a.ends)} · ${money(a.value)} · ${esc(a.owner)}</div>
      </div>
      ${statusPill(a.status)}
      <span class="eh-gap"></span>
      <button class="btn ghost" onclick="openReport({agreement:'${a.id}'})">Reporting</button>
      <button class="btn" onclick="buildCampaign('${a.id}')">Add campaign</button>
    </div>
    ${cs.length > 2 ? toolbarHtml('campaigns', { placeholder: 'Search campaigns…', dates: 'flight',
      fields: [{ k: 'status', name: 'Status', options: STATUS_OPTS(['draft', 'live', 'paused', 'complete', 'no creative', 'not placed']) }] }) : ''}
    <div class="card">
      <div id="list-campaigns"></div>
    </div>`;
  CAMPS = cs;
  REPAINT.campaigns = paintCampaignList;
  paintCampaignList();
}

let CAMPS = [];

function paintCampaignList() {
  const { q, status, dates } = FL.campaigns;
  const all = CAMPS;
  const rows = all.filter(c => matches(q, hay(c.name, formatName(c.format), readbackOf(c.targeting)))
    && (!status || c.status === status)
    && inDateFilter(dates, c, 'flight'));
  paintCount('campaigns', rows.length, all.length);
  $('list-campaigns').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Campaign</th><th>Format</th><th>Runs</th><th>Sold as</th>
          <th class="num">Delivered</th><th>Status</th><th></th></tr></thead>
        <tbody>${pageOf('campaigns', rows).map(c => `
          <tr class="click" onclick="openCampaign('${c.id}')">
            <td><b>${esc(c.name)}</b>
              <div class="smallnote ell">${esc(readbackOf(c.targeting) || 'Everything')}</div></td>
            <td>${esc(formatName(c.format))}<div class="smallnote">${esc(scheduleLine(c))}</div></td>
            <td>${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}</td>
            <td>${c.deal_type === 'impressions'
              ? `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>`
              : '<span class="pill teal">Exclusive</span>'}</td>
            <td class="num"><span title="${num(c.delivered)}">${lk(c.delivered)}</span>${c.goal ? `<div class="smallnote">${Math.round((c.delivered / c.goal) * 100)}%</div>` : ''}</td>
            <td>${statusPill(c.status)}</td>
            <td class="num" style="color:var(--faint)">›</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? '<div class="empty"><b>Nothing matches</b>No campaign on this deal fits that search.</div>'
      : '<div class="empty"><b>Nothing booked yet</b>Add one campaign for each kind of ad they bought.</div>';
}

async function removeCampaign(id) {
  if (!await ask({ title: 'Remove this campaign?', danger: true, confirm: 'Remove it',
    body: 'It stops running immediately. What it already delivered stays counted in reporting.' })) return;
  const r = await API.campaigns.remove(id);
  if (!r.ok) return toast('Could not remove it', true);
  await refresh();
  campaignBack();   // back to where it was opened from
  toast('Campaign removed');
}

function historyHtml(list) {
  if (!list?.length) return '<div class="smallnote">Nothing recorded yet.</div>';
  return `<ol class="tl">${[...list].reverse().map(h => `
    <li><span class="av sm">${esc(initials(h.by))}</span>
      <div class="tlb">
        <div class="tlh"><b>${esc(String(h.by).split('@')[0])}</b>
          <span title="${new Date(h.at).toLocaleString('en-IN')}">${esc(AGO(h.at))}</span></div>
        ${h.changes.map(ch => `<div class="tlc">${esc(ch)}</div>`).join('')}
      </div></li>`).join('')}</ol>`;
}

/* ---------- THE CAMPAIGN PAGE ----------
   A drawer until 31 Oct 2026; the Player Console has no drawer anywhere — a thing with acts and a
   history is a page under the sticky head, inside its deal. The row click, the builder's save and
   the report's way back all land here. What airs on the left, how it is going on the right. */

let CAMP = null;        // the campaign on screen
let campPrev = null;    // which creative the stage is showing

function openCampaign(id, from = null) { go('campaign', { id, from }); }
// the way back is the room it was opened from — the Campaigns room, or the deal it sits under
function campaignBack() { S.params.from === 'book' ? go('campaigns') : go('agreement', { id: CAMP?.agreement_id }); }

async function viewCampaign() {
  const r = await API.campaigns.get(S.params.id);
  if (!r.ok) { go('agreements'); return; }
  const c = CAMP = r.body;
  const ag = S.agreements.find(a => a.id === c.agreement_id) || {};
  const creatives = (c.creatives || []).map(a => ({ a, f: a.file })).filter(x => x.f);
  if (!creatives.some(x => x.f.id === campPrev)) campPrev = creatives[0]?.f.id || null;

  // the acts, quiet to loud: the one that changes its state is the accent
  const act = [`<button class="btn ghost" onclick="editCampaign('${c.id}', 1, ${S.params.from ? `'${S.params.from}'` : 'null'})">Edit</button>`];
  if (['live', 'no creative', 'not placed'].includes(c.status))
    act.push(`<button class="btn ghost" onclick="pauseCampaign('${c.id}','pause')">Pause</button>`);
  if (c.status === 'paused') act.push(`<button class="btn ghost" onclick="pauseCampaign('${c.id}','resume')">Resume</button>`);
  act.push(`<button class="btn danger" onclick="removeCampaign('${c.id}')">Remove</button>`);
  if (c.status === 'draft') act.push(`<button class="btn" onclick="activateCampaign('${c.id}')">Activate</button>`);

  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="campaignBack()">←</button>
      <div class="eh-title">
        <h1>${esc(c.name)}</h1>
        <div class="eh-sub">${esc(ag.advertiser || '')} · ${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)} · ${esc(formatName(c.format))}</div>
      </div>
      ${statusPill(c.status)}
      <span class="eh-gap"></span>
      ${act.join('')}
    </div>
    <div class="cpage">
      <div class="card cstage">
        <div class="eyebrow">What airs</div>
        <div class="dstage" id="dStage">${creatives.length ? '' : '<div class="dnone">No creative attached — it cannot air</div>'}</div>
        ${creatives.length > 1 ? `<div class="dthumbs">${creatives.map(x => `
          <button class="dth ${x.f.id === campPrev ? 'on' : ''}" onclick="campPrev='${x.f.id}';viewCampaign()"
            title="${esc(x.f.name)}"></button>`).join('')}</div>` : ''}
        <div class="downs">${termsRows(c).map(([k, v, raw]) =>
          `<span class="dk">${esc(k)}</span><span class="dv">${raw ? v : esc(v)}</span>`).join('')}</div>
      </div>
      <div class="cside">
        <div class="card csec">
          <div class="eyebrow">Delivery</div>
          <div id="delivBox"><div class="smallnote">Loading…</div></div>
        </div>
        ${creatives.length > 1 ? `<div class="card csec">
          <div class="eyebrow">Creatives · ${creatives.length}</div>
          ${creatives.map(x => {
            const bits = [x.a.properties?.length ? listNames('properties', x.a.properties) : 'every property',
              x.a.share ? `${x.a.share}%` : ''].filter(Boolean);
            return `<div class="rowsplit">${thumb(x.f, 44)}
              <div class="grow"><b>${esc(x.f.name)}</b>
                <div class="smallnote">${esc(bits.join(' · '))}</div></div>
              <button class="link" onclick="peekCreative('${x.f.id}')">Open</button></div>`;
          }).join('')}
          <div class="smallnote">Chosen ${esc(((S.rotations.find(r => r.id === c.rotation) || {}).name || 'at random').toLowerCase())}.</div>
        </div>` : ''}
        <div class="card csec">
          <div class="eyebrow">History</div>
          ${historyHtml(c.history)}
        </div>
      </div>
    </div>`;
  const cur = creatives.find(x => x.f.id === campPrev);
  if (cur) renderStage($('dStage'), c.format, cur.f.url, cur.f.file, { bare: true, exposure: c.exposure });
  paintDelivery(c);
}

async function paintDelivery(c) {
  const box = $('delivBox');
  if (!box) return;
  // nothing asks for it, so nothing is counted — a pace against the goal would read as "behind"
  if (c.status === 'not placed') { box.innerHTML = '<div class="smallnote">Not on any screen yet, so nothing to count.</div>'; return; }
  const r = await API.campaigns.delivery(c.id);
  if (!r.ok) { box.innerHTML = '<div class="smallnote">No delivery yet.</div>'; return; }
  const { series, delivered, pace } = r.body;
  const tone = { 'on track': 'green', ahead: 'green', behind: 'red', complete: '', 'not started': '' }[pace?.state] || '';
  box.innerHTML = `
    <div class="rowsplit" style="align-items:baseline">
      <span class="big">${num(delivered)}</span>
      <span class="smallnote grow">${pace ? `of ${num(pace.goal)} · ${pace.days_left} day${pace.days_left === 1 ? '' : 's'} left` : 'delivered'}</span>
      ${pace ? `<span class="pill ${tone}">${esc(pace.state.replace(/^./, m => m.toUpperCase()))}</span>` : ''}
    </div>
    ${pace ? `<div class="prog"><div style="width:${Math.min(100, pace.pct)}%"></div></div>` : ''}
    ${spark(series)}
    <button class="link" style="align-self:flex-start;font-size:var(--t-xs)"
      onclick="openReport({agreement:'${c.agreement_id}',campaign:'${c.id}'})">Build a report →</button>`;
}

/* A plain daily trend. No axes, no legend — it is a shape, not a chart. */

function spark(series) {
  if (!series?.length) return '';
  const max = Math.max(1, ...series.map(s => s.imps));
  // bars nearly as wide as they are tall read as blocks, not as a trend
  const W = 520, H = 54, bw = Math.max(2, (W / series.length) * 0.42);
  return `<svg viewBox="0 0 ${W} ${H}" class="spark" role="img" aria-label="impressions a day">
    ${series.map((s, i) => {
      const slot = W / series.length;
      const x = i * slot + (slot - bw) / 2, h = Math.max(1, (s.imps / max) * (H - 4));
      return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}"
        rx="1.5" fill="var(--accent)" opacity="${s.imps ? .85 : .18}"><title>${s.day} — ${num(s.imps)}</title></rect>`;
    }).join('')}</svg>
    <div class="smallnote">${esc(series[0].day)} → ${esc(series[series.length - 1].day)}</div>`;
}

async function activateCampaign(id) {
  const r = await API.campaigns.activate(id);
  if (!r.ok) {
    if (r.body?.availability?.verdict === 'blocked') {
      const b = r.body.availability.blockers[0];
      return toast(`${b.advertiser} holds it until ${fmtDate(r.body.availability.free_from)}`, true);
    }
    return toast(r.body?.hint || 'Could not activate it', true);
  }
  await refresh(); render(); toast('Campaign activated');
}

async function pauseCampaign(id, action) {
  const r = await API.campaigns[action](id);
  if (!r.ok) return toast(r.body?.hint || 'Could not do that', true);
  await refresh(); render();   // the page repaints; the status pill says it in place
}

/* Plain-English read-back of a targeting object — used in tables and in the builder. */

function readbackOf(t) {
  if (!t) return '';
  const bits = [];
  const allProps = (S.inv?.properties || []).map(p => p.id);
  const picked = t.properties || [];
  if (!picked.length || picked.length === allProps.length) {
    bits.push('All properties');
  } else if (allProps.length && picked.length > allProps.length - 3) {
    const out = allProps.filter(p => !picked.includes(p)).map(p => invName('properties', p));
    bits.push(`All properties except ${out.join(' and ')}`);
  } else {
    bits.push(listNames('properties', picked));
  }
  if (t.streams?.length && t.streams.length < 3) bits.push(t.streams.map(s => invName('streams', s)).join(', '));
  if (t.countries?.length) bits.push(t.countries.join(', '));
  if (Object.keys(t.daypart_by || {}).length) bits.push('daypart differs by viewing');
  else if (t.daypart && t.daypart !== 'all') bits.push(invName('dayparts', t.daypart));
  return bits.join(' · ');
}

/* ================= creatives ================= */

async function peekDeal(id) {
  const r = await API.deals.get(id);
  if (!r.ok) return toast('Deal not found', true);
  const d = r.body;
  const fact = (k, v) => v ? `<div class="pfact"><span>${k}</span><b>${v}</b></div>` : '';
  /* Each campaign as a small dossier: a named fact in its place beats a line of values strung on
     dots. Same anatomy every card, so the eye learns it once. The counted delivery gets the floor. */
  const campaignCard = c => {
    const crs = (c.creatives || []).map(a => S.creatives.find(x => x.id === a.creative_id)).filter(Boolean);
    const pct = c.goal ? Math.min(100, (c.delivered / c.goal) * 100) : null;
    const f = (k, v) => `<div class="cfact"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="pcamp">
      <div class="pchead">
        ${thumb(crs[0] || {}, 44)}
        <span class="pk"><b class="ell">${esc(c.name)}</b>
          <span class="ell quiet2">${esc(formatName(c.format))}</span></span>
        ${statusPill(c.status)}
      </div>
      <div class="cfacts">
        ${f('Sold as', c.deal_type === 'exclusivity' ? 'Exclusivity'
          : `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>`)}
        ${f('Runs', `${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}`)}
        ${f('Shows', esc(scheduleLine(c)))}
        ${f('Where', esc(readbackOf(c.targeting) || 'Everywhere'))}
        ${f('Creative', crs.length ? crs.map(x => esc(x.name)).join('<br>')
          : '<span class="warn">None — it will not air until one is attached</span>')}
        ${c.deal_type === 'exclusivity'
          ? f('Shown', `<span title="${num(c.delivered)}">${lk(c.delivered)}</span> — counted by Slike analytics`)
          : ''}
      </div>
      ${pct != null ? `<div class="cdeliv">
        <div class="cdtop"><span>Delivered</span>
          <b><span title="${num(c.delivered)}">${lk(c.delivered)}</span> of ${lk(c.goal)} · ${Math.round(pct)}%</b></div>
        <div class="fitbar"><i class="${pct >= 100 ? 'ok' : 'warn'}" style="width:${pct}%"></i></div>
      </div>` : ''}
    </div>`;
  };
  /* A deal glanced at from elsewhere is a sheet (the 620): the facts, then its campaigns;
     Manage is the door to its page. */
  openSheet(`
    <div class="sh">
      <h2>${esc(d.name)}<div class="sub">${esc(d.advertiser)} · ${fmtDate(d.starts)} – ${fmtDate(d.ends)}</div></h2>
      ${statusPill(d.status)}
      <button class="btn ghost small" onclick="closeSheet();go('agreement',{id:'${d.id}'})">Manage</button>
      <button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      <div class="pfacts">
        ${fact('Value', d.value ? `<span title="${num(d.value)}">₹${lk(d.value)}</span>${d.rate_type ? ` <em class="fnote">${esc(rateName(d.rate_type))}</em>` : ''}` : '')}
        ${fact('Delivered', d.goal ? `<span title="${num(d.delivered)} of ${num(d.goal)}">${lk(d.delivered)} of ${lk(d.goal)}</span>` : d.delivered ? lk(d.delivered) : '')}
        ${fact('Buying through', esc(d.agency || 'Direct'))}
        ${fact('Sector', esc(d.category || '—'))}
        ${fact('PO / IO', esc(d.po_number || '—'))}
        ${fact('Payment terms', esc(d.payment_terms || '—'))}
        ${fact('Owner', esc(d.owner || ''))}
        ${fact('Client contact', d.contact_name || d.contact
          ? `${esc(d.contact_name || '')}${d.contact ? `<em class="fnote">${esc(d.contact)}</em>` : ''}` : '—')}
        ${fact('Created', new Date(d.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))}
      </div>
      <div class="dsec">
        <h3>Campaigns (${(d.campaign_list || []).length})</h3>
        ${(d.campaign_list || []).map(campaignCard).join('') || '<div class="smallnote">Nothing booked yet.</div>'}
      </div>
    </div>`);
}

/* ---------- boot ---------- */
