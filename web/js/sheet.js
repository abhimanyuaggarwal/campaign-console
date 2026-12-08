/* ═════ sheet.js — The side sheet, the modal sheet and our own confirm/name dialogs (ask / askName). No native dialogs anywhere. ═════

   WHERE A THING OPENS (2 Dec 2026):
     side sheet    looking something up without leaving where you are — a creative's record, a deal
                   glanced at from elsewhere, the library when choosing creatives for a campaign. It comes
                   in from the right, the page stays put beneath it, and closing it leaves you exactly there.
     centred       a question or a short task with its own ending — confirm, name, a new deal, an upload,
                   a creative's restrictions on one campaign (the 440 / 620 / 860 ladder).
     page          a thing's home — a campaign, a deal. */

function openSheet(html, wide) {
  $('sheet').classList.toggle('wide', !!wide);
  $('sheet').innerHTML = html;
  $('modal').hidden = false;
  // the first thing to type into or choose — never the ✕, which would open every sheet on a focus ring
  const first = $('sheet').querySelector('input, select, textarea, .pickbtn, button:not(.x)');
  if (first) first.focus();
}

// one way out of either: the side sheet and the centred one are never both open
function closeSheet() {
  $('modal').hidden = true; $('sheet').innerHTML = '';
  $('sheet').classList.remove('wide', 'dark');
  $('side').hidden = true; $('sideSheet').innerHTML = '';
  markPeeked(null);
}

// the row the side sheet is about stays marked in the list beneath, so you know where you were
function markPeeked(key) {
  document.querySelectorAll('[data-peek]').forEach(el => el.classList.toggle('peeked', el.dataset.peek === key));
}

function openSide(html, key = null) {
  markPeeked(key);
  $('modal').hidden = true; $('sheet').innerHTML = '';
  $('sideSheet').innerHTML = html;
  $('side').hidden = false;
  $('sideSheet').scrollTop = 0;
  $('sideSheet').focus({ preventScroll: true });   // the sheet, not a control: nothing lights up on open
}

// a click on the page beside it puts the sheet away; Escape too, unless a menu inside it is open
document.addEventListener('mousedown', e => { if (e.target === $('side')) closeSheet(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $('side').hidden || askResolve) return;
  if (document.querySelector('#side .picker.open')) return;   // that Escape closes the menu (controls.js)
  closeSheet();
});

/* OUR OWN CONFIRM.
   A browser's dialog says the hostname and gives you OK — it cannot say what will be kept, what will
   be lost, or name the button after the thing it does. This one can, and it stacks over whatever is
   already open rather than replacing it. */

let askResolve = null;

function ask({ title, body, confirm = 'Continue', cancel = 'Cancel', danger = false }) {
  return new Promise(res => {
    askResolve = res;
    let el = $('askbox');
    if (!el) {
      el = document.createElement('div');
      el.id = 'askbox'; el.className = 'askwrap';
      document.body.appendChild(el);
    }
    el.innerHTML = `<div class="askcard" role="alertdialog" aria-modal="true">
      <h3>${esc(title)}</h3>
      ${body ? `<p>${body}</p>` : ''}
      <div class="askways">
        <button class="btn ghost" onclick="askDone(false)">${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger solid' : ''}" onclick="askDone(true)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    el.onmousedown = e => { if (e.target === el) askDone(false); };
    el.querySelector('.btn:not(.ghost)')?.focus();
  });
}

function askDone(v) {
  const el = $('askbox');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  const r = askResolve; askResolve = null;
  r?.(v);
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && askResolve) askDone(false);
});

/* Same idea for a name: one field, titled, with the action named after what it does. */

function askName({ title, label, value = '', confirm = 'Save' }) {
  return new Promise(res => {
    askResolve = res;
    let el = $('askbox');
    if (!el) { el = document.createElement('div'); el.id = 'askbox'; el.className = 'askwrap'; document.body.appendChild(el); }
    el.innerHTML = `<div class="askcard" role="dialog" aria-modal="true">
      <h3>${esc(title)}</h3>
      <label class="asklbl">${esc(label)}</label>
      <input id="askInput" value="${esc(value)}" autocomplete="off"
        onkeydown="if(event.key==='Enter'){event.preventDefault();askDone(document.getElementById('askInput').value.trim()||null)}">
      <div class="askways">
        <button class="btn ghost" onclick="askDone(null)">Cancel</button>
        <button class="btn" onclick="askDone(document.getElementById('askInput').value.trim()||null)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    el.onmousedown = e => { if (e.target === el) askDone(null); };
    const i = $('askInput'); i.focus(); i.select();
  });
}
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) closeSheet(); });

/* ---------- lookups ---------- */
