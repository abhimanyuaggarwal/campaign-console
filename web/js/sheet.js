/* ═════ sheet.js — The side sheet, the modal sheet and our own confirm/name dialogs (ask / askName). No native dialogs anywhere. ═════

   WHERE A THING OPENS (2 Dec 2026):
     side sheet    looking something up without leaving where you are — a creative's record, a deal
                   glanced at from elsewhere, the library when choosing creatives for a campaign. It comes
                   in from the right, the page stays put beneath it, and closing it leaves you exactly there.
     centred       a question or a short task with its own ending — confirm, name, a new deal, an upload,
                   a creative's restrictions on one campaign (the 440 / 620 / 860 ladder).
     page          a thing's home — a campaign, a deal. */

/* Focus comes back to whatever opened a dialog, and stays inside it while it is open (UAT P15). */
let openedFrom = null;
const focusables = root => [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])')]
  .filter(x => x.offsetParent !== null || x === document.activeElement);
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const box = askResolve ? $('askbox')?.querySelector('.askcard') : !$('modal').hidden ? $('sheet') : !$('side').hidden ? $('sideSheet') : null;
  if (!box) return;
  const f = focusables(box);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* Has anything been typed into the open dialog? Then a stray Escape or backdrop click asks before
   throwing it away (UAT P13), and so does closing the tab. */
const sheetDirty = () => !$('modal').hidden && [...$('sheet').querySelectorAll('input, textarea')]
  .some(i => i.type !== 'hidden' && i.type !== 'file' && !i.classList.contains('psearch') && i.value !== i.defaultValue);

async function closeSheetAsking() {
  if (sheetDirty() && !await ask({ title: 'Discard what you typed?', confirm: 'Discard', cancel: 'Keep editing', danger: true })) return;
  closeSheet();
}

function openSheet(html, wide) {
  if ($('modal').hidden && $('side').hidden) openedFrom = document.activeElement;
  $('sheet').classList.toggle('wide', !!wide);
  $('sheet').innerHTML = html;
  $('modal').hidden = false;
  // the first thing to type into or choose — never the ✕, which would open every sheet on a focus ring
  const first = $('sheet').querySelector('input, select, textarea, .pickbtn, button:not(.x)');
  if (first) first.focus();
}

// one way out of either: the side sheet and the centred one are never both open
function closeSheet() {
  const wasOpen = !$('modal').hidden || !$('side').hidden;
  $('modal').hidden = true; $('sheet').innerHTML = '';
  $('sheet').classList.remove('wide', 'dark');
  $('side').hidden = true; $('sideSheet').innerHTML = '';
  markPeeked(null);
  if (wasOpen && openedFrom?.isConnected) openedFrom.focus({ preventScroll: true });
  openedFrom = null;
}

// the row the side sheet is about stays marked in the list beneath, so you know where you were
function markPeeked(key) {
  document.querySelectorAll('[data-peek]').forEach(el => el.classList.toggle('peeked', el.dataset.peek === key));
}

function openSide(html, key = null) {
  if ($('modal').hidden && $('side').hidden) openedFrom = document.activeElement;
  markPeeked(key);
  $('modal').hidden = true; $('sheet').innerHTML = '';
  $('sideSheet').innerHTML = html;
  $('side').hidden = false;
  $('sideSheet').scrollTop = 0;
  $('sideSheet').focus({ preventScroll: true });   // the sheet, not a control: nothing lights up on open
}

// a click on the page beside it puts the sheet away
document.addEventListener('mousedown', e => { if (e.target === $('side')) closeSheet(); });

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
    el.innerHTML = `<div class="askcard" role="alertdialog" aria-modal="true" aria-labelledby="askTitle">
      <h3 id="askTitle">${esc(title)}</h3>
      ${body ? `<p>${body}</p>` : ''}
      <div class="askways">
        <button class="btn ghost" onclick="askDone(false)">${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger solid' : ''}" onclick="askDone(true)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    askFrom = document.activeElement;
    pressOnBackdrop(el, () => askDone(false));
    // the safe answer has the focus when the other one destroys something — Enter, Enter never discards
    el.querySelector(danger ? '.btn.ghost' : '.btn:not(.ghost)')?.focus();
  });
}

/* A backdrop closes what it surrounds only when the press STARTS and ENDS on it — a drag that began
   in a field and let go outside is selecting text, not leaving (UAT P13). */
function pressOnBackdrop(el, close) {
  let down = false;
  el.onmousedown = e => { down = e.target === el; };
  el.onclick = e => { if (down && e.target === el) close(); down = false; };
}
let askFrom = null;

function askDone(v) {
  const el = $('askbox');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  const r = askResolve; askResolve = null;
  if (askFrom?.isConnected) askFrom.focus({ preventScroll: true });
  askFrom = null;
  r?.(v);
}

/* ESCAPE, ONE LAYER AT A TIME (UAT P13): a menu first (controls.js closes it), then the question on
   top, then the dialog or the side sheet — and a dialog with typing in it asks before it goes. */
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.picker.open')) return;
  if (askResolve) { e.stopImmediatePropagation(); askDone(false); return; }
  if (!$('modal').hidden) { e.stopImmediatePropagation(); closeSheetAsking(); return; }
  if (!$('side').hidden) { e.stopImmediatePropagation(); closeSheet(); }
});

/* Same idea for a name: one field, titled, with the action named after what it does. */

function askName({ title, label, value = '', confirm = 'Save', max = 120 }) {
  return new Promise(res => {
    askResolve = res;
    let el = $('askbox');
    if (!el) { el = document.createElement('div'); el.id = 'askbox'; el.className = 'askwrap'; document.body.appendChild(el); }
    el.innerHTML = `<div class="askcard" role="dialog" aria-modal="true">
      <h3>${esc(title)}</h3>
      <label class="asklbl" for="askInput">${esc(label)}</label>
      <input id="askInput" value="${esc(value)}" maxlength="${max}" autocomplete="off"
        onkeydown="if(event.key==='Enter'){event.preventDefault();askDone(document.getElementById('askInput').value.trim()||null)}">
      <div class="askways">
        <button class="btn ghost" onclick="askDone(null)">Cancel</button>
        <button class="btn" onclick="askDone(document.getElementById('askInput').value.trim()||null)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    askFrom = document.activeElement;
    pressOnBackdrop(el, () => askDone(null));
    const i = $('askInput'); i.focus(); i.select();
  });
}
pressOnBackdrop($('modal'), closeSheetAsking);

/* ---------- lookups ---------- */
