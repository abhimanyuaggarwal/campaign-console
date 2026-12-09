/* ═════ views-deals.js — Deals listing + deal page + deal peek (the side sheet). The campaign page is views-campaign.js (30 Nov 2026). ═════ */

function viewAgreements() {
  $('main').innerHTML = `
    <div class="page-head"><h1>Deals</h1>
      <button class="btn" onclick="newAgreement()">New deal</button></div>
    ${toolbarHtml('deals', { rows: () => S.agreements,
      hay: a => hay(a.name, a.advertiser, a.agency, a.po_number, a.category, a.owner),
      fields: [
        { k: 'status', name: 'Status', of: a => a.status, options: STATUS_OPTS(['draft', 'live', 'complete', 'cancelled']) },
        { k: 'adv', name: 'Advertiser', of: a => a.advertiser },
      ] })}
    <div class="card">
      <div id="list-deals"></div>
    </div>`;
  REPAINT.deals = paintDeals;
  paintDeals();
}

function paintDeals() {
  const all = S.agreements;
  const rows = filterRows('deals', all);
  paintCount('deals', rows.length, all.length);
  $('list-deals').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Deal</th><th>Advertiser</th><th>Flight</th><th class="num">Value</th>
          <th class="num">Delivered</th><th>Status</th></tr></thead>
        <tbody>${pageOf('deals', rows).map(a => `
          <tr class="click" onclick="go('agreement',{id:'${a.id}'})">
            <td>${rowLink(`#deal/${a.id}`, `<b>${esc(a.name)}</b>`)}
              <div class="smallnote">${a.campaigns ? `${a.campaigns} campaign${a.campaigns > 1 ? 's' : ''} · ${a.formats.map(formatName).join(', ')}` : 'No campaigns yet'}${a.po_number ? ` · PO ${esc(a.po_number)}` : ''}</div></td>
            <td>${esc(a.advertiser)}
              <div class="smallnote">${a.agency ? `via ${esc(a.agency)}` : esc(a.category || 'Direct')}</div></td>
            <td>${fmtDate(a.starts)} – ${fmtDate(a.ends)}</td>
            <td class="num"><span title="${money(a.value)}">₹${lk(a.value)}</span>
              ${a.rate_type ? `<div class="smallnote">${esc(rateName(a.rate_type))}</div>` : ''}</td>
            <td class="num">${dealDeliveredHtml(a)}</td>
            <td>${dealPill(a)}</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? '<div class="empty"><b>Nothing matches</b>No deal fits that search and those filters.</div>'
      : '<div class="empty"><b>No deals yet</b></div>';
}

/* THE DEAL PAGE. A deal moves forward only (8 Dec 2026): it takes bookings while draft or live; Close
   ends it once nothing on it can still run (greyed, with what is in the way, until then); Cancel stops
   everything on it today. Edit deal stays open after either — a late PO is ordinary. Its terms and its
   history sit in the right rail beside its campaigns, as a campaign's do (9 Dec 2026, user call). */
const dealTerms = a => [
  ['Advertiser', `${a.advertiser}${a.agency ? ` · via ${a.agency}` : a.category ? ` · ${a.category}` : ''}`],
  ['Flight', `${fmtDate(a.starts)} – ${fmtDate(a.ends)}`],
  ['Value', `<span title="${money(a.value)}">₹${lk(a.value)}</span>${a.rate_type ? ` · ${esc(rateName(a.rate_type))}` : ''}`, true],
  ['PO', a.po_number || 'Not yet'],
  ['Payment', a.payment_terms || '—'],
  ['Contact', [a.contact_name, a.contact].filter(Boolean).join(' · ') || '—'],
];
const dealOpen = a => a.status === 'draft' || a.status === 'live';
const canStillRun = c => !['ended', 'cancelled', 'complete'].includes(c.status) && c.flight.ends >= today();

function dealMoreHtml(a, cs) {
  const running = cs.filter(canStillRun);
  const close = !dealOpen(a) ? '' : running.length
    ? `<button class="opt" disabled title="${esc(running.map(c => c.name).join(' · '))}"><span class="nm">Close deal</span><span class="kd">${running.length} can still run</span></button>`
    : `<button class="opt" onclick="closePickers();closeDeal('${a.id}')"><span class="nm">Close deal</span></button>`;
  return `<span class="cp-more">${pickerHtml('dlMore', '⋯', 0, null, `
    <button class="opt" onclick="closePickers();editAgreement('${a.id}')"><span class="nm">Edit deal</span></button>
    ${close}
    ${dealOpen(a) ? `<button class="opt danger" onclick="closePickers();cancelDeal('${a.id}', ${running.length})"><span class="nm">Cancel deal</span></button>` : ''}`)}</span>`;
}

async function closeDeal(id) {
  if (!await ask({ title: 'Close this deal?', confirm: 'Close it',
    body: 'It takes no more bookings. Its campaigns and delivery stay on record.' })) return;
  const r = await API.deals.close(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not close it', true);
  await refresh(); render();
}

async function cancelDeal(id, running) {
  if (!await ask({ title: 'Cancel this deal?', danger: true, confirm: 'Cancel the deal', cancel: 'Keep it',
    body: running ? `${running === 1 ? 'Its campaign stops' : `All ${running} campaigns stop`} today and free${running === 1 ? 's its zone' : ' their zones'}. Delivery stays on record.`
      : 'It takes no more bookings.' })) return;
  const r = await API.deals.cancel(id);
  if (!r.ok) return toast(r.body?.hint || 'Could not cancel it', true);
  await refresh(); render();
}

async function viewAgreement() {
  /* Each deal's campaign list starts unfiltered (9 Dec 2026, UAT O10 — one deal's Live used to follow
     you onto the next). Coming back to the same deal finds it as it was left; Back or a pasted link
     brings the filter in its address. */
  if (FL.campaigns.of !== S.params.id) { freshFilters('campaigns'); FL.campaigns.of = S.params.id; }
  const r = await API.deals.get(S.params.id);
  if (!r.ok) { go('agreements'); return; }
  const a = r.body, cs = a.campaign_list;
  if (cs.length <= 2) freshFilters('campaigns');   // no bar, so nothing may be filtered
  $('main').innerHTML = `
    <div class="ehead">
      <button class="eh-back" onclick="go('agreements')">←</button>
      <div class="eh-title">
        <h1>${esc(a.name)}</h1>
        <div class="eh-sub">${esc(a.advertiser)} · ${fmtDate(a.starts)} – ${fmtDate(a.ends)} · ₹${lk(a.value)} · ${esc(a.owner)} · ${idChip(a.id)}</div>
      </div>
      ${dealPill(a)}
      <span class="eh-gap"></span>
      <button class="btn ghost" onclick="openReport({agreement:'${a.id}'})">New report</button>
      ${dealOpen(a) ? `<button class="btn" onclick="buildCampaign('${a.id}')">Add campaign</button>` : ''}
      ${dealMoreHtml(a, cs)}
    </div>
    <div class="cpage deal">
      <div class="cp-main">
        ${cs.length > 2 ? toolbarHtml('campaigns', { rows: () => cs,
          hay: c => hay(c.name, formatName(c.format), readbackOf(c.targeting)),
          fields: [
            { k: 'status', name: 'Status', of: campStatus,
              options: STATUS_OPTS(['draft', 'live', 'paused', 'complete', 'ended', 'cancelled', 'no creative', 'not placed']) },
            { k: 'format', name: 'Ad type', of: c => c.format, label: formatName },
          ] }) : ''}
        <div class="card">
          <div id="list-campaigns"></div>
        </div>
      </div>
      <div class="cside">
        <div class="card csec">
          <div class="eyebrow">Terms</div>
          <div class="downs">${dealTerms(a).map(([k, v, raw]) =>
            `<span class="dk">${esc(k)}</span><span class="dv">${raw ? v : esc(v)}</span>`).join('')}</div>
        </div>
        ${historyCardHtml(a.history)}
      </div>
    </div>`;
  CAMPS = cs;
  REPAINT.campaigns = paintCampaignList;
  paintCampaignList();
}

let CAMPS = [];

function paintCampaignList() {
  const all = CAMPS;
  // a deal with two campaigns or fewer has no bar, and nothing filters what it cannot show
  const rows = $('count-campaigns') ? filterRows('campaigns', all) : all;
  paintCount('campaigns', rows.length, all.length);
  $('list-campaigns').innerHTML = rows.length ? `
      <table>
        <thead><tr><th>Campaign</th><th>Ad type</th><th>Flight</th><th>Goal</th>
          <th class="num">Delivered</th><th>Status</th><th></th></tr></thead>
        <tbody>${pageOf('campaigns', rows).map(c => `
          <tr class="click" onclick="openCampaign('${c.id}')">
            <td>${rowLink(`#campaign/${c.id}`, `<b>${esc(c.name)}</b>`)}
              <div class="smallnote ell">${esc(readbackOf(c.targeting) || 'Everything')}</div></td>
            <td>${esc(formatName(c.format))}<div class="smallnote">${esc(scheduleLine(c))}</div></td>
            <td class="dates">${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}</td>
            <td>${c.deal_type === 'impressions'
              ? `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>`
              : 'Exclusive'}</td>
            <td class="num"><span title="${num(c.delivered)}">${lk(c.delivered)}</span>${c.goal ? `<div class="smallnote">${Math.round((c.delivered / c.goal) * 100)}%</div>` : ''}</td>
            <td>${campPill(c)}</td>
            <td class="num" style="color:var(--faint)">›</td>
          </tr>`).join('')}</tbody>
      </table>`
    : all.length
      ? '<div class="empty"><b>Nothing matches</b>No campaign on this deal fits that search.</div>'
      : '<div class="empty"><b>No campaigns yet</b></div>';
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
  if (Object.keys(t.daypart_by || {}).length) bits.push('daypart by stream');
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
        ${campPill(c)}
      </div>
      <div class="cfacts">
        ${f('Sold as', c.deal_type === 'exclusivity' ? 'Exclusivity'
          : `<span title="${num(c.goal)}">${lk(c.goal)} impressions</span>`)}
        ${f('Flight', `${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}`)}
        ${f('Frequency', esc(scheduleLine(c)))}
        ${f('Targeting', esc(readbackOf(c.targeting) || 'All properties'))}
        ${f('Creative', crs.length ? crs.map(x => esc(x.name)).join('<br>') : '<span class="warn">None</span>')}
        ${c.deal_type === 'exclusivity'
          ? f('Delivered', `<span title="${num(c.delivered)}">${lk(c.delivered)}</span>`)
          : ''}
      </div>
      ${pct != null ? `<div class="cdeliv">
        <div class="cdtop"><span>Delivered</span>
          <b><span title="${num(c.delivered)}">${lk(c.delivered)}</span> of ${lk(c.goal)} · ${Math.round(pct)}%</b></div>
        <div class="fitbar"><i class="${pct >= 100 ? 'ok' : 'warn'}" style="width:${pct}%"></i></div>
      </div>` : ''}
    </div>`;
  };
  /* A deal glanced at from elsewhere is the side sheet (2 Dec 2026): the facts, then its campaigns,
     with the page you came from still beneath; Manage is the door to its page. */
  openSide(`
    <div class="sh">
      <h2>${esc(d.name)}<div class="sub">${esc(d.advertiser)} · ${fmtDate(d.starts)} – ${fmtDate(d.ends)}</div></h2>
      ${dealPill(d)}
      <button class="btn ghost small" onclick="closeSheet();go('agreement',{id:'${d.id}'})">Manage</button>
      <button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      <div class="pfacts">
        ${fact('Value', d.value ? `<span title="${num(d.value)}">₹${lk(d.value)}</span>${d.rate_type ? ` <em class="fnote">${esc(rateName(d.rate_type))}</em>` : ''}` : '')}
        ${fact('Delivered', d.goal || d.exclusives ? dealDeliveredHtml(d) : '')}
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
