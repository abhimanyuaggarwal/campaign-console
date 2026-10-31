# Campaign Console × Player Console — design-system conformance audit

**Date** 27 Oct 2026 · **For** product and whoever does the next CSS pass · **Status** applied 31 Oct 2026 — see §4
**Method** Both consoles screenshotted in headless Chrome at 1440 × 900 (26 screens: every list with its
filter menu open, every select open inside a form, the builder's four steps, the campaign drawer, the
new-deal sheet, the reports builder; the Player Console's two lists, the setup editor with the pre-roll's
Special zone open and a unit's select open, an integration editor) and the two stylesheets read side by
side — `campaign-console/web/css/01-base.css` + `02-screens.css` against `panel/web/css/01…12`.

The 28 Sep restyle put the house on: the band, the rooms, the tokens, the page heads, the table card,
the dialog ladder. **What did not move is the control layer** — the dropdown, the segmented control,
the table header, the field — which still wears the pre-28-Sep console's own faces. Since the person
who places a campaign on a break will see both consoles in one afternoon, the controls have to be the
same controls, not two sets that share a palette.

## 1. What matches (leave alone)

| Surface | Verdict |
|---|---|
| Header band: mark · three rooms with counts · who is signed in · profile menu paper | Same markup, same tokens, same heights |
| Page head owning the room's act (`New deal` / `New ad setup`), `.page-sub` | Same |
| Sticky `.ehead` on detail pages (back · name · state · acts) | Same geometry (top 56, 14 px pad, hairline) |
| Table card, row name as the blue door, grey second line, dot-and-word status | Same |
| Search pill + filter pills above the card; count at the right | Same family (console's search carries an icon, panel's does not — fine) |
| Dialog ladder 440 / 620 / 860, scrim, sheet head/body/foot | Same frames |
| Receipt toast (one pill, bottom centre), our own confirm | Identical |
| Format / deal-type tiles ≈ the panel's chooser cards (1.5 px line, accent + soft fill when on) | Close enough |
| Eyebrows (`PROPERTIES`, `THIS CAMPAIGN`, `PREVIEW`) ≈ the panel's zone and section labels | Same voice |
| Accent-soft fact chip (`Exclusive`) ≈ the panel's `.chip` | Same |

## 2. What does not match — the controls

Severity: **High** = a control the panel draws on every screen, drawn differently here · **Medium** = a
surface or state the panel has and this console lacks (or the reverse) · **Low** = cosmetic, or a
code-level drift that only bites when the two stylesheets are merged.

| # | Control | Campaign Console today | Player Console (the system of record) | Sev. | Fix |
|---|---|---|---|---|---|
| 1 | **Dropdown options** | Every option carries a **checkbox with a tick** (`.opt .bx`), on single-pick selects too — Status filter, Advertiser, Priced as, the Lakh/Crore unit. A single choice reads as a checklist | `.sel-opt`: a plain list; the chosen one is accent + bold, hover is an accent-soft fill; **boxes exist only in the checklist picker** (`.shpick`), where several may be ticked | High | Drop `.bx` from `selectHtml` and the filter pills; keep it in the multi-pick pickers (properties, streams, events), which are genuinely checklists. Chosen → `color:var(--accent); font-weight:700`, hover → `--accent-soft` |
| 2 | **Menu geometry** | `.pickpanel` is a **fixed 320 px** paper under any trigger (a 90 px Status pill opens a 320 px menu), radius 12, a heavy two-layer shadow | Menu is the **trigger's own width** (`left:0; right:0`), radius 10, `--shadow-2`, max-height 240; filter-pill menus hug their content (`min-width:180`) | Medium | In `positionPicker`: `minWidth = trigger width`, `width:auto`, 320 only when the menu carries a search field or the calendar. Shadow → `--shadow-menu` (already a token in 01-base) |
| 3 | **Open state on the trigger** | None — a `.pickbtn` looks the same open and closed (only the hover border) | `.select.open` and `.fpill.open .fpill-btn` take the accent border (+ focus ring on the select) | Medium | `.picker.open .pickbtn { border-color:var(--accent); box-shadow:0 0 0 3px var(--ring) }`, filter chips border only |
| 4 | **Segmented control** | **Three faces for one control**: `.segrow .seg` (bordered group, chosen = solid accent, white text — `All │ Choose streams`), `.dpseg` / `.vseg` in reports (bordered, chosen = accent-soft), `.dpreset` pills (chosen = solid accent) | **One** `.seg`: grey track `#edeff5`, 3 px inset, chosen = raised white tab with a 1 px shadow (`Off │ Custom │ Global`, `Yes │ No │ Auto`, `Immediate │ Delayed`) — the most repeated control in the panel | High | Replace all three with the panel's `.seg` rule (and `.seg.small` for row scale). Keep `.dpreset` pills only inside the calendar foot, where the panel has no counterpart |
| 5 | **Value in a sentence** | "On screen for **15 seconds ▾**, back every **8 min ▾**" — accent-soft pills dressed as words; `Tune ▾` as a link-picker | No such control. A per-setting answer is an **`.lr.rule` row**: label column, then the control (seg / number + unit / select), a counted note beside it | Medium | Draw the exposure dials as rows — `Stays on screen for [15 ▾ s]`, `Comes back every [8 ▾ min]`, `The programme sits [Top left ▾]` — the panel's Delivery-settings grammar. The derived line ("a half-hour viewer meets it 3 times") stays under, as the panel's counted notes do |
| 6 | **Table header** | 12 px, sentence case, ink-soft (`Deal · Advertiser · Runs`) | Tracked **uppercase micro-label** (`AD SETUP · PROPERTY · INTEGRATION`), ~10.5 px / 700 / wide tracking (09-chrome.css; the base `th` rule is overridden there) | Medium | One `th` rule, copied from the panel's list; keep `.num` right-aligned |
| 7 | **Field grammar** | Label 12.5 / **500**; input **32 px**; the console's own select is ~34 px beside it; the number+unit field ~38 px | Label 12.5 / **600**; input 9 px pad + 13.5 px type ≈ **37 px**; select 8 px pad ≈ 36 px | Low | One height (36 px) for input, select, pickbtn and the bignum; label weight 600 |
| 8 | **Campaign drawer** | A right slide-over (560 px) for the campaign: facts, Edit · Pause · Remove, a bar chart, history | **No drawer anywhere.** A thing with acts and history is a page under the sticky `.ehead`; a thing with a few facts is a 620 sheet | Medium | Make the campaign a page under its deal (`Edit · Pause · Remove` in the head's act seat, delivery and history as cards). Also a defect seen in the capture: the preview thumbnail sits over the drawer's ✕ |
| 9 | **Builder acts** | `Back · Save as draft · Continue` in a **fixed bottom bar** (`.actbar`) | Page-level acts live in the `.ehead` (`Save · Publish`); the panel's wizard is a dialog with its own foot | Low | Decide: keep the bar for the four-step journey (it is honest about where the act sits) or move `Save as draft · Continue` into the head. Either way the step rail stays |
| 10 | **Chevron** | An SVG stroke chevron on every picker | `▾` glyph, 10 px, faint | Low | Pick one; the glyph is cheaper and already everywhere in the panel |
| 11 | **Pager** | Count only (`3 deals`) | `1–10 of 10 ‹ ›` once a list passes ten | Low | Adopt the panel's pager when any console list can exceed ten |
| 12 | **Filter token** | `Name · Value ✕` — a split pill with its own clear | The pill turns accent and shows the value; clearing is in the menu | Low | Console-only extension; keep it (it is additive) and record it in the design system, or drop it for parity |
| 13 | **Button classes** | `.btn` is the **outline**, `.btn.primary` the accent | `.btn` is the **accent**, `.btn.ghost` the outline | Low | No visible gap today. Flip the console's defaults before the shared `console-base.css` extraction (LIVE-GAP-ANALYSIS C9), or every merged button inverts |
| 14 | **Console-only controls** | Range calendar (+ tentpole jumps), day-of-week circles + presets, the fit card, the exposure preview stage | No counterpart | — | Keep — one control per concept, and the panel has no date range to share |
| 15 | **Profile menu** | "Sign-in is managed outside this console" (dim) | View profile · Log out, a real session | — | Not a style gap: the identity gap (P9 in the gap analysis) |

## 3. Recommended order

One CSS pass with two JS touches, tests staying green:

1. **#1 options** — `selectHtml` and `toolbarHtml` stop emitting `.bx`; `.opt.on` becomes accent + bold.
   Check `test/specs` for selectors that click `.opt .bx` before cutting.
2. **#4 one segmented control** — port the panel's `.seg` / `.seg.small` into 01-base, retire `.segrow`,
   `.dpseg`, `.vseg`.
3. **#3 open state** and **#2 menu geometry** — a rule each, plus `minWidth` in `positionPicker`.
4. **#6 table header**, **#7 field heights** — rules only.
5. **#5 dials as rows** and **#8 drawer → page** — the two structural ones; do them with the overlay
   rescope (OVERLAYS-ON-LIVE-GAP-ANALYSIS.md), since the "How often it shows" step is the one that
   changes anyway.

Re-screenshot the same 26 screens after; the list above is the checklist.

## 4. What was done (31 Oct 2026)

Applied in one pass, 63 cases green (`DL-09` added for the campaign page), every console screen re-shot:

| # | Done | Where |
|---|---|---|
| 1 | `selectHtml` no longer emits a box; the chosen option is accent + bold, hover is accent-soft. The box stays only in the checklists (properties, streams) | `controls.js`, `02-screens.css` `.opt` |
| 2 | The menu is the trigger's own width (`positionPicker` sets `min-width`), 320 only when it carries a search, 428 for the calendar; radius 10, `--shadow-2` | `controls.js`, `.pickpanel` |
| 3 | `.picker.open .pickbtn` takes the accent border + ring; a filter chip the border only | `02-screens.css`, `01-base.css` |
| 4 | ONE `.seg` (the panel's rule, in 01-base) — `.segrow`, `.dpseg`, `.vseg` deleted; short dial choices draw it too (`.seg.small`) | `01-base.css`, `builder-where.js`, `builder-creative.js` |
| 5 | The exposure step is rows: `Stays on screen for · Comes back every · (Moves) · Where it sits`, label then control, the derived line under them as `.rnote`; fine-tune opens more rows | `builder-creative.js` `rhythmHtml`, `.rules/.rule` |
| 6 | `th` = 10 px / 700 / .7 px tracking / uppercase / ink-faint — the panel's `thead th` | `01-base.css` |
| 7 | Label 600; input, select and `.pickbtn` at 36 px, 13–13.5 px type | `01-base.css`, `.pickbtn` |
| 8 | **The campaign is a page** under its deal (`go('campaign')`, `.ehead` with Edit · Pause/Resume · Remove · Activate; what airs left, delivery + creatives + history right). The deal peek is a 620 sheet. `#cdrawer`, the drawer CSS and `closeCampaignDrawer` are gone | `views-deals.js`, `main.js`, `index.html`, `02-screens.css` |
| 9 | Kept: the builder's bottom bar (a four-step journey's act sits where the step ends) | — |
| 10 | `▾` glyph on every picker; the SVG chevron is gone | `controls.js` |
| 11 | The panel's pager (`1–10 ‹ ›`) in every list bar, drawn once a list passes ten (`pageOf`); a new filter starts at page 1 | `controls.js`, the three list painters |
| 12 | Kept: the `Name · Value ✕` filter token (additive; the panel's pill turns accent, this one also names the value) | — |
| 13 | `.btn` IS the accent, `.btn.ghost` the outline, `.btn.small` — every `class="btn…"` in the JS flipped by script; `.btn.primary` no longer exists | `01-base.css`, all `web/js` |
| 14–15 | Unchanged (console-only controls; identity is P9 / G13) | — |
