# Campaign Console × Player Console — L-bands and tickers on live streams: gap analysis

**Date** 27 Oct 2026 · **For** product, ad ops and the player team · **Status** decided 1 Nov 2026 — see §9 for the calls and §10 for what they opened
**Written against** Campaign Console (this repo, 62 cases) · Player Console (`panel/`, branch
`Ui/UX_Changes`, 17 Sep) · Slike analytics (Pulse, 27 Sep – 26 Oct 2026).
**Supersedes** the phase order in `LIVE-GAP-ANALYSIS.md` (28 Sep). Its reading of the two consoles, its
conflicts C1–C11 and its rules still stand; what changes is which format goes first.

**What changed on 27 Oct (user call).** Two things are now settled that the 28 Sep document had open:

1. **The initial use case is L-bands and tickers in our live streams.** Overlays were phase 2 on 28 Sep
   (behind video pre-roll, because the player had no renderer for them). They are phase 1 now.
2. **The seam has a name.** The **Special slot** in a Player Console ad setup — the one deal a break tries
   first, drawn per placement under every break — *is* what a direct campaign made in this console
   becomes. The Campaign Console is where the campaign is configured; the Special slot is where it lands.

Every number below is counted. Where a number is a first read of an analytics feed, it says so.

---

## 1. The Special slot, as it is today

Read from `panel/api/store/ladders.js`, `state.js`, `views-setups-editor.js` and the setup editor on screen
(TOI VideoShow demand · Default placement · Pre-roll open):

| Fact | Today |
|---|---|
| Where it exists | On every **break** — pre-roll, mid-roll (per pod), post-roll. **Not on the out-stream rotation** (`SLOT_KIND rotation → no direct tier`) |
| Shape on the wire | `slot.direct = { rungs: [ ONE ] }` — the tier *is* the deal: one rung, no add link once filled, uncapped |
| What the rung holds | An **ad tag**: IMA or GPT = a GAM ad unit from the synced directory; CAN = a pasted URL. The demo's one sold deal is `TOI Sponsor Takeover`, a hand-typed unit (wears `not in GAM`) |
| When it is asked | First, every time the break fires, before the primary and the waterfall. Nothing decides *whether* — the player asks it and GAM (or the URL) answers or does not |
| Who places it | Ad ops, by hand: `+ Add the special deal`, then the same tag search every rung uses |
| What it knows about the deal | Nothing. No deal name, no flight, no `Sold ·` label; it can be reordered, switched off or deleted like any rung. The "small build" agreed in August (Q7: a sold line that refuses delete by name) is still unbuilt |
| Its facts | The unit's own: ad provider, request delay, template, header bidding, content pause (Yes / No / Auto), and for a display unit **Ad placement** = `Player bottom` · `Player top` · **`L-band 50`**, mute, close button |
| Where it is counted | Nowhere on its own: the ad funnel counts the break |

Two of those rows matter more than the rest for an overlay:

- **`L-band 50` already exists** as an ad placement for a *display* unit. The player's contract names an
  L layout — the picture squeezes, the banner fills the L — at one fixed geometry, for a banner that
  arrives through a break with `Content pause: No`. So the player can draw *an* L-band today, from GAM,
  at a break. (Confirm with the player team what each of the four platforms renders for `l_50`.)
- **The Special slot is per break, and an overlay is not a break.** A live stream has one break the
  player can fire on its own — the pre-roll at session start. The slot that used to run a banner over
  the playing picture on a schedule (the squeeze-back, once literally `lband`) was **removed on 31 Aug**
  on a VOD argument: *"a banner over playing content is a break's display fallback; the idle player's
  rotation is out-stream."* That argument does not hold for a two-hour match with no breaks in it.

## 2. Live, counted (27 Sep – 26 Oct 2026)

`video_play_sessions`, filter `ctype = live` (a first read — the 28 Sep document used the same filter;
confirm it with the Slike data team before quoting outside).

**Sessions and the pre-roll funnel, by platform**

| Platform | Plays | Sessions | Pre-roll opportunities | Ad starts | Completes | Unfilled | Unfilled share | Mid-roll requests |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Web | 22,14,907 | 29,20,120 | 14,15,927 | 5,33,752 | 2,41,261 | 3,25,575 | 23% | 3,48,190 |
| Mobile web | 22,40,500 | 35,25,706 | 8,05,826 | 2,80,865 | 92,659 | 3,29,267 | 41% | 78,251 |
| Android app | 12,89,463 | 22,64,596 | 21,64,471 | 4,51,408 | 2,14,530 | 17,00,248 | 79% | 11,96,488 |
| iOS app | 3,88,169 | 9,24,267 | 8,21,142 | 3,09,410 | 1,24,527 | 4,60,896 | 56% | 23,052 |
| Google AMP | 1,38,441 | 1,63,175 | 4,256 | 1,778 | 860 | 858 | 20% | 79 |
| Connected TV | 0 | 2,247 | 0 | 0 | 0 | 0 | — | 0 |
| **All** | **62,71,480** | **98,00,111** | **52,11,622** | **15,77,213** | **6,73,837** | **28,16,844** | **54%** | **16,46,060** |

Two reads against 28 Sep: live plays are flat (62.9 → 62.7 lakh a month), and **mid-roll on live is no
longer zero** — 16.5 lakh requests, 12 lakh of them on Android. Whatever fires them (a player change, or
a stream with cue points), mid-roll is still not this document's question; it moves phase 3 nearer, not
nearer than phase 1.

**How long a live view lasts** — the number an overlay schedule has to be built on

| | Views | Share of live views |
|---|---:|---:|
| All live views | 62,71,480 | 100% |
| … lasting 30 s or more | 24,33,150 | 39% |
| … 60 s or more | 15,51,751 | 25% |
| … 3 min or more | 6,34,438 | 10% |
| … 8 min or more | 3,39,866 | **5.4%** |
| … 15 min or more | 1,51,954 | 2.4% |

Average watch time on live: **2.48 min** per view (2.81 lakh hours of live watched in the month).

What this says, in seller words: **the console's own default L-band schedule would be met by one live
viewer in twenty.** The L-band ships with `Stays on screen for 15 s · Comes back every 8 min`, and the
rule *"the first showing is one gap in, not on arrival"* (api/formats.js). Eight minutes in, 94.6% of
live views are already over. Anchor the first showing at 30 s and the same campaign reaches 39% of
views; at 60 s, 25%. The dial is right; its anchor and its defaults were written for a long-form
programme, and live is not one.

## 3. What an overlay needs, and who holds which piece

| Piece | Campaign Console | Player Console | Slike player (as the panel's contract shows it) |
|---|---|---|---|
| **A trigger and a schedule** — when it first appears, how long it holds, how often it returns, a cap | `hold_s` · `gap_s` per campaign (discrete choices); one overlay on screen at a time; never over a break; **first showing one gap in** | Breaks (pre / mid / post) fire the Special slot. The **out-stream** rotation has exactly the schedule an overlay wants — `Schedule` as offsets from session start (default `30 s`), `Display duration`, `Repeats per show`, `per session` cap, `Hide during in-stream ads` — but it runs **while nothing plays** | Fires breaks; runs the out-stream while idle; renders a break's display unit over playing content when `Content pause: No` |
| **A renderer** — the L cut, the strip, the crawl | Previews only (`stage.js`): L-band with corner + 65–80% window, banner top/bottom, ticker as a crawl or a flip from typed text or a 120 px strip | Names the positions a display unit may take: `Player bottom` · `Player top` · `L-band 50` | One L geometry (`l_50`), banner positions. **No ticker** — nothing crawls text |
| **Creative transport** — how the file reaches the player | Hosts the files (`/uploads`); no endpoint any player asks | A rung is a GAM ad unit or a URL. Nothing else can sit in a slot | Fetches what GAM or the URL returns |
| **The decision** — which campaign, whose turn, inside its targeting, under its goal | At booking: clash, capacity, fit card; turn-taking **simulated** | None — the Special rung is asked first, uncapped | None |
| **Counting** | Simulated facts, deterministic | None | Beacons the break funnel to Slike analytics. **No overlay metric exists** in the feed (`mo / adplays / midadimp / padplays` are breaks) — an overlay impression is counted by nobody today |

The shape of the gap: the Player Console has the *schedule* (on the wrong slot), the player has *an*
L (at one geometry, from the wrong source), the Campaign Console has the *campaign* (with the wrong
anchor) — and nothing joins the three.

## 4. Pending scope, re-cut for overlays

Severity: ● blocks the first rupee on an L-band · ◐ blocks the promise the console already makes ·
○ later. Each row says which console (or the player) owns the build.

| # | Area | Today | What phase 1 needs | Owner | Sev. |
|---|---|---|---|---|---|
| G1 | **An overlay slot on live surfaces** | Special exists per break only; the squeeze-back slot died 31 Aug; out-stream runs while idle | A slot on a live surface that runs **over the playing picture on a schedule**, carrying ONE Special rung. Recommended: a fifth slot, `Overlay`, rotation-kind, drawn only on live surfaces, with the out-stream's schedule fields (offsets · hold · per-session cap · hide during in-stream ads) and the Special tier. The alternative — a switch that lets out-stream run over content — is smaller but makes "out-stream" mean two things | Player Console | ● |
| G2 | **Which surfaces are live** | An integration is property × platform × page; "live" exists only in a setup's name (`ET Markets Live demand`) | A live mark on the integration (or the live content type on the request), so the Overlay slot exists only where a stream does, and so coverage (G8) can be counted | Player Console | ● |
| G3 | **Serving** | No decision endpoint | `GET /v2/serve/:surface/overlay?session=…` answering **one overlay or nothing**: the campaign whose zone holds this session (property, viewing bucket, daypart, day, country), live, under goal, furthest-behind among sharers — with the creative URL and kind (still · GIF · muted clip · ticker strip or text), the geometry fact, the hold, the click-through and the console's own beacon URLs. Deadline-bound to the player's request timeout | Campaign Console | ● |
| G4 | **The Special rung can be a campaign** | A rung is a tag (GAM unit or URL) | A rung that points at the Campaign Console: lookup scope `Campaigns` listing live campaigns for this property, wearing `Sold · <deal>`, refusing reorder / switch-off / delete by name (Q7). The player's JSON carries the serve URL. On the wire it can stay a CAN rung with the console's URL — the *word* is what ops reads | Player Console | ● |
| G5 | **The renderer** | `l_50` for a GAM banner; no ticker | Render the serve answer: the L cut at the house geometry, the strip top/bottom, a **ticker crawl from a strip** (typed text waits — see C15), hold then remove, loop a clip to fill the hold, hide behind an in-stream ad, fire the beacons. The console's `stage.js` is the reference rendering — same mask, same speed | Slike player | ● |
| G6 | **Counting** | Seeded facts | A beacon endpoint writing fact rows — impression when shown, complete when the hold ends, click — with the request's property / platform / country. The simulated source stays for the mock world and is never blended | Campaign Console | ● |
| G7 | **Exposure anchored to live** | First showing one gap in; defaults 15 s / 480 s (L-band), 10 s / 300 s (banner), 60 s / 600 s (ticker) | A `first_at_s` dial (default 30 s — counted: 39% of live views reach it), gap counted from the first showing, and defaults re-cut from the session-length table above. The derived line becomes honest: *"of live views on these properties, N% see it at least once"* — counted, from the same feed | Campaign Console | ◐ |
| G8 | **Placement status** | A campaign is `live` the moment it is booked | `no placement` beside `no creative`; coverage counted — *"placed on 3 of 5 live surfaces of Times of India"* — read from the Player Console's published setups | Campaign Console | ◐ |
| G9 | **Inventory adapter** | Nine invented properties, buckets, events | Properties and platforms from the panel's integrations; live events and loops from the Slike catalogue (`cleo`); FAST channels from the schedule. Ids stable across resets | Campaign Console | ◐ |
| G10 | **Capacity** | Supply from simulated facts | Supply from counted live sessions × the schedule: opportunities = sessions that reach `first_at_s`; the free number = opportunities with no overlay promised. Labelled, as ever | Campaign Console | ◐ |
| G11 | **Geometry** | Sold per campaign: corner, 65–80% width and height | One geometry per platform, owned by the player (C12); the console shows it and greys the dial | Both | ◐ |
| G12 | **Frequency** | Not modelled | Per-session cap in G3; the session id is all the request carries | Campaign Console | ◐ |
| G13 | **Identity, persistence** | One fixed user; in memory | Shared with the Player Console; land once for both | Both | ○ |
| G14 | **Video pre-roll, mid-roll, FAST carrier share, CTV** | As on 28 Sep | Phase 2 and 3, unchanged (the 28 Sep P1–P3, P12–P14) | — | ○ |

## 5. Conflicts — new, and changed

| # | The conflict | Campaign Console says | Player Console says | Resolution |
|---|---|---|---|---|
| C4′ | **Which format first** (flips the 28 Sep C4) | Three formats built, all overlays; video film decided but never built | Video and display units only | Phase 1 is **overlays** (user call). Video film stays a decided-not-built format and greys out in the tiles with its reason until phase 2; nothing is deleted |
| C1′ | **One deal per break vs sharing** — unchanged | Non-exclusive campaigns share a zone; furthest-behind goes first | ONE Special rung, uncapped | Holds for overlays, and is easier: the Special rung points at the **console**, one per live surface, and the console's answer is already "one overlay on screen at a time" |
| C12 | **Geometry** | `content_w` / `content_h` 65–80%, corner TL / TR — a dial per campaign, defaults 75 × 75 | `L-band 50`, one placement word, no choice | The console's own LAYOUT comment already says it: *"position belongs to the platform, not to a deal."* One house geometry per platform, set with the player team, shown in the console and never sold. The dials become facts |
| C13 | **When the first showing comes** | One gap in (480 s for an L-band) | Out-stream's first show at 30 s | Counted above: live views are 2.5 min on average. The console adopts an explicit first showing (G7). Same rule for the ticker (600 s gap today) |
| C14 | **What "live" is** | A viewing bucket: Special Live events, loop lives, FAST | A surface: property × platform × page, live by name only | The surface needs a live mark (G2); the request needs the content's identity so the console can match an event. Import from `cleo` (28 Sep decision 4) stays recommended |
| C15 | **Ticker as text** | Either a typed line (we set it) or a 120 px strip (they drew it); defaults to the crawl | Nothing crawls | Phase 1 renders **strips only**: a crawl of a bitmap is one renderer on four platforms; typed text is a font project (Devanagari, Tamil, brand faces) across four platforms. The typed path stays in the uploader, greyed with its reason, until the player can draw it |
| C16 | **"Special" is a break's word** | A campaign targets a zone and a schedule | Special · Pods · Ad sources · Delivery settings — one zone rail, per break | An Overlay slot wears the same rail with no Pods and no waterfall: `Special · Delivery settings`. The word does not change; the slot it stands on is new |
| C7′ | **Language** — unchanged | line · placed · on air on N surfaces · counted | tag · rung · CAN · VAST | The one shared object is a **sold line** there and the campaign's **line** here. `Overlay` is a fine word on both sides; `squeeze-back` does not come back |

## 6. Rescope — three phases, overlays first

**Phase 1 — the first rupee on live: an L-band or a ticker, a direct deal, counted.**

| Player Console | Campaign Console | Slike player |
|---|---|---|
| G2 live mark on integrations | G3 serve endpoint (one overlay or nothing) | G5 render the serve answer: L cut, strip, crawl-from-strip, hold, hide during in-stream, beacons |
| G1 `Overlay` slot on live surfaces: the out-stream's schedule fields + ONE Special rung | G6 beacon endpoint; second fact source, never blended | One house geometry per platform (C12), agreed and published |
| G4 the Special rung as a campaign: `Campaigns` lookup scope, `Sold · <deal>`, refuse by name (Q7) | G7 `first_at_s`; defaults re-cut from counted session lengths; the derived reach line counted | Confirm what `l_50` renders on web / mweb / Android / iOS today |
| The player's JSON carries serve URL · position · schedule for the slot | G8 `no placement` + coverage · G9 inventory adapter · G10 counted capacity · G11 geometry as a fact · G12 session cap | |
| | Formats: L-band and Ticker (strip) first; Banner rides along on the same renderer; video film greys out with its reason (C4′); typed ticker greys out (C15) | |

Nothing in the console's booking, availability, clash, capacity, creative intake or reporting changes
shape. The exposure step changes its anchor and loses two dials; everything else gains a serving path
and a counting path.

**Phase 2 — video pre-roll** (the 28 Sep phase 1, unchanged: in-stream film with sound, the break's
Special rung pointing at the console, VAST, counted). **Phase 3 — mid-roll and FAST** (markers + SSAI,
the four parked decisions, per-channel carrier share). The 16.5 lakh mid-roll requests counted this month
say phase 3 is nearer than it read on 28 Sep; they do not say it comes before an L-band.

**Unchanged:** no identity or demographic targeting; screens measured, never sold; page display out;
counted or arithmetic, never invented; indirect campaigns in scope for this console but not in phase 1
(C11).

## 7. Decisions needed

1. **Phase 1 is overlays on live, direct deals only** — settled 27 Oct (user call). Recorded here so the
   28 Sep decision 1 reads as superseded.
2. **Where the overlay lives in the Player Console** (G1): a fifth `Overlay` slot on live surfaces
   (recommended — one control per concept, and the schedule fields already exist on the out-stream), or
   a switch letting the out-stream run over content.
3. **One geometry per platform, owned by the player** (C12, G11). Recommended: yes. The console's
   65–80% dials become facts the moment the player team names the number.
4. **Creative transport**: the console answers a URL the Special rung points at (recommended — it is the
   28 Sep decision 2 applied to overlays, and it keeps sharing and turn-taking in the console), or the
   console traffics creatives into GAM line items and the slot stays a GAM unit (no serve endpoint, but
   the decision moves to GAM and the console's availability becomes a promise GAM does not know about).
5. **The first showing** (G7, C13): `first_at_s` with a 30 s default. Recommended: yes — counted.
6. **Ticker in phase 1 = strips only** (C15). Recommended: yes; typed text when the player can draw it.
7. **Who owns the beacon pipeline** — the console's own endpoint, or Slike's ad-funnel collection gaining
   an overlay position. Either counts; one has to be named, and today neither counts an overlay.
8. **How a surface becomes live** (G2, C14): a mark set by ops on the integration, or the live content
   type carried on the request. Recommended: both — the mark decides whether the slot is drawn; the
   request decides whether the console answers.

## 8. Rules that do not move

Carried unchanged, read against an overlay on a live stream:

- **Counted or arithmetic, never invented.** A placed line is not delivery; a beacon is — and an overlay
  has no beacon today, so nothing about it may be reported until G6 exists.
- **Exclusivity owns the whole zone** — within what we control. "Exclusive" on an L-band means no other
  direct overlay on those surfaces for the flight; the copy says so.
- **Booking is control-plane and fails closed.** A campaign with no placement on a live surface, no
  creative, or no answer from availability does not read as live.
- **Screens are measured, never sold.** A campaign targets a property; placement means every live
  surface of it, and coverage is the console's job.
- **Seller-facing language.** *line · placed · on air on N surfaces · counted*; never tag, rung, CAN,
  VAST.
- **One control per concept.** The Player Console keeps its slots; the Campaign Console keeps its
  booking. The Overlay slot is a slot, not a second booking screen.

## 9. Decisions taken — 1 Nov 2026 (user call)

Numbered as the questions were put. Where a decision changed this document's recommendation, the row
says so; where it was built the same day, it names the test.

| # | Decision | Against §4 / §7 | Built |
|---|---|---|---|
| 1 | The overlay lives on the **out-stream** slot of a live surface, with ONE Special line pointing at this console — not a fifth `Overlay` slot | Reverses the G1 / decision 2 recommendation. The cost is the word: out-stream now means both "while nothing plays" and "over the playing picture" | Player Console (ask) |
| 2 | Geometry is the player's. Layouts are the player's display slots (`L-band 50` today for an L; `Player bottom` for a strip; `Player top` drawable, unused), **shown as a fact with a clean preview of each** and added here as the player builds more — set per surface, never sold (confirmed later the same day) | Extends C12 / G11; the corner / size dials and the per-zone geometry lock are gone | `LAYOUTS` · `layout` on formats, campaigns and the serve answer · BK-11 |
| 3 | **The console answers** (A), GAM never sees an overlay campaign | As recommended (decision 4) | `POST /v2/serve` · SV-01…08 |
| 4 | One line per live surface, wired once by ops; every later campaign flows through it | As recommended (G4). The line's words are still open | Placements model · `surfaces` · DL-10 |
| 5 | "Exclusive" on an overlay = **no other ad in that session** — the whole session (confirmed later the same day; "only while the overlay is on screen" is the player's own hiding rule, not a sale) | Widens §8's "no other direct overlay". The answer carries `exclusive_session`; the player acts on it | SV-05 |
| 6 | **On-demand too**, bought **per property** exactly as live is (confirmed later the same day) | New scope — §10 | Not built; `CONTENT_TYPE_NOT_SOLD` says so by name (SV-03) |
| 7 | All three live kinds (Special Live, loop lives, FAST) in phase 1. Events come from the Slike catalogue and are **created 5–10 minutes before they air** — the console cannot know ahead how many events a campaign will reach | **No named events at all in phase 1** (confirmed later the same day): live is bought by property × kind; a request naming a channel, event or loop is refused `NAMED_FEEDS_NOT_YET` | Viewing cards by kind only · AV-09 · BK-04 |
| 8 | Surfaces: **web, mobile web, AMP, Android, iOS** | AMP is new — §10. CTV measured, never a surface | `OVERLAY_PLATFORMS`, `amp` in the catalogue |
| 9 | The first showing is a dial, configurable per campaign | As recommended (G7). Default 30 s | `first_at_s` · BK-10 |
| 10 | Hold and gap configurable per campaign (they already were) | Defaults unchanged until the user names them — see the open list | — |
| 11 | Ticker = **strips only**; typed text refused with its reason | As recommended (C15) | `TYPED_TEXT_NOT_YET` · CV-12 |
| 12 | **No per-session cap** in phase 1 | G12 dropped | Nothing to remove — never built |
| 13 | Nothing goes over a mid-roll; the player says when an ad is on | As §3 | `AD_PLAYING` · SV-02 |
| 14 | **Slike analytics counts** showings; the console reads them | Reverses G6 (no console beacon endpoint). Ask in `ASK-SLIKE-ANALYTICS.md` | The seeded facts stand in; labelled |
| 15 | Capacity from counted sessions reaching the first-showing second (G10) | Waits on 14 and 16 — the number comes from Slike | Not built |
| 16 | The live filter behind §2's numbers **cannot be trusted fully** | Every count in §2 is marked a first read until the Slike data team confirms `ctype = live` | Ask |
| 17 | Build on the player's `L-band 50` layer | As §3 | Ask |
| 18 | The request carries session id, property, platform, country, content type, ad playing — **no content id** | A campaign bought by name cannot be matched without one; reported, never guessed | `NEEDS_CONTENT_ID` · SV-07 |
| 19 | The player's wait is its setup's **Request timeout** (out-stream row, 2.5 s default) | The console answers in under a millisecond and says so (`answered_in_ms`) | SV-01 |
| 26 | Build the console side first, then write the asks | Done — this section, the two ask documents | 76 cases |

**8 Dec 2026 — running an overlay on live (user review, then call).** Several creatives on one campaign
now rotate four ways: Even and Weighted draw afresh per showing, **Sequential** is a real round robin over a
viewer's showings (the player sends `showing`), and **Carousel** puts every creative in every showing, each
for `flip_s` — one showing, one impression, so capacity does not move. The refresh rate is the schedule
(first at · on screen · repeats every), edited in place on the campaign page with a 30-minute view of it.
A **moment trigger** joins the timed cadence: a campaign set to *Also on cue* can be shown now by live ops
(`POST /v2/campaigns/:id/cue`; players poll `GET /v2/cues/now`). Decision 12 stands (no per-session cap), as
do 7 (no named events) and 11 (strips only); per-creative dayparts and competitive separation were left out
on purpose. Asks added to `ASK-PLAYER-TEAM.md` (§2 `showing`, §3 carousel and cues). Tests TRF-01…09.

## 10. What those decisions opened

- **On-demand (6).** Bought **per property, like live** (user, 1 Nov). The console's targeting is live
  viewing (FAST · Special Live · loop lives); on-demand has no bucket, no capacity history, no clash rule,
  and the squeeze-back slot was cut on 31 Aug on an on-demand argument. Needs: an **On demand** viewing
  kind beside the three live ones (property × on-demand is its own zone, so a live exclusive never blocks
  on-demand and the other way round; daypart and day pattern apply), the first showing counted against
  on-demand view lengths from Slike, the out-stream's Special line on on-demand setups, and `content_type:
  vod` accepted by the serving path — the request already carries it. Not built until asked.
- **The catalogue is on the fly (7).** Events exist in the Slike catalogue only 5–10 minutes before they
  air. So a campaign cannot be booked on a named *future* event; capacity is a property × kind history
  (sessions reaching the first-showing second over the window), never an event's; and the named events
  seeded in the mock world stand in for *today's* catalogue, not a forward schedule. Decided: the builder
  keeps **no named events at all** — property × kind only; the catalogue's names serve reporting and the
  content-id match. Consequence: the serve request has to say the kind of live (`content_id` or
  `live_kind`), or a campaign bought on fewer than all three kinds is skipped `NEEDS_LIVE_KIND` — asked
  of the player team.
- **Layouts per platform (2).** Decided: the player's display slots are the layouts, one drawn per
  format today, shown as a fact with a preview and never sold; the console adds each new slot as the
  player builds it. Still with the player team: the real geometry of `L-band 50` (the console draws the
  picture keeping 75 % × 75 %, top-left — a drawing, not the player's number), and which slot a surface's
  line draws when more than one exists for a format.
- **AMP (8).** An AMP page's player is a restricted iframe; whether an overlay can be drawn over it, and
  by whom, is the player team's to answer before AMP is counted as a surface.
- **The content id (18).** Without it the console matches at property level only. With 7, phase 1 buys
  per property and kind, so **no content id is needed in phase 1**. It comes back the day the console
  sells one named stream — then either the id rides on the request or the console reads a stream → event
  mapping from the Slike catalogue.
- **Exclusivity's width (5).** Confirmed: **the whole session**. "Only while the overlay is on screen" is
  the player's own hiding rule and is not sold. The flag gives up that session's break revenue while the
  campaign holds it; the console states the flag, and the price of an exclusive deal should carry that cost.
- **The live filter (16).** Until confirmed, no §2 number is quoted outside this repo.

## Appendix — method

- Code read: `panel/api/store/{ladders,state,publish,keys}.js`, `panel/web/js/views-setups-{editor,rungs,placements}.js`,
  `panel/PRODUCT-LOG.md` (31 Aug trim, 7 Sep Special rename), `panel/docs/DECISION-RECORDS.md`;
  `campaign-console/api/{formats,server}.js`, `web/js/{builder,builder-where,builder-creative,controls}.js`.
- Screens: both consoles captured in headless Chrome at 1440 × 900 on 27 Oct (the design-system audit is
  in `DESIGN-SYSTEM-AUDIT.md`).
- Counts: Pulse / Slike `video_play_sessions`, 27 Sep – 26 Oct 2026, filter `ctype = live`; dimensions
  `platform`; metrics `videoplays · usersessions · mo · adcalls · adplays · adfinished · adsunfilled ·
  midadreq` and `views_over_seconds` at 30 / 60 / 180 / 480 / 900. Lakh/crore grouping throughout.
