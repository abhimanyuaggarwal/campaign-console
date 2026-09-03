/* ═════ dealform.js — The New-deal sheet (insertion-order fields) and its save. ═════ */

/* The two journeys: getting a creative in, and building a deal. */

/* ================= new deal ================= */
/* A deal is an insertion order. The fields it carries are the ones a seller is asked for by name —
   but only what is needed to book sits in the open; the paperwork that matters at reconciliation,
   not at booking, waits behind one line. */
function newAgreement() {
  // the deal's term is the same gesture as a flight: one calendar, tentpoles a click away
  AGD.range = { starts: today(), ends: addDays(today(), 27) };
  AGD.cal = null;
  AGD.more = false;
  const inv = S.inv;
  openSheet(`
    <div class="sh"><h2>New deal</h2><button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      <div class="cols">
        <div class="field"><label>Advertiser</label>
          ${selectHtml('agAdv', [...S.advertisers.map(a => ({ value: a.id, label: a.name, note: a.category || '' })),
            { value: '__new', label: '＋ New advertiser…' }],
            { search: 'Search advertisers', onPick: agAdvChanged })}</div>
        <div class="field"><label>Buying through</label>
          ${selectHtml('agAgency', [{ value: '', label: 'Direct — no agency' },
            ...(inv.agencies || []).filter(a => !/^Direct/.test(a)).map(a => ({ value: a, label: a }))],
            { search: 'Search agencies' })}
          <span class="hint">The media agency placing the order for them.</span></div>
      </div>
      <div class="cols" id="agNewAdvRow" hidden>
        <div class="field"><label>New advertiser</label><input id="agAdvNew" placeholder="Advertiser name"></div>
        <div class="field"><label>Sector</label>
          ${selectHtml('agAdvCat', (inv.categories || []).map(c => ({ value: c, label: c })))}</div>
      </div>
      <div class="field"><label>Deal name</label>
        <input id="agName" placeholder="Arena — August push"></div>
      <div class="field"><label>Runs</label>
        ${pickerHtml('pkDeal', `${fmtDate(AGD.range.starts)} – ${fmtDate(AGD.range.ends)}`, 0, null,
          rangeCalHtml('deal'), momentRow('deal'))}</div>
      <div class="cols">
        <div class="field"><label>Value</label>
          ${bigNumHtml('agValue', { prefix: '₹', placeholder: '50', defaultUnit: '100000' })}
          <span class="hint">What the client is paying for this deal.</span></div>
        <div class="field"><label>Priced as</label>
          ${selectHtml('agRate', (inv.rate_types || []).map(r => ({ value: r.id, label: r.name, note: r.what })),
            { onPick: () => { const r = (S.inv.rate_types || []).find(x => x.id === selValue('agRate')); if ($('agRateHint')) $('agRateHint').textContent = r?.what || ''; } })}
          <span class="hint" id="agRateHint">${esc((inv.rate_types || [])[0]?.what || '')}</span></div>
      </div>
      <button type="button" class="morelink" onclick="agMore()" id="agMoreBtn">＋ Billing &amp; contact</button>
      <div id="agMoreBox" hidden>
        <div class="cols">
          <div class="field"><label>PO / IO number</label><input id="agPO" placeholder="MSIL/AUG/4471">
            <span class="hint">The client’s own order reference — finance quotes it when invoicing.</span></div>
          <div class="field"><label>Payment terms</label>
            ${selectHtml('agTerms', [{ value: '', label: 'Not set' },
              ...(inv.payment_terms || []).map(t => ({ value: t, label: t,
                note: t === 'Advance' ? 'paid before it runs' : `pay ${t.replace('Net ', '')} days after invoice` }))])}
            <span class="hint">How long after invoicing the client pays.</span></div>
        </div>
        <div class="cols">
          <div class="field"><label>Client contact</label><input id="agContactName" placeholder="Name"></div>
          <div class="field"><label>Their email</label><input id="agContact" type="email" placeholder="name@agency.com"></div>
        </div>
      </div>
      <div class="err" id="agErr" style="color:var(--red);font-size:var(--t-xs)"></div>
    </div>
    <div class="sf"><button class="btn" onclick="closeSheet()">Cancel</button>
      <button class="btn primary" onclick="saveAgreement()">Create deal</button></div>`);
}

function agAdvChanged() {
  const isNew = selValue('agAdv') === '__new';
  $('agNewAdvRow').hidden = !isNew;
  if (isNew) $('agAdvNew').focus();
}

function agMore() {
  AGD.more = !AGD.more;
  $('agMoreBox').hidden = !AGD.more;
  $('agMoreBtn').textContent = AGD.more ? '− Billing & contact' : '＋ Billing & contact';
}

async function saveAgreement() {
  let advertiser_id = selValue('agAdv');
  if (advertiser_id === '__new') {
    const name = $('agAdvNew').value.trim();
    if (!name) { $('agErr').textContent = 'Name the advertiser'; return; }
    const r = await API.advertisers.create({ name, category: selValue('agAdvCat') });
    if (!r.ok) { $('agErr').textContent = 'Could not add that advertiser'; return; }
    advertiser_id = r.body.id;
  }
  const body = {
    advertiser_id, name: $('agName').value, starts: AGD.range.starts, ends: AGD.range.ends,
    value: bigNumValue('agValue') || 0,
    agency: selValue('agAgency') || '',
    rate_type: selValue('agRate'),
    po_number: $('agPO')?.value || '',
    payment_terms: selValue('agTerms') || '',
    contact_name: $('agContactName')?.value || '',
    contact: $('agContact')?.value || '',
  };
  const r = await API.deals.create(body);
  if (!r.ok) { $('agErr').textContent = r.body?.hint || r.body?.error || 'Could not create it'; return; }
  closeSheet(); await refresh(); go('agreement', { id: r.body.id }); toast('Deal created');
}

/* ================= creative intake =================
   One uploader, used two ways: as its own page, and inline inside the campaign builder
   so that needing a file never costs you the deal you were half-way through building. */
