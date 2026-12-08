/* ═════ dealform.js — The deal sheet (insertion-order fields): New deal, and Edit deal (8 Dec 2026). ═════ */

/* The two journeys: getting a creative in, and building a deal. */

/* ================= new deal ================= */
/* A deal is an insertion order. The fields it carries are the ones a seller is asked for by name —
   but only what is needed to book sits in the open; the paperwork that matters at reconciliation,
   not at booking, waits behind one line.

   EDIT DEAL is the same sheet with the deal in it (8 Dec 2026): an extension, a late PO, new terms.
   The advertiser never changes (a different advertiser is a different deal), and a closed or cancelled
   deal keeps its dates; the paperwork opens first, because that is what an edit is usually for. Every
   change lands in the deal's history, on the server. */
function newAgreement() { dealSheet(null); }
async function editAgreement(id) {
  const r = await API.deals.get(id);
  if (!r.ok) return toast('Deal not found', true);
  dealSheet(r.body);
}

function dealSheet(d) {
  // the deal's term is the same gesture as a flight: one calendar, tentpoles a click away
  AGD.range = d ? { starts: d.starts, ends: d.ends } : { starts: today(), ends: addDays(today(), 27) };
  AGD.cal = null;
  AGD.more = !!d;
  AGD.editing = d ? d.id : null;
  const done = d && (d.status === 'complete' || d.status === 'cancelled');
  const inv = S.inv;
  const agencies = (inv.agencies || []).filter(a => !/^Direct/.test(a));
  if (d?.agency && !agencies.includes(d.agency)) agencies.push(d.agency);
  const rates = (inv.rate_types || []).map(r => ({ value: r.id, label: r.name }));
  openSheet(`
    <div class="sh"><h2>${d ? 'Edit deal' : 'New deal'}</h2><button class="x" onclick="closeSheet()">✕</button></div>
    <div class="sb">
      <div class="cols">
        <div class="field"><label>Advertiser</label>
          ${d ? `<input value="${esc(d.advertiser)}" disabled title="A deal stays with its advertiser">`
            : selectHtml('agAdv', [...S.advertisers.map(a => ({ value: a.id, label: a.name, note: a.category || '' })),
              { value: '__new', label: '＋ New advertiser…' }],
              // nobody is chosen for you (UAT S8) — the upload screen makes you choose too
              { search: 'Search advertisers', onPick: agAdvChanged, value: '', placeholder: 'Choose…' })}</div>
        <div class="field"><label>Buying through</label>
          ${selectHtml('agAgency', [{ value: '', label: 'Direct — no agency' }, ...agencies.map(a => ({ value: a, label: a }))],
            { search: 'Search agencies', value: d ? d.agency || '' : undefined })}</div>
      </div>
      <div class="cols" id="agNewAdvRow" hidden>
        <div class="field"><label>New advertiser</label><input id="agAdvNew" maxlength="80" placeholder="Advertiser name"></div>
        <div class="field"><label>Sector</label>
          ${selectHtml('agAdvCat', (inv.categories || []).map(c => ({ value: c, label: c })))}</div>
      </div>
      <div class="field"><label>Deal name</label>
        <input id="agName" maxlength="120" value="${esc(d?.name || '')}"></div>
      <div class="field"><label>Dates</label>
        ${done ? `<input value="${fmtDate(d.starts)} – ${fmtDate(d.ends)}" disabled title="${d.status === 'cancelled' ? 'Cancelled' : 'Closed'} — its dates stay as they were">`
          : pickerHtml('pkDeal', `${fmtDate(AGD.range.starts)} – ${fmtDate(AGD.range.ends)}`, 0, null,
            rangeCalHtml('deal'), momentRow('deal'))}</div>
      <div class="cols">
        <div class="field"><label>Value</label>
          ${bigNumHtml('agValue', { prefix: '₹', placeholder: '50', defaultUnit: '100000', value: d?.value || undefined })}</div>
        <div class="field"><label>Priced as</label>
          ${selectHtml('agRate', d && !d.rate_type ? [{ value: '', label: 'Not set' }, ...rates] : rates,
            { value: d ? d.rate_type || '' : undefined })}</div>
      </div>
      <button type="button" class="morelink" onclick="agMore()" id="agMoreBtn">${AGD.more ? '− Billing &amp; contact' : '＋ Billing &amp; contact'}</button>
      <div id="agMoreBox" ${AGD.more ? '' : 'hidden'}>
        <div class="cols">
          <div class="field"><label>PO / IO number</label><input id="agPO" maxlength="80" value="${esc(d?.po_number || '')}"></div>
          <div class="field"><label>Payment terms</label>
            ${selectHtml('agTerms', [{ value: '', label: 'Not set' },
              ...(inv.payment_terms || []).map(t => ({ value: t, label: t,
                note: t === 'Advance' ? 'paid before it runs' : `pay ${t.replace('Net ', '')} days after invoice` }))],
              { value: d ? d.payment_terms || '' : undefined })}</div>
        </div>
        <div class="cols">
          <div class="field"><label>Client contact</label><input id="agContactName" maxlength="80" placeholder="Name" value="${esc(d?.contact_name || '')}"></div>
          <div class="field"><label>Their email</label><input id="agContact" type="email" maxlength="120" placeholder="name@agency.com" value="${esc(d?.contact || '')}"></div>
        </div>
      </div>
      <div class="err" id="agErr" style="color:var(--red);font-size:var(--t-xs)"></div>
    </div>
    <div class="sf"><button class="btn ghost" onclick="closeSheet()">Cancel</button>
      <button class="btn" onclick="once(this, saveAgreement)">${d ? 'Save' : 'Create deal'}</button></div>`);
  if (done) AGD.range = null;    // a closed deal's dates are not sent, so they cannot move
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
  if (AGD.editing) return saveDealEdit();
  let advertiser_id = selValue('agAdv');
  if (!advertiser_id) { $('agErr').textContent = 'Choose the advertiser'; return; }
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

async function saveDealEdit() {
  const body = {
    name: $('agName').value, value: bigNumValue('agValue') || 0,
    agency: selValue('agAgency') || '', rate_type: selValue('agRate') || '',
    po_number: $('agPO').value, payment_terms: selValue('agTerms') || '',
    contact_name: $('agContactName').value, contact: $('agContact').value,
    ...(AGD.range ? { starts: AGD.range.starts, ends: AGD.range.ends } : {}),
  };
  const r = await API.deals.update(AGD.editing, body);
  if (!r.ok) { $('agErr').textContent = r.body?.hint || r.body?.error || 'Could not save it'; return; }
  closeSheet(); await refresh(); render();   // the head and the history say it in place
}

/* ================= creative intake =================
   One uploader, used two ways: as its own page, and inline inside the campaign builder
   so that needing a file never costs you the deal you were half-way through building. */
