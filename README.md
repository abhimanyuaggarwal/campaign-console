# Campaign Console

The campaigns side of the ad platform: direct deals today, indirect campaigns next. It was built fresh
for one job first: a direct partner buying impressions on our live properties, with targeting. Its sibling is the **Player Console** (`../panel/`), which is how
the player asks for ads — and the room through which a deal booked here will reach a viewer
(see `docs/LIVE-GAP-ANALYSIS.md`). Until 28 Sep 2026 this was "StreamAds v2 — direct", and for a day "Deals Console"; the name changed
again so it holds indirect campaigns too.

    npm start             →  http://localhost:4100
    npm test              →  62 automated cases (npm run test:api for the fast lane)
    npm run scenario      →  put the console into a named world

## The model

    Advertiser
      └── Agreement        what the client signed — dates, value, owner. Never delivers anything.
            └── Campaign   ONE format, ONE deal type, its own targeting and its own numbers.
                  └── Creative

A spot, an L-band and a companion sold as one deal become three campaigns under one agreement.
The exception is the companion banner: it attaches to its spot, because the two serve together
and count as one impression.

## Decisions taken (4 Aug 2026, with the user)

| | |
|---|---|
| Screens | Web, app and connected TV |
| Deal types | Both — a number of impressions, and exclusivity |
| Creative | We host the files. No partner VAST tags. |
| What we accept | Four kinds of file, all inside the player: video film · L-band · band · full-screen image |
| Placement | A property of the campaign, not the file — in a break (seat + which break) · around the picture · over the picture · on pause · when the video ends |
| Page display | Out. It belongs to the display stack; two systems booking one slot makes availability a lie. |
| Bundling | Agreement → Campaign → Creative, one format per campaign |
| Clash | An exclusivity clash is a hard stop. No override in phase one. |
| Targeting depth | The drill applies across every selected property, not per property |
| FAST | Break position and frequency are owned by the channel schedule — shown, never editable |

## Where things live

    api/inventory.js     properties · platforms · sections · channels · events · regions
    api/formats.js       the four creative types, the placements, and every check
    api/store.js         in-memory stores, seed data, the measured run-rate
    api/availability.js  zone overlap, the clash rule, the free-to-promise ledger
    api/server.js        routes, and the file store behind /uploads
    web/css/01-base.css  the house — tokens, the band, every shared control (the Player Console's grammar)
    web/css/02-screens.css  the screens
    web/js/              one concern per file — the layout table is at the foot of this document

## The two journeys are one

Needing a creative mid-campaign must never cost you the campaign. The uploader is one component used
two ways: as its own page, and inline inside step 3 of the builder with the format already fixed.
Saving there attaches the file and leaves you exactly where you were. From the other side, a cleared
creative offers **Use in a campaign**, which opens the builder with the deal, format and creative set.

We keep the uploaded bytes (`uploads/`, served at `/uploads`), so every screen can show a creative
in place — the list, the builder tiles, the review step — not only the session that uploaded it.

## The file is not the placement

A pause ad and an end card are the same 1920×1080 still; only the moment differs. So the upload asks
what the **file** is, and the campaign asks **where and when** it shows. Ad Manager models it the same
way — a creative there is an asset with a size, and video position is targeting on the line item.

This is also what makes "first ad in the break" a rule the system enforces rather than a note someone
typed. An exclusivity on the last seat no longer collides with one on the first.

| The file | Can show |
|---|---|
| Video film | In a break — any seat / first / last, and any / pre / mid / post |
| L-band | Around the picture |
| Band | Over the picture |
| Full-screen image | On pause · When the video ends |

## Previews

Every creative previews the way a viewer meets it, and the geometry comes from the file's own
dimensions — so an asset authored wrong looks wrong here instead of looking fine. The L-band preview
squeezes the picture for real, which is how you catch a band that would cover the scorecard.

## Draft, active, and the history

A campaign can be **saved as a draft** from any step. A draft may be incomplete, and — the part that
matters — **it reserves nothing**. It does not block anyone's exclusivity and is not subtracted from
anyone's available inventory. So **Activate** is the moment of truth: it runs the full validation and
re-checks the zone against every live booking. If someone took it while you were drafting, you are
told who and when it frees up. A draft was never a hold, and the flow says so.

Editing reuses the builder. Two things are locked with the reason on the label: what kind of file
plays, and how it was sold — both were the basis of the availability check and of the creative already
attached. Everything else can move, and anything that changes the zone or the promise is re-checked
before it is allowed. The review step lists exactly what will change and what it will cost.

Clicking any campaign row opens a **right-hand sheet**: what they own, delivery, creative, and the
full history — who did what, when, newest first. Booking, activating, pausing, resuming and every
edit record themselves. Delivery already counted is never altered by an edit.

## Reporting is a report engine, not a dashboard

    api/reporting.js   the fact store, the dimensions and metrics, the run, the CSV

Choose **rows**, **columns** and **filters**, run it, and get a table you can save, re-run and export.
No screen of someone else's opinions about which five numbers matter.

- **Rows** — any of Date · Campaign · Deal · Advertiser · Ad type · Property · Platform · Section ·
  What was playing · Country, in any order, as many as you like. Each becomes a column.
- **Columns** — Impressions and Watched to the end are **counted**; Completion rate and Share are
  **derived**, and the picker says which is which.
- **Filters** — the same dimension list, so the two can never drift apart. Values are offered from the
  delivery that actually exists, not a hardcoded list.
- **Saved reports** — name it, come back, re-run it. Two ship as examples.

**Running is explicit.** A real query costs something, so nothing fires on a click. Edits stage up,
the primary button turns from *Up to date* into **Run report**, and a banner over the results says
plainly that what you are looking at came from the last run. Export sends the query that was actually
run, not the one being edited.

**The date range is one calendar for both ends** — presets down the left, a month grid on the right.
Click the first day, click the last, and the range fills in between. It opens on the month the current
range starts in, because opening on today leaves almost nothing selectable.

Deliberately not built: scheduling and email delivery.

## Monitoring lives on the campaign

"Is this on track" is a different job from "build me a table", so it sits on the campaign sheet where
the object is — delivered against goal, expected by now, days left, projected finish, and a daily
trend. Ad Manager splits it the same way and the split is the point: the thing you check every
morning belongs on the thing being checked; the thing you build once and re-run belongs in Reports.

**A campaign's `delivered` counter is set FROM the fact rows**, never maintained beside them, so the
sheet, the deal and any report cannot disagree.

Every figure is counted or is arithmetic on counted figures. The one forecast — projected finish —
says so on screen.

## Rules the code keeps

- A refusal names the number we found next to the number we needed.
- Nothing airs until it has passed. A campaign with an uncleared creative waits.
- The format decides what is possible. Impossible combinations are refused, never silently dropped.
- Reported numbers are measured. The availability figure is a forecast and says so.
- Empty list means "all of it", on every targeting dimension.

## Not built yet

A serving path (nothing booked here is asked for by any player yet), counting from real beacons, and
a live inventory adapter. The gap analysis and the rescope are in `docs/LIVE-GAP-ANALYSIS.md`. The
initial use case is **L-bands and tickers on live streams**, landing in the Player Console's Special
slot: the overlay-first re-cut is `docs/OVERLAYS-ON-LIVE-GAP-ANALYSIS.md` (27 Oct 2026), and the
design-system conformance audit against the Player Console is `docs/DESIGN-SYSTEM-AUDIT.md`.

## Design

Since 28 Sep 2026 the console wears the Player Console's design system (the "Player Console" system in
Claude Design): one dark band carrying the three rooms and who is signed in, page heads that own the
room's primary act, a sticky editor header on detail pages, three inks on white, one accent for every act
and selection, state as a dot and a word, the search pill and filter pills above the table card, and a
three-frame dialog ladder (440 confirm · 620 sheet · 860 wide). The stylesheet is split the way the
panel's is — `web/css/01-base.css` is the house, `02-screens.css` the screens; later rules win, so keep
the order. The control layer was brought to the panel's on 31 Oct 2026 (`docs/DESIGN-SYSTEM-AUDIT.md` §4): the
same select (no boxes outside a checklist, ring while open, menu the trigger's width), one segmented
control, tracked uppercase table heads, 36 px fields, `.btn` = the accent act and `.btn.ghost` the outline,
the pager past ten rows, settings as label-and-control rows — and a campaign is a page under its deal,
not a drawer.

## Status — what each value means

Three objects carry a status. They are **not** the same vocabulary, and nothing infers one from
another: a deal can be live while every campaign under it is still a draft.

### Campaign status
Set by the platform, never typed by a seller. `paused` is the only one a human sets directly.

| Value | Means | Set when | Delivers? |
|---|---|---|---|
| `draft` | Saved, holds **no inventory**. Someone else can still take the zone. | Save as draft in the builder | No |
| `live` | Booked and delivering. | Booked, or a draft is activated | Yes |
| `no creative` | Booked and holding its zone, but nothing is attached to play. | Last creative removed from a live campaign | No — the seat goes unfilled |
| `paused` | Deliberately stopped; keeps its zone and its counts. | `POST /v2/campaigns/:id/pause` | No |
| `complete` | Reached the impressions it was sold. | `delivered >= goal` on an impressions campaign | No |

Notes for engineering:
- A draft reserves nothing. Availability deliberately ignores drafts, so **activation re-runs the
  clash check** (`POST /v2/campaigns/:id/activate` can 409 with `ZONE_ALREADY_PROMISED`).
- `complete` is recomputed from counted delivery, not stored as a decision.
- An exclusivity campaign has no goal, so it never becomes `complete`; it simply ends with its flight.
- Editing a live campaign re-derives the status (`no creative` ↔ `live` ↔ `complete`); `paused` and
  `draft` are left alone so an edit never silently restarts something.

### Creative status
Derived from its checks — never set by hand.

| Value | Means |
|---|---|
| `ready` | Every check passed. This is the only state that may be attached to a campaign. |
| `refused` | At least one check failed (wrong size, over the byte ceiling, CMYK, clip too long…). Each failure is machine-readable and names the number found next to the number required. |

Notes for engineering:
- Intake refuses on create (`422 CREATIVE_NOT_ACCEPTABLE` with the full `checks` array), so a
  `refused` record normally only appears when the **spec changes under an existing file**.
- Booking re-checks: attaching a non-`ready` creative fails with `CREATIVE_NOT_CLEARED`.
- Status is per creative, not per campaign — the same file may be `ready` for a Banner and refused
  for an L-band, because the checks are format-specific.

### Deal (agreement) status

| Value | Means |
|---|---|
| `draft` | Created, nothing booked under it yet. |
| `live` | At least one campaign has been booked (set automatically on the first booking). |
| `complete` | Closed off by hand once everything has run. |
| `cancelled` | Called off. Campaigns under it stop counting as booked inventory. |

## Code layout (web/)

No build step — plain scripts, loaded in dependency order by `index.html`. Each file is one concern;
everything is global by design (inline `onclick` handlers), so load order only matters for the
handful of consts read at load time.

| File | Owns |
|---|---|
| `js/util.js` | Shared state `S`, dom/format helpers, numbers-in-words, the `api` transport, `toast`, naming lookups |
| `js/api.js` | **The whole backend, named** — every endpoint as an operation (`API.deals.get`), one swappable transport. No screen writes a URL |
| `js/sheet.js` | The modal sheet + our own `ask`/`askName` dialogs (no native dialogs anywhere) |
| `js/controls.js` | Pickers, selects, number+unit fields, **the one range calendar** (`RANGE_CTX`), listing toolbars/filters |
| `js/stage.js` | The player preview (`renderStage`) for every format × media kind |
| `js/uploader.js` | Creative intake: guided uploader, file reading, poster capture |
| `js/dealform.js` | The New-deal sheet (insertion-order fields) |
| `js/builder.js` | Campaign builder core: state `B`, entry/steps rail, availability + fit card + clash, book/save |
| `js/builder-where.js` | Steps 1–2: what they bought, where it runs (accordions, option gating) |
| `js/builder-creative.js` | Steps 3–4: creative film, rotation, rhythm ribbon, review |
| `js/views-deals.js` | Deals listing, deal page, campaign page (`go('campaign')`), deal peek (a sheet) |
| `js/views-creatives.js` | Creatives listing + the creative sheet |
| `js/reports.js` | Report builder, run, result table, save/export |
| `js/main.js` | Router (`go`), `refresh`, `render`, `boot` |

Server side, one concern per file too: `server.js` (routes), `store.js` (shape + normalising),
`inventory.js` / `formats.js` (what we sell), `availability.js` (the selling brain),
`reporting.js` (facts + the report engine), `describe.js` (records into sentences) — and
`mock/` holding every invented record, which is what gets deleted when a real backend arrives.
`test/` is the suite; `TEST-CASES.md` is generated from it.

The calendar rule: **every date range in the product goes through `rangeCalHtml(ctx)`** — booking
flights, deal terms, per-creative windows, listing filters, report ranges. A context supplies where
its range lives and its bounds (`min`/`max`/`past`); nothing draws its own grid.
