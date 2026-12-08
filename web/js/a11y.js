/* ═════ a11y.js — what a screen reader and a keyboard need, kept true after every paint. ═════

   8 Dec 2026 (UAT P15). The screens are painted from template strings, and each one remembering to
   tie its labels to its fields and say whether a toggle is on is exactly the kind of thing that drifts.
   So this pass runs after any repaint and states it once, for every screen:

     · a field's label names its control (a typed field by `for`, a menu button by aria-labelledby);
     · a toggle — a segment, a day, a preset — says whether it is pressed;
     · a repaint that throws away the focused control puts focus back on its successor (the same
       control, found by what it does), so a choice in the editor no longer drops you to the page.
   And two things about long names (UAT S15): the whole name on hover where a column cuts it, and a
   count on a field near its limit.

   It reads the DOM and adds attributes; it never changes what a screen shows or does.              */

let a11yN = 0;
const a11yId = (node, prefix) => node.id || (node.id = `${prefix}-${++a11yN}`);

function a11yPass() {
  document.querySelectorAll('.field > label, .rule > label, .ufield > label').forEach(lab => {
    const box = lab.parentElement;
    const ctl = box.querySelector('input:not([type=hidden]):not(.psearch), textarea, .pickbtn, .seg');
    if (!ctl) return;
    if (ctl.matches('input, textarea')) { if (!lab.htmlFor) lab.htmlFor = a11yId(ctl, 'fld'); return; }
    if (ctl.hasAttribute('aria-labelledby')) return;
    const lid = a11yId(lab, 'lbl');
    if (ctl.classList.contains('seg')) { ctl.setAttribute('role', 'group'); ctl.setAttribute('aria-labelledby', lid); }
    else ctl.setAttribute('aria-labelledby', `${lid} ${a11yId(ctl, 'ctl')}`);
  });
  document.querySelectorAll('.seg button, .dpreset, .dow, .vtog, .fchip-tog').forEach(b => {
    const on = String(b.classList.contains('on'));
    if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
  });
}

/* What a control IS, independent of the node that happens to draw it: its id, the address it links
   to, what it does when pressed, or its name — enough to find its successor after a repaint. */
const focusKey = n => !n || n === document.body ? null
  : n.id && !/^(fld|lbl|ctl)-\d+$/.test(n.id) ? `id:${n.id}` : n.matches('a[href]') && n.getAttribute('href') !== '#' ? `href:${n.getAttribute('href')}`
  : n.getAttribute('onclick') ? `do:${n.getAttribute('onclick')}` : n.getAttribute('aria-label') ? `name:${n.getAttribute('aria-label')}` : null;
let lastFocus = null;
document.addEventListener('focusin', e => { lastFocus = { node: e.target, key: focusKey(e.target) }; });

// only when the focused control was itself thrown away by a repaint — never when someone moved on
function refocus() {
  if (!lastFocus?.key || lastFocus.node.isConnected) return;
  if (document.activeElement && document.activeElement !== document.body) return;
  const next = [...document.querySelectorAll('[id], a[href], [onclick], [aria-label]')]
    .find(n => focusKey(n) === lastFocus.key && n.offsetParent !== null);
  if (next) next.focus({ preventScroll: true });
}

/* LONG NAMES (UAT S15). A name cut short by its column shows whole on hover — only when it IS cut, so
   nothing that fits grows a tooltip (the tooltip policy: an exact value, never an explainer). And a
   field with a limit counts down to it once it is near: "72/80", so nothing is ever cut without a word. */
const isCut = el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis';
document.addEventListener('mouseover', e => {
  for (let el = e.target, i = 0; el && el !== document.body && i < 4; el = el.parentElement, i++) {
    if (!(el instanceof HTMLElement) || el.matches('input, textarea, button.pickbtn')) continue;
    if (el.hasAttribute('title') && !el.dataset.cut) return;
    if (isCut(el)) { el.title = el.textContent.trim(); el.dataset.cut = '1'; return; }
    if (el.dataset.cut) { el.removeAttribute('title'); delete el.dataset.cut; }
  }
});

function lenCount(el) {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !(el.maxLength > 0)) return;
  let c = el.nextElementSibling?.classList.contains('lencnt') ? el.nextElementSibling : null;
  const n = [...el.value].length;
  if (n < el.maxLength * 0.8) { c?.remove(); return; }
  if (!c) { c = document.createElement('span'); c.className = 'lencnt'; c.setAttribute('aria-live', 'polite'); el.after(c); }
  c.textContent = `${n}/${el.maxLength}`;
  c.classList.toggle('full', n >= el.maxLength);
}
document.addEventListener('input', e => lenCount(e.target));
document.addEventListener('focusin', e => lenCount(e.target));

const A11Y = new MutationObserver(() => {
  if (A11Y.raf) return;
  A11Y.raf = requestAnimationFrame(() => { A11Y.raf = 0; a11yPass(); refocus(); });
});
A11Y.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
a11yPass();
