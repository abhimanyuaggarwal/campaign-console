# Campaign Console

The campaigns side of the ad platform: direct deals today, indirect campaigns next. It was built fresh
for one job first: a direct partner buying impressions on our live properties, with targeting. Its sibling is the **Player Console** (`../panel/`), which is how
the player asks for ads — and the room through which a deal booked here will reach a viewer
(see `docs/LIVE-GAP-ANALYSIS.md`). Until 28 Sep 2026 this was "StreamAds v2 — direct", and for a day "Deals Console"; the name changed
again so it holds indirect campaigns too.

    npm start             →  http://localhost:4100
    npm test              →  238 automated cases (npm run test:api for the fast lane)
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
| Screens | Web, mobile web, AMP, app and connected TV — measured, never sold; overlays render on all but TV |
| Deal types | Both — a number of impressions, and exclusivity |
| Creative | We host the files. No partner VAST tags. The agency may add its own pixels on a video spot (30 Nov 2026) |
| What we accept | Inside the player only: the overlays (L-band · banner · ticker strip — typed into a strip by the console since 9 Dec 2026) and, since 30 Nov 2026, the **video spot** — a film with sound on the live pre-roll and, since 9 Dec 2026, in the stream's own breaks. The full-screen still (pause, end card) is decided, not built |
| Placement | A property of the campaign, not the file — around the picture · over the picture · the crawl · the pre-roll, plus the stream's own mid-roll markers and a Special Live event's end when the campaign takes them |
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
    api/book.js          the Campaigns room: every campaign's phase and the one thing that needs ad-ops
    api/server.js        routes, and the file store behind /uploads
    web/css/01-base.css  the house — tokens, the band, every shared control (the Player Console's grammar)
    web/css/02-screens.css  the screens
    web/js/              one concern per file — the layout table is at the foot of this document

## The two journeys are one

Needing a creative mid-campaign must never cost you the campaign. The uploader is one component used
three ways: as its own page, inline from the editor's Creatives section with the ad type and advertiser
already fixed (saving attaches every file that passes and leaves you exactly where you were), and
inside a creative's sheet as **Replace file**. From the other side, a creative offers **Use in a
campaign**, which opens the editor with the deal, format and creative set.

## Creative intake (30 Nov 2026)

Studied against Ad Manager, Campaign Manager 360, DV360, The Trade Desk, FreeWheel and Meta
(`docs/CREATIVE-INTAKE.md`), then decided with the user:

- **Drop first, ask nothing.** Ad-ops chooses the advertiser and drops a whole delivery at once (up to
  50 files, any mix). The browser reads each file's own facts (`probe.js` — pixels, length, codec,
  frame rate, sound, loudness to BS.1770, a fingerprint) and the server's checks say which ad type it
  is: the one it passes; sound tips a tie toward a spot; when nothing passes, the nearest by failures
  and shape — so the fixes shown are for the type it was meant as. Every other type greys out where it
  sits with its reason. A file already in the library is named, never refused.
- **Saving is the approval** (decision 2, 1 Dec 2026 — ad-ops is the only user, so the uploader is the
  approver). The platform's checks gate the door (the number found next to the number needed); a file
  that passes is `ready` the moment it is saved — a spot when Slike has made its copies. There is no
  review queue and no reject path. (30 Nov had added an ad-ops approval step; it lasted a day.)
- **A corrected file is a new version** of the same creative and goes on air the moment it is saved; a
  spot's waits beside the one on air while Slike encodes it, and if Slike cannot, it waits there as
  **Needs a fix** with Slike's words while the old one keeps airing. Every version stays in the history.
  A new website or new pixels are versions too — they change what a viewer meets or what fires — and
  air at once. Name, labels, language, note and the offer date never make a version.
- **The details**: language (searchable), labels, a note for whoever traffics it, the **offer's last
  day** (after it the creative reads `ended` and stops airing everywhere, by itself), and a **website**
  a tap opens while the stream keeps playing (optional; the player decides where taps work).
- **Archive, not delete.** A creative something has run is archived — out of every list and picker,
  history intact, one click back — and never while a campaign that can still run holds it.
- **The library's statuses are five**: Ready · Processing · Needs a fix · Ended · Archived.
- **Newest first** (8 Dec 2026, walkthrough): the Creatives room lists what was uploaded last at the top —
  what you just saved is what you came to find.

## The upload screen (1 Dec 2026; a grid since 8 Dec 2026)

8 Dec 2026, user review ("feels too weird … not maturely and sleekly designed for enterprise"; call: the
enterprise grid). Ad-ops is the only user and saving approves (decision 2). The page is **Upload
creatives** with Save in its head, then:

- **Setup** — two fields: **Advertiser** (read from the file names when every name that says one says
  the same one — `freshfizz_diwali_lband.png` — never guessed again once chosen; with none, Save says
  so on hover) and **Add to campaign** (optional; that advertiser's campaigns that have not ended; greyed
  until the advertiser is known). With a campaign chosen the field says what it will take —
  `Takes 2 of 5 — L-bands only`: a campaign plays one ad type.
- **Empty** — the drop, and a card per ad type with what it takes (size, file types, length) and its
  template. Up to 50 files at a time.
- **The grid** — one table: a **bar** counting the files (`6 files · 5 ready to save · 1 to fix`, Add
  files), the column heads, and a row per file: tick · picture · **name** (editable; size and kind under
  it) · **Type** (a select only when the file fits two) · **Checks** (`Passed` or `2 to fix`) ·
  **Language** · **Website** · **Offer ends** · **Open · Remove** in words (8 Dec 2026, walkthrough: a bare
  × and a clickable row hid that a file opens). The fields are quiet text at rest; on the row you point
  at, every one shows itself as a field. A file already in the library is named under its name, never refused.
- **Tick rows and the bar fills them** — Language (checklist), Website (a bare address gains https://),
  Offer ends (the one calendar), a Label — on the ticked files that pass; **Remove N** takes the ticked
  ones off. The head's box ticks every file. One place sets a value for many files. Saving clears the
  ticks — a selection is for editing before Save.
- **Open (or a click on the row) shows it in the side sheet** (560): the file in the player, its facts (ad type, size, length,
  file), its details (language, website, offer end, labels, note, a spot's pixels) and **every check**
  with its finding. A file that fails shows itself as sent, its checks, **Replace**, the template and a
  file that passes for its type; on its row it is one red line and Replace, and it is left out of the save.
- **Save N is the approval** — a still is `ready` at once, a spot the moment Slike answers
  (`encode.js` puts a spot's new file on air itself).
- **Then the campaign.** With a campaign chosen, it takes the saved files of its type and the page opens
  on that campaign's **Creatives & rotation** card, with the receipt `2 added to … · 1 more in the
  library`. With none, the page becomes **Put them on a campaign**: that advertiser's campaigns that play
  what was saved and have not ended, one button each — **Attach** or **Add to rotation** — which adds
  them and opens the same card. One faint line names any file not saved.

The same component sits inside the builder and the campaign page (Upload new: advertiser and ad type
fixed, "Add N" attaches) and inside a creative's sheet (Replace file: one file, "Save as version N").

## The video spot (30 Nov 2026 · breaks and skip 9 Dec 2026)

A film with sound that plays once as a viewer arrives, before the live stream — the player's pre-roll
break, whose Special line points at this console (`GET /v2/serve/preroll`, answered in VAST 4.2). Any
length from 5 to 30 s, no companion (page display stays out — reaffirmed 9 Dec 2026), no fixed cuts. We
host the master; the agency may add its own pixels. **Slike's video pipeline** makes the copies a player
picks from and evens the loudness to −24 (user call) — the console never encodes: a spot reads
`processing` until Slike's callback (`POST /v2/creatives/:id/encoded`) arrives, then `ready` with no
other step — or `needs fix`, with Slike's reason, when it could not encode the file. A master in HEVC
or ProRes passes with a **note** on its Codec check (`warn: true` — Slike re-encodes it); a codec
nobody has named is still refused (9 Dec 2026).

**The breaks it takes (9 Dec 2026, user call: only on the stream's own markers).** Pre-roll is what a spot
is. A campaign may also take **mid-roll** — the player asks `GET /v2/serve/midroll` on a break marker
the stream itself carries (SCTE-35) — and **post-roll** — `GET /v2/serve/postroll` when a Special Live
event ends. The console never times a break. Post-roll is refused by name (`BREAK_NOT_POSSIBLE`) on a
campaign not bought on Special Live, because FAST channels and loop lives never end; the editor greys it
where it sits with the same words. Each break is its own line in the Player Console, wired per surface;
a break with no line on some of the campaign's surfaces is named on the campaign (`surfaces.also`).
**Skippable** is the campaign's setting (ad-ops is the only user, so it sits where the campaign is set):
not skippable by house default, or skippable after 5 s — then the VAST carries `skipoffset="00:00:05"`
and the JSON `skip_after_s: 5`. These three are the spot's schedule dials (`midroll` · `postroll` ·
`skip_after_s`), on the **Breaks** card of the campaign page and the editor's Breaks section — the spot
has no clock, no cue and no 30-minute view.

Each break is its own seat: capacity is counted from that break's viewing only (pre-roll, mid-roll and
post-roll apart — a post-roll seat holds nothing on a stream that never ends), spots never draw on the
overlay strip's turns (or it on theirs), and every line is wired per surface separately from the
out-stream one. Exclusivity stays zone-wide, every format, both directions.

We keep the uploaded bytes (`uploads/`, served at `/uploads`), so every screen can show a creative
in place — the list, the editor's tiles and its player — not only the session that uploaded it.

## The file is not the placement

A pause ad and an end card are the same 1920×1080 still; only the moment differs. So the upload asks
what the **file** is, and the campaign asks **where and when** it shows. Ad Manager models it the same
way — a creative there is an asset with a size, and video position is targeting on the line item.

This is also what makes "first ad in the break" a rule the system enforces rather than a note someone
typed. An exclusivity on the last seat no longer collides with one on the first.

| The file | Can show |
|---|---|
| L-band | Squeeze-back |
| Band | Overlay |
| Ticker strip (uploaded, or typed and drawn by the console) | Crawl |
| Video spot | Pre-roll, as the viewer arrives — plus the stream's own mid-roll markers and a Special Live event's end when the campaign takes them |
| Full-screen image | On pause · When the video ends (decided, not built) |

## Previews

Every creative previews the way a viewer meets it, and the geometry comes from the file's own
dimensions — so an asset authored wrong looks wrong here instead of looking fine. The L-band preview
squeezes the picture for real, which is how you catch a band that would cover the scorecard. An
overlay's preview draws no play bar (8 Dec 2026, UAT polish): an overlay airs while the player's
controls are hidden, and the bar sat over the L-band's base line. The spot's placeholder and a pause
still show the player.

Where an overlay sits is the **player's layout**, never a dial (1 Nov 2026): the player's display
slots — `L-band 50` for an L-band, `Player bottom` for a banner or a ticker, `Player top` drawable but
not yet used — previewed clean on the format tiles, and named as a fact (**Position**) beside the
Schedule's controls — on the campaign page and in the editor, whose rail's player draws it. The list grows as the player builds more; the real
sizes are the player's, and no campaign carries geometry.

## Voice (2 Dec 2026)

Ad-ops is the only user (30 Nov 2026), so the console speaks the trade's words and explains nothing an
expert already knows (decision 1, CLAUDE.md principle 5). The pass on 2 Dec:

- **Trade words.** Placements are Squeeze-back · Overlay · Crawl · Pre-roll; delivery settings are First
  at · On screen · Repeats every · Motion (Crawl · Flip); the schedule line reads `10s every 5 min ·
  first at 30 s`, a spot's `Pre-roll · once per session`; the inventory is **Streams** everywhere; a
  deal's table has Ad type · Flight · Goal, the deals list Dates; Renditions and Pixels on a spot.
- **No explainers.** Gone: the ad-type tiles' descriptions, the player caption under every creative,
  "a tap does nothing", "it stops airing by itself after this day", "Slike's count is the only count",
  the deal form's hints (agency, value, CPM, PO, payment terms), every empty state's second sentence,
  the reports' "set up the query on the left". Dialogs keep the consequence and lose the lecture.
- **Facts read right.** A campaign past its last day reads **Ended**, not Live (`campStatus`); after
  the flight the delivery card says **Ended short** (or Delivered), not Behind; lakh and crore carry one
  decimal and round down (`14.5L`, never `15L`), and the deals list speaks them too (`₹50L`,
  `14.5L of 48L`), exact on hover.
- **Refusals in the same voice** — `Choose the ad type`, `Set the goal`, `Name the deal`, `Sold-as is
  locked once booked — duplicate the campaign instead`.

## The campaign editor — one page (2 Dec 2026)

Ad-ops books campaigns all day, so the four-step wizard (What they bought → Where it runs → How it
runs → Review) became **one page** (decision 4). Four section cards, every one open:

- **Campaign** — ad type (the only question until it is answered; then a row, locked on a booked
  campaign or a duplicate), **name** (defaults to `Ad type — Deal`; editing keeps the campaign's own),
  sold as (Impressions · Exclusive), goal (a number and Thousand · Lakh · Crore — the words every
  other screen reads back in; 8 Dec 2026), flight (the one calendar), days.
- **Targeting** — properties, then the streams (FAST · Special Live · Live Streams) with their dayparts; anything the platform
  would refuse greys out where it sits, wearing the holder.
- **Creatives & schedule** — one section, the campaign page's one run card in the same flow (9 Dec
  2026, user call; `run.js runFlowHtml`, drawn by the same code — 8 Dec 2026, walkthrough: the editor
  said "Delivery", "30 seconds" and a Frequency line where the page drew the view in `30 s`), a step's
  name on the left and its controls on the right: **Creatives** — the page's rows: a letter each, the
  picture, the facts that bound it, the weight edited on the row (Weighted), ↑↓ (Sequential, Carousel),
  **Open · Limits · Swap · Remove** (Swap keeps the place's weight and limits, as on the page — 9 Dec
  2026), then **＋ Add creative** (the library sheet, Upload new inside it) and only the problems (a clip
  longer than the hold, a property no creative may run on); **Rotation** (greyed with the reason beside
  it; a carousel adds **Each for**; `On screen 15 s fits one 10 s turn — keep it up 20 s or more`; on a
  carousel the holds too short for its two turns grey in **On screen** — `Each for 5 s needs 10 s or more`);
  **Schedule** — First at · On screen · Repeats every · Motion and Direction (ticker; Direction greys on
  Flip) · On cue, and the view right
  under them (`6 showings in a 30-minute view`); **In the player** — **Position** (a fact; the rail's
  player draws it). A spot's section is **Creatives & breaks**: its third step is **Breaks** (9 Dec
  2026) — Pre-roll as the fact, Mid-roll and Post-roll as the choice (post-roll greyed `Only Special Live
  ends` where it cannot be given), Skippable — the same the campaign page draws. Everything waits for
  Save changes. The rail's list says each change in the words the history will
  keep, line for line (CHG-01): `Goal 20L → 25L`, `Properties + Navbharat Times`, `Streams + Live
  Streams`, `Daypart All day → Evening`, `Days Every day → Weekdays`, `On screen 10 s → 15 s`, `Creative
  added: X`, `Limits X none → Only Times of India`, `Rotation Even → Sequential` — in the order the changes were made, never by field (9 Dec 2026, O5 of the run-card UAT): a change undone by hand gives its place up, and the history reads the same order (CHG-12). **Undo changes** sits
  on that list and puts everything on it back to the campaign as saved; it shows only once something
  moved, and only on an edit — the one with a saved state to go back to (9 Dec 2026, third walkthrough:
  it sat on the Schedule and undid only the schedule while the list beside it named three changes;
  before that it was a "Reset" to the house defaults that switched a live campaign's cues off). The
  rail's player is captioned with what it shows (`Preview · B · name`) once there are two.

The **rail** beside them holds the answer: on an edit, the list of changes first (with what they
cost: a goal under what is delivered, a flight ending in the past); then the zone — Already promised
with the ways out, or Fits / Just fits / Doesn't all fit with the levers (Trim the goal to a number
someone would write down, Run it N days); then the player, drawing the chosen creative under every
delivery setting, with who else takes turns on the strip. The act is in the sticky head — **Save as
draft · Book campaign** (or **Save changes**) — and when Book is held back, the reason sits beside it
(Set the goal · Already promised · …). No availability answer, no Book. From the press until the
answer both acts are locked and the pressed one reads **Booking…** / **Saving…** — a double-click once
booked twice (UAT P12, 8 Dec 2026); the server also treats the identical request from the same person
within five seconds as the same booking.

Leaving with work unsaved asks first — a half-built campaign *and* an edit with changes not yet saved
(`Leave without saving 2 changes?`), with the safe answer focused so Enter, Enter never discards; reload,
Back past the console or closing the tab asks the browser's own question (UAT P13).

**Duplicate** (the campaign page's ⋯) opens the editor as a new campaign from an old one: same ad type
(locked), sold-as, goal, targeting, delivery, rotation and creatives, named `… (copy)`; the flight
starts today at the earliest and keeps its length, never past the deal's last day; a creative that can
no longer air is left out, by name. Once the deal has ended, Duplicate is greyed in the ⋯ with the date.
A new flight, or a near-copy, in one click.

**A flight sits inside its deal** (2 Dec 2026). The flight calendar greys the days outside the deal, a
tentpole the deal doesn't cover is greyed with the deal's dates, and a "free from" date past the deal's
end is said, not offered. The server refuses the rest both ways — `FLIGHT_OUTSIDE_DEAL` on a booking or
an edit, `DEAL_DATES_CUT_CAMPAIGNS` when a deal's dates would be cut under a campaign already on it.

## Draft, active, and the history

A campaign can be **saved as a draft** at any point. A draft may be incomplete, and — the part that
matters — **it reserves nothing**. It does not block anyone's exclusivity and is not subtracted from
anyone's available inventory. So **Activate** is the moment of truth: it runs the full validation and
re-checks the zone against every live booking. If someone took it while you were drafting, you are
told who and when it frees up. A draft was never a hold, and the flow says so.

Editing is the same page. Two things are locked: what kind of file plays, and how it was sold — both
were the basis of the availability check and of the creative already attached. Everything else can
move, and anything that changes the zone or the promise is re-checked before it is allowed. The rail
lists exactly what will change and what it will cost.

Clicking any campaign row opens its page: what airs, the terms, delivery, and the full history — who
did what, when, newest first. Booking, activating, pausing, resuming and every
edit record themselves. Delivery already counted is never altered by an edit.

**History is the last card of the right rail on every record** (8 Dec 2026, user review: "at some place
it's below, at some place it's in the right" — one place, one grammar; 9 Dec 2026, user call: that place is
the right rail, as the Player Console's record pages carry theirs): under the deal's Terms on the deal page,
under Delivery and Terms on the campaign page, and the last section of a creative's sheet, in the same
timeline rows everywhere. The deal page is the same grid as the campaign's (9 Dec 2026): its campaigns keep
most of the width, and a 400 px rail carries its terms — advertiser (via the agency), flight, value and
rate, PO, payment terms, contact — then its history.

## Running an overlay on live (8 Dec 2026)

User review: "have you taken into account all the use cases … when we upload L-band / ticker in a live
stream — where are the configurations, multiple creatives, refresh rate, round robin?" The calls, built:

- **Four rotations.** *Even* and *Weighted* draw afresh each showing (weighted by the shares). *Sequential*
  is a real round robin across a viewer's showings: the player sends `showing` (0, 1, 2 … for the
  session) on each ask and gets creative `(stable start + showing) mod N`; without it a viewer meets one
  creative, and the answer says so in a hint. *Carousel* (overlays only) puts **every creative in every
  showing**, one after another, each **Each for** `flip_s` seconds (L-band and banner 5 · 10 · 15, ticker
  15 · 20 · 30), the last turn taking what is left of the hold, starting where that viewer's last showing
  stopped. It needs two turns in one showing — refused by the numbers (`CAROUSEL_TOO_SHORT`: `On screen
  10 s fits one 10 s turn — keep it up 20 s or more, or show each for 5 s`) and greyed where it sits. A spot
  plays one creative a break (`ROTATION_NOT_POSSIBLE`). **One showing is one impression**, whatever a
  carousel flips through in it: the slot was bought once, so capacity does not move.
- **The refresh rate is the schedule** — First at · On screen · Repeats every — edited in place on the
  campaign page, drawn as a 30-minute view (see *The campaign page*).
- **The moment trigger.** A campaign set to **Also on cue** can be shown at a moment live ops chooses (a
  wicket, a timeout) on top of its timed cadence: **Show now** on its page (a menu of property × kind
  of live when it runs in more than one; always beside a live overlay's On cue control, greyed with
  `Needs Also on cue` under it until it takes cues; while a cue is on air the control says `On air ·
  Cricbuzz until 14:32:10`, IST, and that place greys in the menu) — `POST /v2/campaigns/:id/cue`. Players poll
  `GET /v2/cues/now` (every 5 s) and ask `/v2/serve` with the `cue_id`; a cue is taken for its hold plus
  a 10-second pick-up window, one cue on air per property × kind at a time. Refused by name: not live,
  timed only, not where it runs, outside its flight/days/daypart, nothing ready, a cue already on air.
  The history keeps every cue.
- **Left out, on purpose:** per-creative dayparts, competitive separation, a per-session cap (1 Nov
  call), typed tickers (strips only until the player can draw type), named events (`NAMED_FEEDS_NOT_YET`).

## Reporting is a report engine, not a dashboard

    api/reporting.js   the fact store, the dimensions and metrics, the run, the CSV

Choose **rows**, **columns** and **filters**, run it, and get a table you can save, re-run and export.
No screen of someone else's opinions about which five numbers matter.

- **Rows** — any of Date · Campaign · Deal · Advertiser · Ad type · Property · Event or channel ·
  Distribution partner, in any order, as many as you like. Each becomes a column.
- **Columns** (8 Dec 2026, UAT S2–S3) — **Impressions**, **Completed** (still on screen when its time
  ran out — a spot watched to its end, an overlay held for its hold; never "Views", which this trade
  reads as a viewable impression) and **Taps** (the viewer opened the creative's website — counted only
  where a tap opens one, and blank, never 0, where nothing could be tapped) are **counted**; **Completion
  rate** and **CTR** are **derived**, worked out from two counts in the same row (CTR over the impressions
  that could be tapped; a total's from the totals, never an average of rows), and the picker says which
  is which.
- **Filters** — the same dimension list, so the two can never drift apart. Values are offered from the
  delivery that actually exists, not a hardcoded list. Since 9 Dec 2026 a report filter is the listing
  filter (Looker's — see Design): a row says **is** (`[values]`) or **is not** (`{ not: [values] }`),
  ticked in a menu that opens as the filter is added; a tick is staged, and Run report says so.
- **Saved reports** — name it, come back, re-run it. Two ship as examples. A saved report must be one
  that can run — known rows and columns, at least one of each (`REPORT_INVALID`, UAT S16); the list
  leaves out anything it cannot read rather than going blank.
- **When it was counted** — the foot says "Counted by Slike to 8 Dec, 14:00" (UAT S5).
- **Dates read as days** — a Date row says 27 Nov like every other screen; ISO (`2026-11-27`) stays in
  the CSV, where a machine reads it (UAT polish).
- **The CSV** (UAT S11) carries an id column after every Campaign, Deal and Advertiser column, so two of
  the same name stay apart, and a name that starts with `=` `+` `-` `@` is written with a leading quote so
  a spreadsheet shows it rather than running it.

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

**Counts say when they were taken** (8 Dec 2026, UAT S5). Slike's counts arrive through the day, so the
delivery card's foot says "Counted to 8 Dec, 14:00", and the day they were read on is only so far: its
bar is pale and marked **so far**. The mock reads its counts once, when the world is built — a server
left running past midnight says yesterday's time instead of passing it off as today's.

Every figure is counted or is arithmetic on counted figures. The one forecast — projected finish —
says so on screen.

## The Campaigns room (30 Nov 2026)

Ad-ops is the only user of this console, and their day starts with one question: which campaigns need
me? So the console opens on **Campaigns** — every campaign on every deal in one list — and the first tab
answers that question, worst first. The other three cut the same book by where a campaign is in its
life: **Live** (paused ones sit here and say so), **Upcoming** (drafts sit here and say so) and **Ended**.
One search box narrows every tab, and the tabs' counts follow it.

Four columns and nothing else: the campaign (advertiser · ad type under it), its flight (with how long
it has, or when it starts), its delivery (lakh and crore, exact on hover; the bar fills toward the goal
and its mark is where the goal × the share of the flight gone says it should be by today), and
**attention** — blank when all is well. What needs attention is decided by the server (`api/book.js`,
`GET /v2/campaigns`) and is always a fact or arithmetic on counted delivery, never an estimate:

| Shown | Means |
|---|---|
| **No creative** | Booked, and nothing attached can play — named before its first day |
| **Not placed** | Booked, and no player on its properties carries its line (names them) |
| **Creative processing** | Every creative it holds is still with Slike |
| **Paused** | Paused while it still owes impressions in a flight not yet over — since when, and what it owes (8 Dec 2026, UAT S6: a pause is somebody's choice, the goal doesn't pause with it) |
| **Behind** | Counted delivery at or under 95% of what is due by today — the campaign page's own pace |
| **Oversold** | What it is still owed is more than its zone's counted viewing leaves free after what the others in it are owed — the fit card's arithmetic, run for the rest of its flight; owed next to ≈ free (UAT S7). No counted viewing, no flag |
| **Creative runs out** | Every creative that can play ends before the flight does |
| **Ended short** | (Ended tab) the impressions owed |

A button appears only where one press fixes the problem: **Add creative** opens that campaign's page
with the library sheet over it. **New campaign** asks which deal first. A campaign opened from the room goes back
to the room, and so does the editor; opened from a deal, they go back to the deal. The editor opened
from a campaign (Edit, Duplicate) goes back to that campaign.

Numbers speak one dialect across the console since the same day: lakh and crore, and below a lakh the
exact figure (`46,406`, never `46.4k`).

## The campaign page (30 Nov 2026)

Changing what airs is routine ad-ops work (festive refreshes, a new cut), so it happens on the campaign
page, in place — no editor. The page is the head (Edit · Pause/Resume · Activate for a draft · **⋯** holding
Duplicate and End campaign — or Remove campaign, for one that never delivered — never one slip from
Pause), then two columns. The left column is **one card, read in the order the viewer meets it** (9 Dec
2026, user call: the run was two cards with the player between them — "disjointed, too difficult to see
the flow and the connection"): a step's name on the left, its controls on the right, a hairline between
steps — Creatives → Rotation → Schedule (Breaks for a spot) → In the player. An ended or cancelled
campaign keeps only ⋯ (8 Dec 2026):

- **Creatives** — the first step: every creative listed, even one: name, its state when it is not simply ready, the
  facts that bound it (share, only-properties/screens/dates, a version waiting, the offer's last day —
  in the warning colour when it ends before the flight). Each row has **Open** (the creative's sheet:
  versions, Replace file, details) · **Limits** (only some properties, screens, days of the flight — on
  every row in every rotation; it used to open only from a weight; the screens offered are the ones the
  campaign is placed on, named as **Placed on** names them — never Connected TV, which no overlay is
  drawn on and the server refuses; 9 Dec 2026) · **Swap** (another takes its place; share, properties, screens and
  dates belong to the place, so they stay) · **Remove** (asks first only when it was the last ready
  creative on a booked campaign — the one removal that takes it off air). **Add creative** opens the
  library sheet, which also offers **Upload new**. The **rotation** is the card's second step, a segmented
  control — Even · Weighted · Sequential · Carousel (Carousel for overlays only) — always there, greyed with
  `Add a second creative to rotate` said beside it until there are two (and `No carousel — on screen 10 s
  is too short for two turns` when that is why). Its controls sit on the rows it orders
  (8 Dec 2026, user call): a letter each (A, B, C — the timeline names them), the **weight** that is
  the button which edits it — **the weight you type wins** and the others share the rest in the
  proportions they had, always coming to 100 (walkthrough, 8 Dec 2026: raising one used to be refused
  until another was lowered); a creative added to set weights takes an even share, a removal scales the
  rest back to 100, and a lone creative has no weight — ↑↓ to reorder a sequence or a carousel, and for
  a carousel **Each for** beside the rotation. The card's last step, **In the player**, is where it lands:
  the player drawing the chosen one at half the card (8 Dec 2026, UAT polish), beside it **Position** (the
  player's layout, a fact) and `Preview · B · name` once there are two — the highlighted row is the one
  previewed, not the one running.
- **Schedule** — the card's third step (overlays; 8 Dec 2026, user call: the run settings edited in
  place; the card was "On screen" until the second walkthrough — a card called On screen held a control
  called On screen; **9 Dec 2026, user call: one card, one flow** — the run was two cards with the
  player between them, "disjointed, too difficult to see the flow and the connection"; now the card reads
  Creatives → Rotation → Schedule → In the player, a step's name on the left and its controls on the
  right, `run.js runFlowHtml`, the editor's Creatives & schedule section the same) — **First at · On
  screen · Repeats every** (pickers in the controls' units — `30 s`, `5 min` — with Custom; a Custom hold typed under a carousel's two turns is kept at the two turns and the receipt says why — `Saved — On screen 15 s → 10 s · Each for 5 s needs 10 s or more` — 9 Dec 2026, O7), **Motion** and **Direction**
  for a ticker (`Right to left │ Left to right`; Direction greys on Flip — `Only a crawl has a direction` — 9 Dec 2026, O6), **On cue** (`Timed only │ Also on cue`), each saved as it is picked. Right under the dials
  that draw it, a **30-minute view** drawn from those numbers: each showing at its second, carrying the
  creatives the rotation puts there (`A`, `B` in turn; `A/B` for a weighted or even draw; a carousel's
  turns), and a foot that says it (`4 showings in a 30-minute view · 3 turns of 10 s in each`, `· A 70% ·
  B 30%`, `· 50% each`). Arithmetic from the settings, never a count. On a live overlay **Show now** rides
  the On cue control it depends on — greyed with the reason under it while it would be refused: `Needs
  Also on cue` while it is timed only, `Starts 11 Dec` before the flight, `Not on Sundays`, `Evening only
  (6pm – 11pm)` outside its daypart (9 Dec 2026 UAT; the inventory's dayparts carry their hours) — and,
  while a cue is on air, `On air · Cricbuzz until 14:32:10` sits under the same control (`on_air` on
  the campaign; see *Running an overlay on live*). A spot's third step is **Breaks** (no clock).
- **Terms** — Deal (a link), Goal, Frequency (spots only — an overlay's schedule and position are steps of
  its one run card), Streams, Properties, Placed on (`2 properties · Desktop, Mobile web, AMP, Android app,
  iOS app` — the inventory's names, the ones the Limits sheet uses), Geo, Daypart. Seconds read `20 s`
  everywhere, the deal page's schedule line and the Creatives room's lengths included (9 Dec 2026).
- **Delivery** — lakh with the exact figure on hover, the Campaigns room's bar with its due-by-today
  mark, the daily trend, **New report** (the room's own act — the deal page says the same, 8 Dec 2026,
  UAT polish: one room, one name). Under the bar, each with its micro-label and only where it
  says something (8 Dec 2026, UAT S1/S3/S4): when **Behind**, **Needs a day** (what is left over the
  days left) next to **Averaging** (over the whole days counted — arithmetic, never a forecast); for a
  spot, **Watched to the end** and its rate; where a creative opens a website, **Taps** and CTR. The
  trend's foot says when the counts were read; today's bar is marked so far.
- **History** — the rail's last card, under Terms (9 Dec 2026), initials in a circle beside each name:
  names what moved — `Creative A → B`, `Creative added: X`, `Creative removed: X`, `Rotation Even →
  Weighted`, `Weight X 50% → 70%` (the weight as its row showed it, an even one included; only beside
  another creative, before and after), `Limits X none → Only Times of India`, `On screen 10 s → 30 s`,
  `Rotation Weighted → Carousel, each for 5 s` (the turn rides on the rotation's line), `Each for 10 s →
  15 s` (only between two carousels — 9 Dec 2026: switching to Carousel said `Each for 10 s → 5 s`, a
  10 s nobody had seen), `On cue Timed only → Also on cue` (the
  controls' own labels and units), `Goal 15L → 20L`, `Properties + Economic Times`, `Days Every day →
  Weekends`, `Shown on cue — Cricbuzz · Special Live`, flights as days.

Every change saves at once through `PATCH /v2/campaigns/:id` and ends on one quiet receipt — the first
thing that moved, in the history's words, and how many more (`Saved — On screen 20 s → 30 s`,
`Saved — Weight A 50% → 70% +1`, `Saved — Rotation Weighted → Carousel, each for 5 s`; walkthrough, 8 Dec 2026: on a live
campaign a change is on air at once, and the history that records it sits below the fold) — the editor's own rules (this ad type, this
advertiser, something that can still air; status re-derived). The library sheet and the upload sheet are
one component shared with the editor's Creatives section (`pickCreatives`, `uploadCreatives`).

## Rules the code keeps

- A refusal names the number we found next to the number we needed.
- **Too long is refused, never cut** (8 Dec 2026, UAT S15): a campaign's name holds 80 characters, a
  creative's 60, a deal's 120 (its PO and agency 80, its contact 80, the email 120), an advertiser's 80,
  a report's 120 (`LIMITS` in `api/validate.js`); one over is `TEXT_TOO_LONG` with the field, the length
  found and the most allowed. The console's fields carry the same limits and count down to them once
  near ("72/80"); a name cut short by its column shows whole on hover.
- **Pause and resume refuse moves that change nothing** (UAT S10): `ALREADY_PAUSED`, `NOT_PAUSED`, and on
  a campaign that has run its course `FLIGHT_OVER` or `GOAL_REACHED` — so the history only says what
  happened, and an ended campaign stays in Ended.
- **One clock: Indian time** (8 Dec 2026, UAT P2). The server's `today()`, every screen's and serving's
  are the date in India — flights, offers and dayparts turn over at midnight IST, never at UTC's or at
  whatever zone a browser sits in.
- **The edge checks everything a write stores** (`api/validate.js`, UAT P6): dates are `YYYY-MM-DD`
  and real (`DATE_INVALID`); a goal is a whole number of impressions under 100 crore (`GOAL_INVALID`,
  `GOAL_TOO_LARGE`); targeting takes only what we sell (`STREAM_REQUIRED` for no streams,
  `STREAM_UNKNOWN` for on-demand, `PROPERTY_UNKNOWN`, `COUNTRY_UNKNOWN`, `DAY_UNKNOWN`,
  `DAYPART_UNKNOWN`) and never a daypart on Special Live (`DAYPART_NOT_ON_SPECIAL`); an offer date in
  the wrong shape is refused, never cleared; a deal's value is rupees, 0 or more; Slike's copies are
  `https:` or our own path. A body that isn't JSON, a wrong-typed field, a route that doesn't exist —
  each answers `{ error, hint }` in JSON, never an HTML stack trace.
- **An edit can't quietly break a campaign** (UAT P5): an exclusive takes no goal
  (`GOAL_NOT_FOR_EXCLUSIVE`); a flight can't move off a day with counted delivery
  (`FLIGHT_CUTS_DELIVERY`, naming the first or last counted day); a creative's own restrictions must
  be ones that can match — known platforms and properties, inside the campaign's properties, a window
  that runs forwards and meets the flight (`ATTACHMENT_INVALID`); a flight that has already ended can't
  be booked or activated (`FLIGHT_OVER`). Only a creative an edit *adds* must be bookable — one already
  on the campaign whose offer has since ended stays as history and never blocks the edit that adds its
  replacement (UAT P1).
- Nothing airs until it has passed. A campaign with an uncleared creative waits.
- The format decides what is possible. Impossible combinations are refused, never silently dropped.
- Reported numbers are measured. The availability figure is a forecast and says so.
- Free space is the zone's counted viewing — the turns its viewing offered in that seat, in the asked
  hours, days and countries, over the last 14 complete days — minus what other campaigns are still
  owed. Never what the zone already delivered: a zone's delivery only measures what was sold into it,
  so a busy zone read "nothing fits" whatever its real room (UAT blocker B1, 8 Dec 2026). No counts,
  no card number: "No counted viewing here yet — no forecast." The mock writes the counts from the
  same per-feed seats delivery draws on, and a campaign's seeded delivery takes only its own share of a
  feed's day — its daypart's and its countries' — so nothing is counted delivering more than its zone
  offered it (8 Dec 2026); production reads Slike's (docs/ASK-SLIKE-ANALYTICS.md).
- Anything that has delivered stays on record: a campaign is ended, never removed; a creative is
  archived, never deleted or moved to another advertiser; a deal is closed or cancelled, never reopened.
- Empty list means "all of it", on every targeting dimension.
- A player is never answered with something it cannot show: no wired surface, an ad already on
  screen, on-demand viewing, a fact missing from the request — each is a named "none", never a guess.
- Nothing is bought by name. Live is bought by property and kind of viewing (FAST · Special Live ·
  loop lives): events enter the Slike catalogue minutes before they air, so a request naming a channel,
  an event or a loop is refused `NAMED_FEEDS_NOT_YET`, never trimmed to the property — and no screen
  counts future events it cannot know.
- Where an overlay sits is the player's layout, one per format, shown as a fact with a preview. No
  campaign carries geometry and no zone "settles" one.

## The serving seam (1 Nov 2026)

The Special line on a live surface's **out-stream** slot in the Player Console points at this console
(user call, 1 Nov 2026: out-stream, not a fifth slot; the console answers, not GAM). When a live stream
starts, the player asks `POST /v2/serve` with the six facts it holds about a viewer — session id,
property, platform, country, content type, whether an ad is playing (optionally the content id, or
`live_kind`: live is bought by property and kind, so a campaign bought on fewer than all three kinds is
skipped `NEEDS_LIVE_KIND` when the request cannot say which kind this is, never guessed) — and
gets **one overlay or none**: the live campaign whose zone holds this moment, the contested turn settled
by exclusivity first, then **shared** — each campaign's part of the turns in proportion to what it is
still owed per day it has left, drawn per session from a stable hash so the split holds steady between
count refreshes (8 Dec 2026, UAT P4: the furthest-behind campaign used to take every turn until the
counts moved — 200 sessions to none), one creative
chosen stably per session, the schedule (`first_at_s` · `hold_s` · `gap_s`), the player's `layout`, and
`exclusive_session` when the campaign was sold exclusive — the player then runs no other ad in that
session. The answer carries `answered_in_ms`; the player's own setup says how long it waits. Nothing is
counted here: **showings are counted by Slike analytics** when the player reports them (user call), and
the console reads those counts — the seeded facts stand in for that feed in the mock world. They are
seeded once, when the world is built, and only for days something could air: an attached creative that
reached `ready`, inside its offer and its window, from the day after the campaign was booked. Booking or
editing never rewrites a counted day, so a campaign booked in the console reads nothing delivered — the
truth, in a world whose clock never reaches tomorrow (2 Dec 2026).

Exposure gained its anchor the same day: `first_at_s` ("First at", default 30 s, a dial ad-ops
sets) leads the schedule, and the gap counts from it. The ticker takes **strips only** — a typed line is
refused by name (`TYPED_TEXT_NOT_YET`) — the player draws no type on any surface. Since 9 Dec 2026 (user
call: the console draws the strip) ad-ops may **type the line** in Upload › Type a ticker: the console
draws it into the band's 120-px strip in the house font (the system's Devanagari and Tamil faces
included), repeated to fill one frame so the loop never shows a gap, and that PNG goes through the strip
checks, the save and the record like any strip an agency drew — the line rides the record as `file.text`
beside it. Surfaces are
web, mobile web, AMP, Android and iOS; connected TV is measured, never a surface.

## The pre-roll seam (30 Nov 2026)

The pre-roll break of a live surface carries its own Special line, pointing at
`GET /v2/serve/preroll` with the same facts as the overlay request (no `ad_playing` — nothing is on
screen yet). The answer is VAST 4.2: one inline linear ad with every copy Slike made, the website as
the click-through, the agency's pixels on their events, and the campaign and creative ids that Slike's
counting attributes starts and completes to. Every answer carries its own `<AdServingId>` and our own
`<Impression>` first (`GET /v2/serve/seen`, which answers 204 and counts nothing — Slike counts), so a
strict player SDK never refuses it for want of one (UAT P10, 8 Dec 2026) — or an empty VAST, so the player falls through to the
next line of its setup. The reason for a "none" rides a header, never the body. The asks are in
`docs/ASK-PLAYER-TEAM.md` (wire the line) and `docs/ASK-SLIKE-ANALYTICS.md` (encode on hand-off; count
by ad id).

## Not built yet

A live inventory adapter (properties and platforms from the panel's integrations, events and loops from
the Slike catalogue), the Player Console side of the seam and the Slike side of counting — both written
up as asks in `docs/ASK-PLAYER-TEAM.md` and `docs/ASK-SLIKE-ANALYTICS.md` — and the four scopes opened on
1 Nov: on-demand viewing (bought per property, like live), more than one layout per platform, the AMP
renderer, and selling one named stream (events enter the Slike catalogue only minutes before they air, so
phase 1 buys per property and viewing kind and needs no content id on the request). The gap analysis and the rescope are in `docs/LIVE-GAP-ANALYSIS.md`; the overlay-first re-cut
with the 1 Nov decisions is `docs/OVERLAYS-ON-LIVE-GAP-ANALYSIS.md`; the design-system conformance audit
against the Player Console is `docs/DESIGN-SYSTEM-AUDIT.md` (applied 31 Oct).

## Design

Since 28 Sep 2026 the console wears the Player Console's design system (the "Player Console" system in
Claude Design): one dark band carrying the rooms (Campaigns · Deals · Creatives · Reports since 30 Nov 2026 — Campaigns first, and the room the console opens on) and who is signed in, page heads that own the
room's primary act, a sticky editor header on detail pages, three inks on white, one accent for every act
and selection, state as a dot and a word, the search and the filter bar above the table card, and a
three-frame dialog ladder (440 confirm · 620 sheet · 860 wide) — and, since 2 Dec 2026, **one side
sheet** (560, full height, in from the right over a light scrim): looking something up without leaving
where you are — a creative's record, a deal glanced at from elsewhere, the library when choosing
creatives for a campaign. A question or a short task with its own ending stays a centred dialog; a
thing's home (a campaign, a deal) stays a page. The row the side sheet is about stays marked in the list
beneath; a click beside it or Escape puts it away. The stylesheet is split the way the
panel's is — `web/css/01-base.css` is the house, `02-screens.css` the screens; later rules win, so keep
the order. The control layer was brought to the panel's on 31 Oct 2026 (`docs/DESIGN-SYSTEM-AUDIT.md` §4): the
same select (no boxes outside a checklist, ring while open, menu at least the trigger's width), one segmented
control, tracked uppercase table heads, 36 px fields, `.btn` = the accent act and `.btn.ghost` the outline,
the pager past ten rows, settings as label-and-control rows — and a campaign is a page under its deal,
not a drawer.

**Every menu is as wide as what it holds (9 Dec 2026).** A menu is at least its button's width (320
with a search) and grows to its longest line and its footer, never past the screen, and never narrows
while open (`positionPicker` measures it). A width set on a menu in the stylesheet is a floor
(`min-width`), never a width: fixed widths cut the schedule dials' Custom … Set in half and a select's
notes into ellipses ("pay 30 days after…").

**Filters are Looker's (9 Dec 2026, user call)** — one control for every filter in the console: Deals,
Creatives, a deal's campaigns, the Campaigns room (Advertiser · Deal · Ad type, on a bar under the
tabs) and the report builder. The field's name, small, sits over a box that says what it holds — *Any
value*, *Live, Paused*, *Live, Paused +1*, *is not Ended*; a set box is accented and carries its ✕. The
box opens a menu: **is │ is not** across the top, a search past seven values, *Any value*, then a tick
per value with how many rows have it — counted on what the other filters leave, the way a faceted list
counts — and **Only** on the row under the pointer. A change shows at once; there is no Apply. A
field may keep rows out until asked for by name (the library's archived creatives, until Status is
Archived). Dates are the same box (*Flight* on deals and campaigns, *Added* on creatives, *Date range*
on a report) opening Looker's date menu: the named periods down the left (Any time · Running now ·
Upcoming · Ended, or Last 7/30/90 days) and the one calendar beside them, marking nothing until a range
is picked — *Added* stops at today, a flight runs on. A box is named for a screen reader by its field and
what it holds (*Status: is not Ready*), since the name over it is only seen; the count and its pager are
one group at the bar's right, so a full bar wraps them together. `filterHtml` (`web/js/controls.js`) is
the control; a listing registers its fields with `toolbarHtml` and filters through `filterRows`.

**A listing's filters ride in its address (9 Dec 2026, UAT O9)**, as Looker's do: after the screen, each
set filter by its field, `!=` for *is not*, values joined by commas, the date as its period or a range —
`#creatives?q=arena&status=needs+fix&format!=lband&added=d30`, `#deals?status!=cancelled&flight=now`,
`#deal/ag_1006?flight=2026-12-01..2026-12-31`. A reload, Back, or a link pasted into a ticket opens the
list as it was seen. Changing a filter rewrites the address in place — only a new screen is a step for
Back — and the address is the whole filter: what it does not name is *Any value*, and a field the list
does not have is dropped. The Campaigns room's tab is part of the screen (`#campaigns/live?adv=…`; the
first tab is plain `#campaigns`). **Each deal's campaign list starts unfiltered (UAT O10)**: one deal's
*Live* no longer follows you onto the next; the same deal opened again, or reached by Back, keeps what
it was left with. `filterQuery` / `filtersFromQuery` (`controls.js`) are the grammar.

Since 8 Dec 2026 (UAT S9, S13, S14): **every** state is a dot and a word — Paused, Not placed and No
creative were filled badges, in tables and page heads alike; the colour says which way it leans (green
airs, red can't, amber wants a look, blue is with Slike). The console fits **1024 px and 200% zoom**:
a name column gives way first (ellipsis, the whole name on hover), the editor keeps its rail beside the
form down to 900 px, below 900 the band drops its wordmark and icons so the profile menu stays on screen,
and a table that still cannot fit scrolls inside its own card, never the page. A field reached with the
keyboard is never left under the sticky heads (`scroll-padding-top`).

## Status — what each value means

Three objects carry a status. They are **not** the same vocabulary, and nothing infers one from
another: a deal can be live while every campaign under it is still a draft.

### Campaign status
Set by the platform, never typed by hand. `paused` and `ended` are the ones a person sets directly;
`cancelled` follows the deal.

| Value | Means | Set when | Delivers? |
|---|---|---|---|
| `draft` | Saved, holds **no inventory**. Someone else can still take the zone. | Save as draft in the builder | No |
| `live` | Booked and delivering. | Booked, or a draft is activated | Yes |
| `creative processing` | Booked and holding its zone; every creative it holds is a spot Slike is still encoding. Airs the moment Slike answers. | Booked with a spot still with Slike | No — not yet |
| `no creative` | Booked and holding its zone, but nothing attached can play — none attached, or every one needs a fix, is past its offer date or archived. | Last creative removed, or the last playable one stops being playable | No — the seat goes unfilled |
| `not placed` | Booked and holding its zone, but no live player under its targeting carries the Campaign Console line, so nothing can ask for it. | Booked or edited onto properties whose live players are not wired (`surfaces.on` empty) | No — nothing asks |
| `paused` | Deliberately stopped; keeps its zone and its counts. Still owing impressions, it stays in Needs attention. Once its flight is over it reads as ended. | `POST /v2/campaigns/:id/pause` | No |
| `complete` | Reached the impressions it was sold. | `delivered >= goal` on an impressions campaign | No |
| `ended` | Ended early by ad-ops: its flight was cut to the day, it frees its zone. Final. | `POST /v2/campaigns/:id/end` | No |
| `cancelled` | Its deal was cancelled: a started flight cut to that day, its zone freed. Final. | `POST /v2/agreements/:id/cancel` | No |

Notes for engineering:
- A draft reserves nothing. Availability deliberately ignores drafts, so **activation re-runs the
  clash check** (`POST /v2/campaigns/:id/activate` can 409 with `ZONE_ALREADY_PROMISED`).
- `complete` is recomputed from counted delivery, not stored as a decision.
- An exclusivity campaign has no goal, so it never becomes `complete`; it simply ends with its flight.
  A goal sent for one is refused (`GOAL_NOT_FOR_EXCLUSIVE`, 8 Dec 2026) — it once marked an exclusive
  complete while it still held the zone.
- **Booked, not started (8 Dec 2026, UAT P8).** A `live` campaign whose first day is still to come
  reads **Booked · starts 10 Dec** on screen, never Live; so does a `live` deal whose booked campaigns
  have all yet to start (`first_starts`). Display only — the status on the wire stays `live`, and the
  Campaigns room files it under Upcoming.
- **A deal's totals compare like with like (UAT P7).** Its `goal` is the sum of its *booked*
  impressions campaigns' goals (a draft has promised nothing) and `delivered` is what those delivered;
  an exclusive's delivery is `exclusive_delivered`, shown on its own, never blended in.
- **Ended, never removed (8 Dec 2026).** A campaign with counted delivery cannot be deleted
  (`CAMPAIGN_HAS_DELIVERY`): its delivery, its deal's total and its history point at it. It is ended
  instead. Remove is for what never delivered — a draft, a booking made in error. `ended` and
  `cancelled` are final: no edit, no resume, no activation (`CAMPAIGN_STOPPED`); neither holds a zone,
  neither is served; the Campaigns room reads them as `ended` with no attention flag.
- `not placed` is derived from the Player Console's wiring (`surfacesOf` in `store.js`: property ×
  platform surfaces whose live ad setup carries the console's line — seeded in `mock/fixtures.js`
  today, read from the panel's publish plane later). It delivers nothing and is skipped by the seed.
- Editing a live campaign re-derives the status (`creative processing` ↔ `no creative` ↔ `not placed` ↔ `live` ↔ `complete`); `paused` and
  `draft` are left alone so an edit never silently restarts something. Since 30 Nov 2026 the derived
  statuses are re-derived before every request (`rederive` in `store.js`), so Slike answering or an offer
  date passing moves a campaign without anyone editing it. `not placed` reads the wiring of the
  campaign's own slot — a spot needs the pre-roll line, an overlay the out-stream line.

### Creative status
Derived from its checks, then Slike's encoding (a spot), then the calendar — never set by hand
(`creativeStatus` in `store.js`). Since 1 Dec 2026 saving is the approval, so there is no review state.
It describes the version **on air**; a spot's new file waiting beside it carries its own status in
`pending` (`processing`, or `needs fix` when Slike could not encode it).

| Value | Means | Airs? |
|---|---|---|
| `processing` | A video spot whose master Slike is still encoding. May be attached — the campaign reads `creative processing`. | No |
| `ready` | The only state that airs. | Yes |
| `needs fix` | It no longer passes a check, or Slike could not encode it (Slike's reason is kept). A new file is the way back. | No |
| `ended` | The offer's last day (`ends_on`) has passed. Move the date to bring it back. | No |
| `archived` | Put away: out of every list and picker, history kept. | No |

Notes for engineering:
- Intake refuses on create (`422 CREATIVE_NOT_ACCEPTABLE` with the full `checks` array), so a
  `needs fix` record appears only when **Slike fails** or the **spec changes under an existing file**
  (the seeded typed ticker).
- Booking re-checks: `ready` and `processing` may be attached; anything else fails
  `CREATIVE_NOT_CLEARED` naming why, and a creative of another format `CREATIVE_WRONG_FORMAT`.
  Booking **and every edit** refuse another advertiser's creative, `CREATIVE_WRONG_ADVERTISER`
  naming both (8 Dec 2026).
- Serving re-checks: only a `ready` creative of the campaign's own advertiser is ever answered.
- A creative that has aired (it carries counted delivery — the facts name the creative) is archived,
  never deleted (`CREATIVE_HAS_DELIVERY`) and never moved to another advertiser. A creative uploaded
  under the wrong advertiser is moved from its own sheet, behind a confirm naming both — never from
  the campaign's library picker, which shows only the campaign's advertiser's creatives and counts
  the rest in one line.
- Status is per creative, not per campaign — the same file may pass for a Banner and fail for an
  L-band, because the checks are format-specific (which is exactly how the ad type is detected).

### Deal (agreement) status

| Value | Means |
|---|---|
| `draft` | Created, nothing booked under it yet. |
| `live` | At least one campaign has been booked (set automatically on the first booking). |
| `complete` | Closed by ad-ops (Close deal) once nothing on it can still run. Takes no more bookings. |
| `cancelled` | Called off (Cancel deal). Everything on it that could still run becomes `cancelled` the same day — stops serving, frees its zone; delivery stays counted. Takes no more bookings. |

Notes for engineering (8 Dec 2026):
- A deal only moves forward — `draft → live → complete`, or `→ cancelled` from either. Close and
  Cancel are their own routes; `PATCH` never sets a status (`STATUS_NOT_EDITABLE`). Close is refused
  `DEAL_STILL_RUNNING`, naming what is in the way; the deal page greys it out with the count.
- Edit deal is the New deal sheet with the deal in it. The advertiser never changes; a closed or
  cancelled deal keeps its dates but still takes paperwork (a late PO). Every change lands in the
  deal's `history`, shown under its campaigns.

## Code layout (web/)

No build step — plain scripts, loaded in dependency order by `index.html`. Each file is one concern;
everything is global by design (inline `onclick` handlers), so load order only matters for the
handful of consts read at load time.

| File | Owns |
|---|---|
| `js/util.js` | Shared state `S`, dom/format helpers, numbers-in-words, the `api` transport, `toast`, naming lookups |
| `js/api.js` | **The whole backend, named** — every endpoint as an operation (`API.deals.get`), one swappable transport. No screen writes a URL |
| `js/sheet.js` | The side sheet (`openSide`) and the centred modal sheet — one `closeSheet` for both — plus our own `ask`/`askName` dialogs (no native dialogs anywhere) |
| `js/controls.js` | Pickers, selects, number+unit fields, **the one range calendar** (`RANGE_CTX`), the filter bar and **the one filter** (`filterHtml`, Looker's — listings and reports) |
| `js/stage.js` | The player preview (`renderStage`) for every format × media kind |
| `js/run.js` | **How a campaign runs, drawn once** for the campaign page and the editor (8 Dec 2026; one flow, `runFlowHtml`, 9 Dec 2026 — Creatives → Rotation → Schedule/Breaks → In the player): the rotation and a carousel's Each for, a row per creative (letter, facts, weight, ↑↓, acts), the Schedule controls, the 30-minute view, the preview caption, a typed weight and the rest shared (`reweigh`, `fitShares`), the Limits sheet, and the words a change is said in (the editor's list; the server's history says the same). Each place passes the names of its own acts |
| `js/probe.js` | What a file really is, read from its own bytes: dimensions, length, MP4/MOV boxes (codec, frame rate, sound track), loudness to BS.1770, poster frame, SHA-256 |
| `js/uploader.js` | The uploader itself — reading, checking and saving files (Save approves), the campaign step after saving; laid out as the inline sheet (builder, campaign page: column heads for all, the player beside) and as Replace in a creative's sheet |
| `js/uploader-page.js` | **Creatives › Upload as a grid** (8 Dec 2026): Advertiser + Add to campaign fields, the per-type specs when empty, the bar (counts, or fill-all for the ticked rows), one row per file, a row's side sheet, and the hand-off to the campaign's Creatives & rotation card |
| `js/dealform.js` | The deal sheet (insertion-order fields): New deal, and Edit deal with the deal in it (8 Dec 2026) |
| `js/builder.js` | The campaign editor's core: state `B`, the ways in (new · edit · duplicate · from a creative), the head and its gate, the rail (changes with Undo changes, availability + fit card, player), book/save |
| `js/builder-where.js` | The Campaign section (ad type, name, sold as, goal, flight, days) and Targeting (properties, viewing, option gating) |
| `js/builder-creative.js` | The editor's Creatives & schedule section — one flow, `paintRunSec` (rows: Open · Limits · Swap · Remove) (`run.js`'s pieces with the editor's acts, kept until Save), the problems line, the zone's sharing; the library and upload sheets the campaign page shares |
| `js/views-campaigns.js` | **The Campaigns room** — the book across every deal, four tabs, attention, New campaign (30 Nov 2026) |
| `js/views-deals.js` | Deals listing, deal page (⋯ Edit deal · Close deal · Cancel deal, and its history — 8 Dec 2026), deal peek (a sheet) |
| `js/views-campaign.js` | **The campaign page** (`go('campaign')`): one run card (`runCardHtml`, 9 Dec 2026) — Creatives managed in place (Add · Open · Limits · Swap · Remove, via `run.js`), Rotation, Schedule (edited in place, the 30-minute view under its dials, Show now on the On cue control, what is on air), In the player — a receipt for every in-place save, terms, delivery, history last; back returns where it was opened from; End campaign (or Remove, for one that never delivered) behind ⋯ (30 Nov / 8 Dec 2026) |
| `js/views-creatives.js` | Creatives listing + the creative sheet (versions, details, Replace, archive) |
| `js/reports.js` | Report builder, run, result table, save/export |
| `js/main.js` | Router (`go`) and **addresses** — every screen has one (`#campaign/cmp_1007`, `#deal/ag_1006`, `#report/rep_1001`, `#edit/…`, `#build/…`, `#campaigns/live`), written after each paint and followed on boot, Back and a pasted link (UAT P3), with a listing's filters after it (`?status=live`, UAT O9 — a filter change replaces the address, a new screen pushes); the leave guard and `beforeunload`; `refresh`, `render`, `boot` |
| `js/a11y.js` | Kept true after every paint: labels tied to their fields, pressed states on toggles, focus put back when a repaint throws the focused control away (UAT P15) |

Server side, one concern per file too: `server.js` (routes), `store.js` (shape + normalising),
`inventory.js` / `formats.js` (what we sell), `availability.js` (the selling brain),
`reporting.js` (facts + the report engine), `validate.js` (what a write may store, checked once at
the edge), `book.js` (the Campaigns room's phase and attention), `describe.js` (records into sentences), `serve.js` (the
overlay answer and the pre-roll VAST), `encode.js` (the hand-off to Slike and its callback) — and
`mock/` holding every invented record, which is what gets deleted when a real backend arrives.
`test/` is the suite; `TEST-CASES.md` is generated from it.

The calendar rule: **every date range in the product goes through `rangeCalHtml(ctx)`** — booking
flights, deal terms, per-creative windows, listing filters, report ranges. A context supplies where
its range lives and its bounds (`min`/`max`/`past`); nothing draws its own grid.
