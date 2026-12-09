# Campaign Console — API

Mock in-memory Express server (`api/server.js`, port 4100). Every invented record lives behind
`api/mock/` — fixtures, named scenarios, and the artwork drawn for seeded creatives; the sample
gallery is `api/sample-creatives.json`, files served from `/samples`. Nothing outside that folder
holds a fixture, so it is what gets deleted when a real backend arrives.

Conventions: JSON in/out · validation errors are `422 { error, hint }` where `error` is a
machine-readable code and `hint` is a short line ad-ops can act on, often with `found` (and `allowed`)
beside it — every 422 carries one (8 Dec 2026, UAT polish); a value that was not sent or is empty reads
as "found nothing", a day as `19 Dec`, an ad type as a word in the sentence (`An L-band cannot…`,
`banner creatives only`) · booking conflicts are `409 { error: 'ZONE_ALREADY_PROMISED', availability }` · money and
counts are plain integers · **every answer is JSON** — a body that isn't JSON is `400 BODY_NOT_JSON`,
an unknown `/v2` route `404 NOT_FOUND`, anything unexpected `500 SERVER_ERROR`; never an HTML page.

**One clock** (8 Dec 2026): "today" is the date in India, on the server, on every screen and in
serving. **One validation layer** (`api/validate.js`): every write is checked before anything is
stored — `DATE_INVALID` (not a real `YYYY-MM-DD`), `GOAL_INVALID` / `GOAL_TOO_LARGE` (a goal is a
whole number of impressions, 1 to 100 crore), `TARGETING_INVALID`, `STREAM_REQUIRED` (`streams: []`),
`STREAM_UNKNOWN` (on-demand included), `PROPERTY_UNKNOWN`, `COUNTRY_UNKNOWN`, `DAY_UNKNOWN`,
`DAYPART_UNKNOWN`, `DAYPART_NOT_ON_SPECIAL` (Special Live never takes a daypart), `ATTACHMENT_INVALID`
(a creative's own platforms, properties or window that can never match), `VALUE_INVALID`,
`TEXT_TOO_LONG` (a name or note over its limit — `field`, `found`, `max`; never cut quietly: campaign
name 80 · note 600, creative name 60, deal name 120 · PO/agency/contact 80 · email 120, advertiser 80,
report 120 — `LIMITS` in `api/validate.js`), `REPORT_INVALID` (a saved report with `field`).

**The same request twice is one booking** (8 Dec 2026): an identical `POST` to `/v2/agreements`,
`/v2/agreements/:id/campaigns`, `/v2/creatives` or `/v2/advertisers` from the same `x-user` within
five seconds gets the first answer again, with `x-replayed: 1`, and creates nothing. Forgotten on
`/v2/mock/reset`.

## Catalogue

| Route | What |
|---|---|
| `GET /v2/inventory` | Properties, the three kinds of viewing (`streams` — each bought at property level), FAST channels, events and loops (reporting and serving vocabulary: nothing is bought by name, 1 Nov 2026), dayparts (each with its IST hours, `from`/`to`, wrapping past midnight — the console greys Show now by them, 9 Dec 2026), regions, tentpole **moments**, and the commercial vocabulary (categories, agencies, rate types, payment terms) |
| `GET /v2/formats` | Formats (with per-kind `media` accepts: image/GIF/video; each with its `layout` — the player's display slot it is drawn in — and `layouts`, every slot the player can draw for it), `layouts` (the catalogue: `l_50` · `player_bottom` · `player_top`), placements, rotations (`even` · `share` Weighted · `order` Sequential · `carousel`, the last `overlay_only`; 8 Dec 2026), exposure dials — `first_at_s` (First shows at, default 30 s) · `hold_s` · `gap_s` (counted from the first showing) · motion · `direction` (a ticker's crawl: `rtl` Right to left, the default │ `ltr` Left to right; only with `motion` crawl — 9 Dec 2026) · `on_cue` (`false` Timed only │ `true` Also on cue, every overlay) · `flip_s` (a carousel's turn: L-band and banner 5 · 10 · 15 s, default 10; ticker 15 · 20 · 30 s, default 20) — and a spot's three (9 Dec 2026): `midroll` (`false` │ `true` On the stream's markers), `postroll` (`false` │ `true` When the event ends — Special Live only, else `BREAK_NOT_POSSIBLE`), `skip_after_s` (`0` Not skippable │ `5` After 5 s); `breaks` (pre-roll always, mid-roll and post-roll by dial) and `slots` (`outstream` · `preroll` · `midroll` · `postroll`). No geometry dial: where it sits is the player's (1 Nov 2026) |
| `GET /v2/formats/:id/template.svg` | Downloadable artwork template carrying our geometry (for `spot`: a 1920 × 1080 safe-area guide — action-safe, title-safe, and the strip the player's controls cover) |
| `GET /v2/formats/:id/reach` | Streams/platforms a format can physically reach |

## Creatives

A creative is checked at the door (see `docs/CREATIVE-INTAKE.md`) and — since 1 Dec 2026 (decision 2:
ad-ops is the only user) — saving it is the approval: it is `ready` at once, a video spot once Slike has
encoded it. There is no approve or reject route. A corrected file, a new website or new pixels make a
new **version**, on air the moment it is saved; a spot's new file waits in `pending` beside the one on
air until Slike answers. `GET /v2/formats` also carries `languages` and `slots`.

| Route | What |
|---|---|
| `GET /v2/creatives` | Library, each with `used_by` count and `pending` (a spot's new file waiting for Slike, with its own `status`: `processing` or `needs fix`) |
| `GET /v2/creatives/:id` | Full record + `history`, `versions` (retired ones), `pending`, detailed `used_by`, **`placeable`** (open campaigns it could join: same advertiser + format, and only while the creative is `ready` or `processing`), and `deals` that could carry a new campaign; `aired` — whether it has counted delivery (then it is archived, never deleted or moved) |
| `POST /v2/creatives/preview` | Dry-run. With `format`: that format's `checks` (+ `fits`). **Without** one: `format` (the ad type the file is — the one it passes; sound breaks a tie toward `spot`; when none passes, the fewest failures and the nearest shape), `sure`, `checks`, and `fits[]` — every type's verdict and checks, for greying out. A `file.sha256` already in the library comes back as `duplicate_of { id, name }` (named, never refused) |
| `POST /v2/creatives` | Create. Refuses with the full `checks` array (`CREATIVE_NOT_ACCEPTABLE`), `ADVERTISER_REQUIRED`, `CREATIVE_DETAILS_INVALID` (website or pixel not a full `https://` address; one click tracker). Takes `language[]` · `labels[]` · `notes` · `ends_on` (the offer's last day) · `landing_url` · `trackers[]` (the agency's pixels — on a spot every event, on an overlay the impression only). Starts `ready` — saving is the approval; a spot starts `processing`. A ticker is a **strip** — a bare typed `text` with no strip is refused `TYPED_TEXT_NOT_YET`; a strip the console drew from a typed line (9 Dec 2026) carries `file.text` beside its `width`/`height` and is checked as the strip it is. A check may pass with a note (`ok: true, warn: true` — a spot's codec Slike re-encodes) |
| `PUT /v2/creatives/:id/file?version=N` | Store the raw bytes of that version (the one on air when omitted), served back from `/uploads`. A spot's bytes are handed to Slike for encoding |
| `POST /v2/creatives/:id/encoded` | **Slike's callback**: `{ version, ok, renditions: [{ width, height, kbps, url, type }], loudness_out }` → `ready` (a `pending` version takes the place of the one on air), or `{ ok: false, error }` → `needs fix` with `encoding.error` kept and a history line. `RENDITIONS_REQUIRED` · `RENDITION_URL_INVALID` (a copy must be `https:` or our own path) · `NOT_ENCODING` · `VERSION_UNKNOWN` |
| `POST /v2/creatives/:id/versions` | A replacement file → the next version, on air at once; the one it replaces joins `versions` (`retired: "replaced by version N"`). Checked against the creative's format (`CREATIVE_NOT_ACCEPTABLE` changes nothing). A spot's new file waits in `pending` while Slike encodes it, the one on air airing until then; if nothing of the creative has aired yet it simply takes its place. Returns `new_version` |
| `DELETE /v2/creatives/:id/pending` | Withdraw the new file waiting beside the one on air (with Slike, or one Slike could not encode); the version on air carries on |
| `PATCH /v2/creatives/:id` | `name` · `advertiser_id` (only while on no campaign, `CREATIVE_IN_USE`, and never once it has aired, `CREATIVE_HAS_DELIVERY`) · `language` · `labels` · `notes` · `ends_on` apply at once (`ends_on` must be a real `YYYY-MM-DD` — refused `DATE_INVALID`, never quietly cleared). `landing_url` / `trackers` are what a viewer meets or what fires, so they make a new version, on air at once (or join a spot's new file still with Slike; a creative that has never aired is corrected in place) |
| `POST /v2/creatives/:id/archive` · `…/restore` | Out of every list and picker, history kept. Refused `CREATIVE_IN_USE` (campaigns named) while a campaign that can still run holds it |
| `DELETE /v2/creatives/:id` | Only a creative on no campaign (`CREATIVE_IN_USE`) that has never aired: one with counted delivery is refused `CREATIVE_HAS_DELIVERY` — archive it (8 Dec 2026) |

Overlay video/GIF rules: MP4 (H.264) muted ≤ 15 s loops to fill the booked hold; a first-frame
`poster` rides in `file` as thumbnail and decode fallback. **Video spot** rules: MP4 or MOV, H.264,
16:9 at 1280 wide or more, 5–30 s (half a second of encoder slack), 23.976 / 24 / 25 / 29.97 / 30 fps
constant, a sound track; ≤ 500 MB. The browser reads all of it from the file (`probe.js`: codec, frame
rate and sound from the MP4 boxes, loudness to BS.1770) — loudness is shown, never refused, because
Slike evens it to −24. Checks name the number found next to the number required; a fact the file did
not say is refused as unread.

Booking: a creative that is `ready` or `processing` may be attached (the campaign then reads
`creative processing` until Slike answers); `needs fix` · `ended` · `archived` are refused
`CREATIVE_NOT_CLEARED` with the reason, and one of another format `CREATIVE_WRONG_FORMAT`.

## Advertisers & deals (agreements)

| Route | What |
|---|---|
| `GET/POST /v2/advertisers` | List / create (with `category` sector) |
| `GET /v2/agreements` | Hydrated list (advertiser, campaign count, formats). `goal` is the sum of its **booked** impressions campaigns' goals (drafts promise nothing) and `delivered` what those delivered; an exclusive's delivery is `exclusive_delivered` (with `exclusives`, the count) — never blended; `first_starts` is the earliest booked flight, so a screen can say "Booked · starts …" until then (8 Dec 2026) |
| `GET /v2/agreements/:id` | + full `campaign_list` |
| `POST /v2/agreements` | Insertion-order fields: name, dates, `value`, `agency`, `rate_type` (cpm/fixed/sponsorship), `po_number`, `payment_terms`, contact name/email. Validates the dates (`DATE_INVALID`, `DATES_BACKWARDS`), the value (`VALUE_INVALID`) and the email. Starts its `history` |
| `PATCH /v2/agreements/:id` | Edit deal. Same fields; refuses backwards dates, a blank name (`NAME_REQUIRED`), a negative or non-numeric value (`VALUE_INVALID`), a bad email (`CONTACT_INVALID`), unknown terms or rate (`TERMS_UNKNOWN`, `RATE_TYPE_UNKNOWN`). Never the advertiser (`ADVERTISER_LOCKED`) and never the status (`STATUS_NOT_EDITABLE` — close or cancel it). Dates may not be cut under a campaign already on the deal: `422 DEAL_DATES_CUT_CAMPAIGNS` with the hint naming the first one and its dates, and `campaigns: [{ id, name, flight }]` (2 Dec 2026). A closed or cancelled deal keeps its dates (`DEAL_CLOSED`) but still takes paperwork. Each change is appended to the deal's `history` and returned as `changes` (`PO A → B`, `Ends 24 Dec → 7 Jan`) (8 Dec 2026) |
| `POST /v2/agreements/:id/close` | Draft or live → `complete`. Refused `DEAL_STILL_RUNNING` while anything on it can still run — a draft, paused or live campaign not past its last day — with the hint naming them and `campaigns: [{ id, name, status }]` (8 Dec 2026) |
| `POST /v2/agreements/:id/cancel` | Draft or live → `cancelled`. Everything on it that could still run becomes `cancelled`: a started flight is cut to today, it stops serving and frees its zone at once; delivery stays counted (8 Dec 2026) |

A deal only moves forward: `draft → live` (its first booking) `→ complete` (closed) or `cancelled`.
A closed or cancelled deal takes no bookings and no activations: `422 DEAL_CLOSED`, naming when.

## Campaigns

| Route | What |
|---|---|
| `POST /v2/agreements/:id/campaigns` | Book (or `draft: true`). One format, one deal type (`impressions` goal or `exclusivity`). Re-checks availability and creative clearance. Targeting is properties × kinds of viewing × time — a request naming a channel, event or loop is refused `NAMED_FEEDS_NOT_YET` (1 Nov 2026: nothing is bought by name). The flight sits inside the deal, drafts included: otherwise `422 FLIGHT_OUTSIDE_DEAL` with `deal { starts, ends }`, `flight`, and a hint naming both (2 Dec 2026). A booking stamps `booked_on` (today). Refused (8 Dec 2026): a flight that has already ended (`FLIGHT_OVER` — a draft may still be saved), a goal on an exclusive (`GOAL_NOT_FOR_EXCLUSIVE`), and anything the validation layer refuses |
| `GET /v2/campaigns` | **The book** (30 Nov 2026) — every campaign on every deal, for the Campaigns room: `{ campaigns: [row], today }`. See below |
| `GET /v2/campaigns/:id` | Record with creatives hydrated, `coverage`, `layout` (the player's display slot it is drawn in), and `surfaces` `{ on, off }` — the property × platform live surfaces whose Player Console setup carries this console's line, and the ones that do not. Since 8 Dec 2026 also `on_air`: the cues on air now where it runs — `[{ property, live_kind, until, campaign_id, campaign }]`, `campaign` null for its own cue and the other campaign's name when another holds that place (the page says `On air · Cricbuzz until …` and greys that place under Show now) |
| `PATCH /v2/campaigns/:id` | Edit; format/deal-type locked; `flight` may carry one day — `{ flight: { ends } }` moves the end and keeps the start; a day sent empty or `null` is refused by name (`DATE_INVALID`, `The end must be a date like 2026-12-24 — found nothing`) (8 Dec 2026, UAT polish); re-runs the clash check, the by-name refusal, `FLIGHT_OUTSIDE_DEAL` and — like booking — `CREATIVE_WRONG_ADVERTISER`, naming both advertisers (8 Dec 2026); refused `CAMPAIGN_STOPPED` once ended or cancelled; appends to `history`; re-derives status. Since 8 Dec 2026: only creatives the edit **adds** must be bookable (`CREATIVE_NOT_CLEARED`) — one already on it whose offer has ended never blocks the edit; a flight may not move off a day with counted delivery (`FLIGHT_CUTS_DELIVERY`, with `first_counted` or `last_counted`); no goal on an exclusive (`GOAL_NOT_FOR_EXCLUSIVE`); `FLIGHT_OVER` for a booked campaign moved wholly into the past; `ROTATION_UNKNOWN`; and (8 Dec 2026, like booking) `ROTATION_NOT_POSSIBLE` for a carousel on a spot (`A video spot plays one creative a break — Even, Weighted or Sequential`) and `CAROUSEL_TOO_SHORT` when the hold fits fewer than two turns, with `found`/`required` (`On screen 10 s fits one 10 s turn — keep it up 20 s or more, or show each for 5 s`). The campaign page sends `{ creatives }` or `{ rotation }` alone to add, swap or remove in place (30 Nov 2026); `changes` then names them — `Creative A → B`, `Creative added: X`, `Creative removed: X`, `Creatives reordered`, `Rotation Even → Weighted`, `Weight X 50% → 70%` (the weight as its row showed it — an even one reads as its even part, never "even"; only while another creative is beside it, before and after), `Limits X none → Only Times of India` (8 Dec 2026) — schedule moves in the controls' own labels and units (`On screen 10 s → 30 s`, `Repeats every 5 min → 8 min`, `Each for 10 s → 15 s` only between two carousels — a rotation that becomes one says `Rotation Weighted → Carousel, each for 5 s` instead (9 Dec 2026), `On cue Timed only → Also on cue`, `Direction Right to left → Left to right`), the goal in lakh/crore (`Goal 20L → 25L`), targeting by what moved (`Properties + Navbharat Times − Economic Times`, `Streams + Live Streams`, `Daypart All day → Evening` or `Daypart on FAST Streams …` when the kinds differ, `Days Every day → Weekends`, `Geo All → India`), and flights read as days (`Flight 19 Nov – 16 Dec → …`). The editor lists the same lines before Save, in the order the changes were made — a change undone by hand gives its place up (CHG-01, CHG-12; 9 Dec 2026). Shares are stored as sent; the console sends set weights that come to 100 |
| `POST /v2/campaigns/:id/activate` | Draft → live; **re-runs the clash check** (drafts reserve nothing); stamps `booked_on`. Refused `DEAL_CLOSED` under a closed or cancelled deal, `FLIGHT_OVER` once its flight has ended |
| `POST /v2/campaigns/:id/pause` · `/resume` | A person's choice. Refused `CAMPAIGN_STOPPED` once ended or cancelled, and (8 Dec 2026) any move that changes nothing: `ALREADY_PAUSED`, `NOT_PAUSED`, `FLIGHT_OVER` (its flight has ended), `GOAL_REACHED` — so `history` only records what happened. A paused campaign past its flight reads phase `ended` |
| `POST /v2/campaigns/:id/cue` | **Show it now** (8 Dec 2026, the moment trigger): body `{ property, live_kind }`. Creates `{ id, campaign_id, property, live_kind, at, until, hold_s, by }` — on air for its hold plus a 10 s pick-up window (`CUE_PICKUP_S`) — and writes `Shown on cue — Cricbuzz · Special Live` to history. Refused, in this order: `CAMPAIGN_NOT_LIVE` · `CUE_NOT_ON` (`… is timed only — switch on Also on cue first`) · `CUE_NOT_HERE` (`It runs on Cricbuzz, Times of India — found Navbharat Times`; also for a kind it does not run on) · `LIVE_KIND_REQUIRED` · `CUE_OUTSIDE_WINDOW` (flight, days, daypart) · `NOTHING_TO_SHOW` (no ready creative) · `CUE_ON_AIR` (one cue per property × kind at a time: `… is on air until 21:04:30 — 18s from now`) |
| `GET /v2/cues/now?property=…&live_kind=…` | What players poll: `{ cue \| null, poll_s: 5 }` — the cue on air there now, if any |
| `POST /v2/campaigns/:id/end` | End it today (8 Dec 2026): the flight is cut to today, status `ended`, it stops serving and frees its zone; history says so. Refused `IS_A_DRAFT` / `NOT_STARTED` (remove it instead), `ALREADY_ENDED`, `CAMPAIGN_STOPPED` |
| `DELETE /v2/campaigns/:id` | Remove — only what never delivered (a draft, a booking made in error). One with counted delivery is refused `CAMPAIGN_HAS_DELIVERY` (end it instead): its delivery, its deal's total and its history point at it (8 Dec 2026) |
| `GET /v2/campaigns/:id/delivery` | Daily series + pace (goal, expected, `projected` — labelled forecast). What is due runs from the first day it could count — its flight's first day, or the day after `booked_on` — so a campaign booked today reads `not started`, never `behind`. Since 8 Dec 2026 also: `slot` (`outstream` / `preroll`), `completes` and `taps` (counted; `taps` is `null` when nothing it ran opens a website), `counted_to` (ms — when Slike's counts were read; the series day it falls on carries `so_far: true`), and on the pace `need_per_day` (what is left ÷ the days left, rounded up; null once met or over) and `per_day` (the average over the whole days counted, from the first day with delivery — today excluded) |

**A book row** (`api/book.js`) carries `id, name, agreement_id, deal, advertiser_id, advertiser, format,
deal_type, goal, delivered, expected, pace, flight, flight_pct, days_left, starts_in, status, phase,
paused_at, attention, creatives` (`creatives` = how many are attached, playable or not). `delivered` and `expected`/`pace` are the same counted figure and arithmetic as
`GET /v2/campaigns/:id/delivery`. `phase` is where the campaign is in its life — `draft | paused |
upcoming | live | ended` (ended = past its last day, `complete`, ended early, or cancelled with its deal). `attention` is the one thing, worst
first, that needs ad-ops, or `null`:

| `kind` | When | Carries |
|---|---|---|
| `no_creative` | Booked, nothing attached can play | `starts` (its first day, while upcoming) |
| `not_placed` | Booked, no player on its properties carries its line | `properties` (names), `slot` |
| `creative_processing` | Every creative it holds is still with Slike | — |
| `paused` | Paused while it still owes impressions, flight not over (8 Dec 2026) | `owed`, `paused_at` |
| `behind` | Live, counted delivery ≤ 95% of goal × the share of the flight gone | `delivered_pct`, `flight_pct`, `need_per_day`, `per_day` |
| `oversold` | Live or upcoming; what it is still owed doesn't fit what its zone's counted viewing leaves free after what the others in it are owed, from today to its last day — `zoneCapacity`'s `short` (8 Dec 2026). No counted viewing, no flag | `owed`, `free`, `history_days` |
| `runs_out` | Every playable creative ends before the flight does | `creative_ends`, `flight_ends`, `creatives` |
| `ended_short` | Ended under its goal — an outcome, not a to-do | `owed` (goal − delivered) |

Drafts and campaigns somebody stopped (`ended`, `cancelled`) carry none; a paused one only `paused`.

Statuses (documented fully in `README.md`): campaign `draft | live | creative processing | no creative |
not placed | paused | complete | ended | cancelled`, creative `processing | ready | needs fix | ended | archived`, deal `draft | live | complete | cancelled`. Derived statuses are re-derived before every
request is answered, so an offer that ended at midnight reads `ended` on the next request.

## Serving — the answer a live player gets (1 Nov 2026)

| Route | What |
|---|---|
| `POST /v2/serve` (or `GET` with a query string) | Body: `session_id` · `property` · `platform` (`web`/`desktop`, `mweb`, `amp`, `android`, `ios`) · `country` · `content_type` · `ad_playing`, optionally `content_id` (a feed id — the catalogue then knows the kind of live), `live_kind` (`fast` · `special` · `loop`), `at` (ISO time, for tests), `slot` (`outstream`, the default, or a break: `preroll` · `midroll` · `postroll`), `showing` (0, 1, 2 … — this session's showing count, which moves Sequential and Carousel along; anything but a whole number ≥ 0 is `422 SHOWING_INVALID`) and `cue_id` (asking for a cue found on `GET /v2/cues/now`). Answers **one overlay or none** — or, for a break, **one spot or none**: the spot campaigns that took that break (pre-roll always; mid-roll and post-roll by their dials) |
| `GET /v2/serve/preroll?…` · `GET /v2/serve/midroll?…` · `GET /v2/serve/postroll?…` | The pre-roll break's Special line points at the first (30 Nov 2026); the stream's own mid-roll markers and a Special Live event's end ask the other two (9 Dec 2026) — each its own line, wired per surface. Same facts as a query string (`ad_playing` not needed). Always `200 application/xml`: a **VAST 4.2** inline linear ad — `Linear skipoffset="00:00:05.000"` when the campaign is skippable, `Duration`, one progressive `MediaFile` per Slike copy (absolute URLs), `ClickThrough` (the website), the agency's `Impression` / `Tracking` / `ClickTracking` pixels, `UniversalAdId idRegistry="campaign-console"` = the creative id and `Ad id` = the campaign id (what Slike counts by), an `AdServingId` per answer and our own `Impression` first (8 Dec 2026 — VAST 4.2 requires both) — or an empty `<VAST version="4.2"/>` so the player falls through. The decision rides `x-console-answer` (`spot; campaign=…; creative=…; serving=…` or `none; reason=…`) and `x-answered-in-ms` |
| `GET /v2/serve/seen?sid=…&c=…&cr=…` | Our own VAST `Impression`. Answers `204` and counts nothing — Slike counts (1 Nov 2026) |

Answer `overlay`: `campaign_id` · `agreement_id` · `advertiser_id` · `format` · `placement` · `layout { id, name, what, geometry }` (the player's display slot, by the Player Console's own key) ·
`creative { id, url, poster, kind, width, height, trackers, click_url }` (`click_url` = the creative's website, or null) · `exposure` (the campaign's dials) ·
`exclusive_session` (true for an exclusivity campaign: the player runs no other ad in the session) ·
`surface { property, platform, setup }` · `skipped[]` · `answered_in_ms` · `rotation` · `showing` · `trigger`
(`timed` or `cue`, with `cue_id`) · `carousel` (a carousel only: `[{ …creative, for_s }]` — every creative in this
showing, in turn, the last turn taking what is left of the hold; `creative` is the first) · `hint` when a
rotation of two or more is asked without `showing` (`Send showing (0, 1, 2 …) for this session so the rotation
moves along`). A carousel is one showing and **one impression**.

Asked with a `cue_id`: the cue's campaign or none — `CUE_UNKNOWN`, `CUE_OVER` (past its pick-up window),
`CUE_NOT_HERE` (another property or kind), `NEEDS_LIVE_KIND`, `CUE_NOT_FOR_THIS_VIEWER` (country, platform,
surface), `ZONE_HELD` (another campaign's exclusivity holds the zone).

Answer `spot` (a break): the same ids · `break` (the one asked) · `breaks[]` (every one the campaign takes) · `skip_after_s` (0 = not skippable) · `advertiser` · `creative { id, version, name, duration_s, media[] { width, height, kbps, url, type }, poster, click_url, trackers }` · `exclusive_session` · `surface` · `skipped[]`. Each slot is answered only with the campaigns that take it, and is wired separately: a surface is matched on its `slot`.

Answer `none` carries a `reason`: `AD_PLAYING` (out-stream only) · `CONTENT_TYPE_NOT_SOLD` (anything but `live`) ·
`PLATFORM_UNKNOWN` · `PROPERTY_UNKNOWN` · `SURFACE_NOT_WIRED` (no live player on that property ×
platform carries the console's line) · `CONTENT_UNKNOWN` · `CONTENT_NOT_ON_PROPERTY` · `LIVE_KIND_UNKNOWN` · `NOTHING_BOOKED`
(with `skipped[]`: a campaign bought on fewer than all three kinds of live is reported `NEEDS_LIVE_KIND`
when the request carries neither a content id nor `live_kind`, never guessed at). A request missing one of the six facts is
`422 REQUEST_INCOMPLETE` with `missing[]`.

Dayparts are read on the Indian clock as inventory sells them: morning 6 am–12 pm, afternoon 12–6 pm,
prime 6–11 pm, late night 11 pm–6 am, wrapping midnight (8 Dec 2026 — hours 0–5 used to read as
afternoon). Only a `live` campaign is answered, so an ended or cancelled one never is, and a creative
that belongs to another advertiser than the campaign's is never played, whatever the record says.

How the one is chosen: live status, flight covers today (Indian time), property, country, day pattern,
the viewing kind and its daypart; then exclusivity first; otherwise the turns are **shared** — each
campaign's part in proportion to what it is still owed per day it has left, drawn per session from a
stable hash so the split holds between count refreshes (8 Dec 2026; the furthest-behind campaign used to
take every turn). Every answer that names an ad carries a `serving_id`. Then the campaign's rotation, from a
stable start drawn from the session id: Sequential and Carousel step on with `showing`; Even and Weighted draw
afresh per showing (seeded by session and showing, so the same ask gets the same answer). Nothing is written: a showing is
counted by Slike analytics when the player reports it, never by this answer.

## Availability — the selling brain

| Route | What |
|---|---|
| `POST /v2/availability` | For a draft ask (targeting, flight, deal type, goal, placement): `verdict` `clear`/`blocked` with structured `blockers` (who holds what, until when, `free_from`), strip `sharing` (hold/gap arithmetic + `queue`: each campaign's share of a contested turn, `pct` — this one's from its goal — or `first` for an exclusive), and — when clear — `capacity`: the zone's **counted viewing** per day (the turns its viewing offered in that seat, filtered by the ask's properties, kinds of live, daypart, days of the week and countries, over the last 14 complete days — `history_days`) × the flight days it can run on (`window_days`) − what overlapping campaigns are still owed → `fit` comfortable/tight/short with levers (`days_needed`, in calendar days). Never from what the zone already delivered (8 Dec 2026). No counts → `history_days: 0`, no fit |
| `POST /v2/availability/options` | Per property, and per property × kind of viewing (`buckets["cb:special"]`): `ok` \| `held` (exclusivity, with holder and free-from) \| `full` (projection says nothing left), each with a one-line `why`. A partial hold never gates a whole property; nothing per named stream — nothing is bought by name |

Rules the endpoints keep: exclusivity owns the **whole zone, every format**, both directions;
two non-exclusive campaigns may always share a zone (turns shared by what each is still owed per day
left); capacity shortfall warns but never blocks; every number is counted or arithmetic on counts
— never invented, and "no history" is said out loud rather than estimated around.

## Reporting

| Route | What |
|---|---|
| `GET /v2/reporting/schema` · `GET /v2/reporting/values/:dim` | Dimensions/metrics · filter values |
| `POST /v2/reporting/run` · `GET /v2/reporting/export` | Run a table (counted + derived columns, labelled) · CSV. Metrics (8 Dec 2026): `imps` Impressions, `completes` **Completed** (never "Views"), `taps` Taps — counted, and `null` (never 0) where nothing that ran opens a website; `completion_rate` and `ctr` — derived, `unit: '%'`, from two counts in the same row (completion to one place; CTR to two, over the impressions that could be tapped; a total's rate from the totals). A run carries `counted_to`, and each row its raw `ids` beside the `keys` labels. The CSV follows each campaign, deal and advertiser column with its id, and writes a value that starts `=` `+` `-` `@` (or a tab or return) with a leading quote. **Filters** (9 Dec 2026): on a run, `filters: { <row>: [values] }` keeps those values (is) and `{ <row>: { not: [values] } }` leaves them out (is not); an empty list filters nothing. On the export, `f_<row>=a,b` is is and `fx_<row>=a,b` is not |
| `GET/POST /v2/reports` · `DELETE /v2/reports/:id` | Saved report configs. A save must be able to run (8 Dec 2026): `config.dimensions` and `config.metrics` known and non-empty, `range` a preset (7/14/30/90) or `{ from, to }` in order, `filters` a map of known rows to a string list (is any of) or `{ not: [strings] }` (is none of, 9 Dec 2026) — else `422 REPORT_INVALID` with `field` |

Delivery facts are seeded deterministically (RNG seeded from the campaign id) so counted history
never shifts when the world is reset. Since 2 Dec 2026 they are seeded **once, when the world is built**:
booking, activating or editing never rewrites a counted day, for that campaign or any other. A day counts
only when an attached creative could play it — one that reached `ready` (never one still with Slike or
one Slike could not encode), before its offer ended or it was archived, inside its own window — and only
from the day after `booked_on`. So a campaign booked in the console reads 0 delivered.

## The mock world

Present only while `STREAMADS_MOCK !== '0'`, so a build pointed at a real backend cannot wipe it.

| Route | What |
|---|---|
| `GET /v2/mock/scenarios` | The named worlds, and which one is loaded |
| `GET /v2/mock/state` | Current scenario + record counts |
| `POST /v2/mock/reset` | `{ scenario }` → clear, rebuild, re-issue ids, reseed delivery and counted viewing. Milliseconds. Unknown name → `422 SCENARIO_UNKNOWN` with the real ones in the hint. Drops every answer the stand-in Slike still owes the old world (8 Dec 2026), so none lands on a new creative that took the same id. Each server keeps its uploads in `uploads/<port>/` |

Scenarios: `demo` (what the console opens on) · `empty` (nothing sold, no counted viewing yet) · `exclusive-hold` (a zone
already promised, plus a deal that wants it) · `contended` (two campaigns sharing, both on track) ·
`overbooked` (the same zone promised past capacity) · `no-creative` (live with nothing attached) ·
`not-placed` (live on MensXP, whose live players carry no Campaign Console line). Every scenario seeds
the same `placements` — the wired surfaces: the out-stream line on six properties on all five
platforms, Gadgets Now and Speaking Tree on the web only, MensXP not at all; the **pre-roll** line
(`slot: 'preroll'`) on TOI, ET, NBT, Cricbuzz and Times Now on every platform — Maharashtra Times not
yet; the **mid-roll** and **post-roll** lines (9 Dec 2026) on TOI, ET, Cricbuzz and Times Now — NBT not
yet. The demo world also holds a live spot campaign (`cmp_1024`, the Arena 20 s spot — mid-roll on,
skippable after 5 s), a Tata
L-band a colleague saved this morning (`cr_1025`), a Hindi cut of the Punch spot that Slike could not
encode — the library's one Slike `needs fix` (`cr_1026`) — and a live L-band whose offer ends three
days in (`cr_1013`). Since 30 Nov 2026 it also holds
one campaign for each thing the Campaigns room flags, on feeds nothing else books (NBT Live, Times Now
Live, Maharashtra Times, ET's events): a banner whose goal NBT Live can never carry (behind), a spot on
Maharashtra Times (not placed), a banner starting in two days with nothing attached (no creative), a
banner that ended short on Times Now Live, and a draft — eight campaigns in all.

Slike's pipeline is stood in by `mock/slike.js`: a spot's bytes come back "encoded" after
`MOCK_ENCODE_MS` (default 2.5 s) as the master at Ad Manager's 16:9 ladder sizes, marked `stand_in`.

A reset re-issues ids from the same counter, so `cr_1011` is always the Arena banner — records stay
addressable by name across resets, which is what lets the test suite start every case from a known
world. `npm run scenario <id>` from the command line.
