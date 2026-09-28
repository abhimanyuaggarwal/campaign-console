/* ═════ sheet.js — The modal sheet and our own confirm/name dialogs (ask / askName). No native dialogs anywhere. ═════ */

function openSheet(html, wide) {
  $('sheet').classList.toggle('wide', !!wide);
  $('sheet').innerHTML = html;
  $('modal').hidden = false;
  // the first thing to type into or choose — never the ✕, which would open every sheet on a focus ring
  const first = $('sheet').querySelector('input, select, textarea, .pickbtn, button:not(.x)');
  if (first) first.focus();
}

function closeSheet() {
  $('modal').hidden = true; $('sheet').innerHTML = '';
  $('sheet').classList.remove('wide', 'dark', 'cwide');
}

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
        <button class="btn" onclick="askDone(false)">${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger solid' : 'primary'}" onclick="askDone(true)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    el.onmousedown = e => { if (e.target === el) askDone(false); };
    el.querySelector('.btn.primary, .btn.solid')?.focus();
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
        <button class="btn" onclick="askDone(null)">Cancel</button>
        <button class="btn primary" onclick="askDone(document.getElementById('askInput').value.trim()||null)">${esc(confirm)}</button>
      </div></div>`;
    el.hidden = false;
    el.onmousedown = e => { if (e.target === el) askDone(null); };
    const i = $('askInput'); i.focus(); i.select();
  });
}
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) closeSheet(); });

/* ---------- lookups ---------- */
