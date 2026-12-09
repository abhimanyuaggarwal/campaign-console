/* ═════ views-campaigns.js — The Campaigns room: every campaign on every deal, and what needs ad-ops. ═════

   The room the console opens on (30 Nov 2026). Ad-ops is the only user, and the day starts with
   "which campaigns need me?" — so the first tab answers exactly that, worst first, and the other three
   are the same book cut by where a campaign is in its life. The server decides what needs attention
   (api/book.js — counts and arithmetic on counts, nothing estimated); this file only says it in words.

   Four columns, nothing else: the campaign (with its advertiser and ad type), its flight (with how
   long it has), its delivery (with where it should be by today), and attention — blank when all is
   well. A button appears only where one press fixes the problem. The tabs, the search and the filters
   (Advertiser · Deal · Ad type — Looker's, 9 Dec 2026, on a bar of their own under the tabs) are
   painted once; the rows and the counts repaint, so typing never loses the caret. A filter's counts
   are the open tab's; the tab counts follow the filters. */

const BOOK = { tab: 'attention', rows: [] };

const BOOK_TABS = [
  { id: 'attention', name: 'Needs attention', has: c => !!c.attention && c.attention.kind !== 'ended_short' },
  { id: 'live', name: 'Live', has: c => c.phase === 'live' || c.phase === 'paused' },
  { id: 'upcoming', name: 'Upcoming', has: c => c.phase === 'upcoming' || c.phase === 'draft' },
  { id: 'ended', name: 'Ended', has: c => c.phase === 'ended' },
];

// worst first: what cannot air, then what airs nowhere, what is waiting or stopped, slipping, oversold, running out
const ATT_RANK = ['no_creative', 'not_placed', 'creative_processing', 'paused', 'behind', 'oversold', 'runs_out', 'ended_short'];
const byDay = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const BOOK_SORT = {
  attention: (a, b) => ATT_RANK.indexOf(a.attention.kind) - ATT_RANK.indexOf(b.attention.kind) || byDay(a.flight.starts, b.flight.starts),
  live: (a, b) => a.days_left - b.days_left || byDay(a.flight.starts, b.flight.starts),
  upcoming: (a, b) => byDay(a.flight.starts, b.flight.starts),
  ended: (a, b) => byDay(b.flight.ends, a.flight.ends),
};

const BOOK_EMPTY = {
  attention: ['Nothing needs attention', ''],
  live: ['Nothing is live', ''],
  upcoming: ['Nothing upcoming', ''],
  ended: ['Nothing has ended yet', ''],
};

async function viewCampaigns() {
  const r = await API.campaigns.list();
  if (S.view !== 'campaigns') return;   // left while it loaded
  BOOK.rows = r.ok ? r.body.campaigns : [];
  const open = S.agreements.filter(a => a.status === 'draft' || a.status === 'live');
  const dealList = open.length
    ? `<div class="phint">On which deal?</div>${open.map(a => `
        <button class="opt" onclick="closePickers();buildCampaign('${a.id}','book')">
          <span class="nm">${esc(a.name)}</span><span class="kd">${esc(a.advertiser)} · ${fmtDate(a.starts)} – ${fmtDate(a.ends)}</span></button>`).join('')}`
    : '<div class="phint">No open deal — add one in Deals first</div>';
  $('main').innerHTML = `
    <div class="page-head"><h1>Campaigns</h1>
      <span class="newcamp">${pickerHtml('newcamp', 'New campaign', 0, open.length > 8 ? 'Search deals…' : null, dealList)}</span></div>
    <div class="roombar">
      <div class="rtabs" role="tablist">${BOOK_TABS.map(t => `
        <button class="rtab" id="rtab-${t.id}" role="tab" onclick="bookTab('${t.id}')">${t.name}<span class="rc" id="rc-${t.id}"></span></button>`).join('')}
      </div>
    </div>
    ${toolbarHtml('book', {
      all: () => BOOK.rows, rows: () => BOOK.rows.filter(bookTabNow().has),
      hay: c => hay(c.name, c.advertiser, c.deal, formatName(c.format)),
      fields: [
        { k: 'adv', name: 'Advertiser', of: c => c.advertiser },
        { k: 'deal', name: 'Deal', of: c => c.deal },
        { k: 'format', name: 'Ad type', of: c => c.format, label: formatName },
      ] })}
    <div class="card"><div id="list-book"></div></div>`;
  REPAINT.book = paintBook;
  paintBook();
}

function bookTab(id) { BOOK.tab = id; PAGE.book = 0; paintBook(); }

const bookTabNow = () => BOOK_TABS.find(t => t.id === BOOK.tab) || BOOK_TABS[0];

function paintBook() {
  const found = filterRows('book', BOOK.rows);
  // the tab bar is painted once: only its state and its counts change here
  for (const t of BOOK_TABS) {
    const n = found.filter(t.has).length;
    const tab = $(`rtab-${t.id}`), rc = $(`rc-${t.id}`);
    tab?.classList.toggle('on', BOOK.tab === t.id);
    tab?.setAttribute('aria-selected', String(BOOK.tab === t.id));
    if (rc) { rc.textContent = n ? String(n) : ''; rc.classList.toggle('att', t.id === 'attention' && n > 0); }
  }
  const tab = bookTabNow();
  const rows = found.filter(tab.has).sort(BOOK_SORT[tab.id]);
  paintCount('book', rows.length, BOOK.rows.filter(tab.has).length);
  const filtered = found.length < BOOK.rows.length;
  const empty = !BOOK.rows.length ? ['No campaigns yet', 'Every campaign sits on a deal — start one with New campaign.']
    : !rows.length && filtered ? ['No campaigns match', ''] : BOOK_EMPTY[tab.id];
  $('list-book').innerHTML = rows.length ? `
    <table class="booktbl">
      <thead><tr><th>Campaign</th><th>Flight</th><th>Delivery</th><th>${tab.id === 'ended' ? 'Outcome' : 'Attention'}</th></tr></thead>
      <tbody>${pageOf('book', rows).map(c => `
        <tr class="click" onclick="openCampaign('${c.id}','book')">
          <td>${rowLink(`#campaign/${c.id}`, `<b>${esc(c.name)}</b>`)}<div class="smallnote ell">${esc(c.advertiser)} · ${esc(formatName(c.format))}</div></td>
          <td>${fmtDate(c.flight.starts)} – ${fmtDate(c.flight.ends)}<div class="smallnote">${esc(whenLine(c))}</div></td>
          <td>${deliveryCell(c)}</td>
          <td>${attentionCell(c)}</td>
        </tr>`).join('')}</tbody>
    </table>`
    : `<div class="empty"><b>${esc(empty[0])}</b>${esc(empty[1])}</div>`;
}

const dayWord = n => `${n} day${n === 1 ? '' : 's'}`;

/* Where a campaign is in its life, in the fewest words — this line is the status column. */
function whenLine(c) {
  if (c.phase === 'draft') return c.starts_in ? `Draft · starts in ${dayWord(c.starts_in)}` : 'Draft';
  if (c.phase === 'paused') {
    const on = c.paused_at ? ` ${new Date(c.paused_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : '';
    return `Paused${on} · ${dayWord(c.days_left)} left`;
  }
  if (c.status === 'cancelled') return 'Cancelled with its deal';
  if (c.phase === 'ended') return c.status === 'complete' && c.days_left ? 'Goal reached' : `Ended ${fmtDate(c.flight.ends)}`;
  if (c.phase === 'upcoming') return c.starts_in === 1 ? 'Starts tomorrow' : `Starts in ${dayWord(c.starts_in)}`;
  return c.days_left ? `${dayWord(c.days_left)} left` : 'Last day';
}

/* Delivery is counted (lakh and crore, exact on hover). The bar fills toward the goal; the mark on it
   is where the goal × the share of the flight gone says it should be by today. */
function deliveryCell(c) {
  if (c.deal_type !== 'impressions' || !c.goal) {
    return c.delivered
      ? `<span title="${num(c.delivered)} delivered">${lk(c.delivered)}</span><div class="smallnote">Exclusive</div>`
      : '<span class="smallnote">Exclusive</span>';
  }
  if ((c.phase === 'draft' || c.phase === 'upcoming') && !c.delivered) {
    return `<span class="smallnote" title="${num(c.goal)}">${lk(c.goal)} goal</span>`;
  }
  const pct = Math.min(100, (c.delivered / c.goal) * 100);
  const due = c.phase === 'live' && c.expected ? ` · ${num(c.expected)} due by today` : '';
  const tone = c.delivered >= c.goal ? 'done' : c.attention?.kind === 'behind' ? 'behind' : '';
  const mark = (c.phase === 'live' || c.phase === 'paused') ? `<i style="left:${c.flight_pct}%"></i>` : '';
  return `<span title="${num(c.delivered)} of ${num(c.goal)}${due}"><b>${lk(c.delivered)}</b> <span class="smallnote">of ${lk(c.goal)}</span></span>
    <div class="pbar ${tone}"><b style="width:${pct.toFixed(1)}%"></b>${mark}</div>`;
}

const listOf = names => names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;

// one word for what is wrong, one line for why; red only for what cannot air at all
const ATT_WORDS = {
  no_creative: a => ['No creative', a.starts ? `Starts ${fmtDate(a.starts)}` : 'Nothing attached can air', 'bad'],
  not_placed: a => ['Not placed', `No ${a.slot === 'preroll' ? 'pre-roll' : 'overlay'} line on ${listOf(a.properties)}`, ''],
  creative_processing: () => ['Creative processing', 'With Slike', ''],
  // a pause is somebody's choice, but the goal does not pause with it (UAT S6)
  paused: a => ['Paused', `${a.paused_at ? `Since ${fmtDate(dayAt(a.paused_at))} · owes` : 'Owes'} ${lk(a.owed)}`, ''],
  behind: a => ['Behind', `${a.delivered_pct}% delivered at ${a.flight_pct}% of flight`, ''],
  // the fit card's arithmetic, run for the rest of its flight on counted viewing (UAT S7)
  oversold: a => ['Oversold', `${lk(a.owed)} owed · ~${lk(a.free)} free`, ''],
  runs_out: a => ['Creative runs out',
    `${a.creatives === 1 ? 'Only creative ends' : 'Creatives end'} ${fmtDate(a.creative_ends)} · flight to ${fmtDate(a.flight_ends)}`, ''],
  ended_short: a => ['Ended short', `${num(a.owed)} under goal`, ''],
};
// a button only where one press fixes it — the campaign opens with the library over it, not the editor
const ATT_FIX = { no_creative: 'Add creative', runs_out: 'Add creative' };

function attentionCell(c) {
  const a = c.attention;
  if (!a || !ATT_WORDS[a.kind]) return '';
  const [word, why, tone] = ATT_WORDS[a.kind](a);
  const fix = ATT_FIX[a.kind];
  return `<div class="attn">
    <div class="w"><div class="attk"><span class="adot ${tone}"></span>${esc(word)}</div><div class="smallnote">${esc(why)}</div></div>
    ${fix ? `<button class="btn ghost small attact" onclick="event.stopPropagation();openCampaign('${c.id}','book','add')">${fix}</button>` : ''}
  </div>`;
}
