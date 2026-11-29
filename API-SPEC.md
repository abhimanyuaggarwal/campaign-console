# Campaign Console — API

Mock in-memory Express server (`api/server.js`, port 4100). Every invented record lives behind
`api/mock/` — fixtures, named scenarios, and the artwork drawn for seeded creatives; the sample
gallery is `api/sample-creatives.json`, files served from `/samples`. Nothing outside that folder
holds a fixture, so it is what gets deleted when a real backend arrives.

Conventions: JSON in/out · validation errors are `422 { error, hint }` where `error` is a
machine-readable code and `hint` is a sentence a seller could read · booking conflicts are
`409 { error: 'ZONE_ALREADY_PROMISED', availability }` · money and counts are plain integers.

## Catalogue

| Route | What |
|---|---|
| `GET /v2/inventory` | Properties, the three kinds of viewing (`streams` — each bought at property level), FAST channels, events and loops (reporting and serving vocabulary: nothing is bought by name, 1 Nov 2026), dayparts, regions, tentpole **moments**, and the commercial vocabulary (categories, agencies, rate types, payment terms) |
| `GET /v2/formats` | Formats (with per-kind `media` accepts: image/GIF/video; each with its `layout` — the player's display slot it is drawn in — and `layouts`, every slot the player can draw for it), `layouts` (the catalogue: `l_50` · `player_bottom` · `player_top`), placements, rotations, exposure dials — `first_at_s` (First shows at, default 30 s) · `hold_s` · `gap_s` (counted from the first showing) · motion. No geometry dial: where it sits is the player's (1 Nov 2026) |
| `GET /v2/formats/:id/template.svg` | Downloadable artwork template carrying our geometry |
| `GET /v2/formats/:id/reach` | Streams/platforms a format can physically reach |

## Creatives

| Route | What |
|---|---|
| `GET /v2/creatives` | Library, each with `used_by` count |
| `GET /v2/creatives/:id` | Full record + detailed `used_by`, **`placeable`** (open campaigns it could join: same advertiser + format), and `deals` that could carry a new campaign |
| `POST /v2/creatives/preview` | Dry-run the checks for a file's metadata |
| `POST /v2/creatives` | Create; refuses with the full `checks` array (`CREATIVE_NOT_ACCEPTABLE`). Status is **derived**: all checks pass → `ready`, else `refused`. A ticker is a **strip** — a typed `text` is refused `TYPED_TEXT_NOT_YET` (1 Nov 2026), and a stored typed ticker reads `refused` on the `Typed text` check |
| `PUT /v2/creatives/:id/file` | Store the raw bytes (served back from `/uploads`) |
| `PATCH /v2/creatives/:id` · `DELETE /v2/creatives/:id` | Rename/retag · delete (refused while any campaign uses it) |

Video/GIF rules: MP4 (H.264) muted ≤ 15 s loops to fill the booked hold; a first-frame `poster`
rides in `file` as thumbnail and decode fallback. Checks name the number found next to the number
required.

## Advertisers & deals (agreements)

| Route | What |
|---|---|
| `GET/POST /v2/advertisers` | List / create (with `category` sector) |
| `GET /v2/agreements` | Hydrated list (advertiser, campaign count, delivered/goal, formats) |
| `GET /v2/agreements/:id` | + full `campaign_list` |
| `POST /v2/agreements` | Insertion-order fields: name, dates, `value`, `agency`, `rate_type` (cpm/fixed/sponsorship), `po_number`, `payment_terms`, contact name/email. Validates dates and email |
| `PATCH /v2/agreements/:id` | Same fields; refuses backwards dates and unknown statuses |

## Campaigns

| Route | What |
|---|---|
| `POST /v2/agreements/:id/campaigns` | Book (or `draft: true`). One format, one deal type (`impressions` goal or `exclusivity`). Re-checks availability and creative clearance. Targeting is properties × kinds of viewing × time — a request naming a channel, event or loop is refused `NAMED_FEEDS_NOT_YET` (1 Nov 2026: nothing is bought by name) |
| `GET /v2/campaigns/:id` | Record with creatives hydrated, `coverage`, `layout` (the player's display slot it is drawn in), and `surfaces` `{ on, off }` — the property × platform live surfaces whose Player Console setup carries this console's line, and the ones that do not |
| `PATCH /v2/campaigns/:id` | Edit; format/deal-type locked; re-runs the clash check and the by-name refusal; appends to `history`; re-derives status |
| `POST /v2/campaigns/:id/activate` | Draft → live; **re-runs the clash check** (drafts reserve nothing) |
| `POST /v2/campaigns/:id/pause` · `/resume` | The only human-set status |
| `DELETE /v2/campaigns/:id` | Remove; delivered facts stay counted |
| `GET /v2/campaigns/:id/delivery` | Daily series + pace (goal, expected, `projected` — labelled forecast) |

Statuses (documented fully in `README.md`): campaign `draft | live | no creative | not placed | paused |
complete`, creative `ready | refused`, deal `draft | live | complete | cancelled`.

## Serving — the answer a live player gets (1 Nov 2026)

| Route | What |
|---|---|
| `POST /v2/serve` (or `GET` with a query string) | Body: `session_id` · `property` · `platform` (`web`/`desktop`, `mweb`, `amp`, `android`, `ios`) · `country` · `content_type` · `ad_playing`, optionally `content_id` (a feed id — the catalogue then knows the kind of live), `live_kind` (`fast` · `special` · `loop`) and `at` (ISO time, for tests). Answers **one overlay or none** |

Answer `overlay`: `campaign_id` · `agreement_id` · `advertiser_id` · `format` · `placement` · `layout { id, name, what, geometry }` (the player's display slot, by the Player Console's own key) ·
`creative { id, url, poster, kind, width, height, trackers }` · `exposure` (the campaign's dials) ·
`exclusive_session` (true for an exclusivity campaign: the player runs no other ad in the session) ·
`surface { property, platform, setup }` · `skipped[]` · `answered_in_ms`.

Answer `none` carries a `reason`: `AD_PLAYING` · `CONTENT_TYPE_NOT_SOLD` (anything but `live`) ·
`PLATFORM_UNKNOWN` · `PROPERTY_UNKNOWN` · `SURFACE_NOT_WIRED` (no live player on that property ×
platform carries the console's line) · `CONTENT_UNKNOWN` · `CONTENT_NOT_ON_PROPERTY` · `LIVE_KIND_UNKNOWN` · `NOTHING_BOOKED`
(with `skipped[]`: a campaign bought on fewer than all three kinds of live is reported `NEEDS_LIVE_KIND`
when the request carries neither a content id nor `live_kind`, never guessed at). A request missing one of the six facts is
`422 REQUEST_INCOMPLETE` with `missing[]`.

How the one is chosen: live status, flight covers today (Indian time), property, country, day pattern,
the viewing kind and its daypart; then exclusivity first, furthest behind its promise next, longest
waiting last (the same order as availability's turn queue); then the campaign's rotation, drawn stably
from the session id so one viewer meets the same file every time. Nothing is written: a showing is
counted by Slike analytics when the player reports it, never by this answer.

## Availability — the selling brain

| Route | What |
|---|---|
| `POST /v2/availability` | For a draft ask (targeting, flight, deal type, goal, placement): `verdict` `clear`/`blocked` with structured `blockers` (who holds what, until when, `free_from`), strip `sharing` (hold/gap arithmetic + turn queue), and — when clear — `capacity`: counted zone run-rate × window − owed-to-others → `fit` comfortable/tight/short with levers (`days_needed`) |
| `POST /v2/availability/options` | Per property, and per property × kind of viewing (`buckets["cb:special"]`): `ok` \| `held` (exclusivity, with holder and free-from) \| `full` (projection says nothing left), each with a one-line `why`. A partial hold never gates a whole property; nothing per named stream — nothing is bought by name |

Rules the endpoints keep: exclusivity owns the **whole zone, every format**, both directions;
two non-exclusive campaigns may always share a zone (turns follow whoever is furthest behind their
promise); capacity shortfall warns but never blocks; every number is counted or arithmetic on counts
— never invented, and "no history" is said out loud rather than estimated around.

## Reporting

| Route | What |
|---|---|
| `GET /v2/reporting/schema` · `GET /v2/reporting/values/:dim` | Dimensions/metrics · filter values |
| `POST /v2/reporting/run` · `GET /v2/reporting/export` | Run a table (counted + derived columns, labelled) · CSV |
| `GET/POST /v2/reports` · `DELETE /v2/reports/:id` | Saved report configs |

Delivery facts are seeded deterministically (RNG seeded from the campaign id) so counted history
never shifts when an unrelated campaign books — or when the world is reset.

## The mock world

Present only while `STREAMADS_MOCK !== '0'`, so a build pointed at a real backend cannot wipe it.

| Route | What |
|---|---|
| `GET /v2/mock/scenarios` | The named worlds, and which one is loaded |
| `GET /v2/mock/state` | Current scenario + record counts |
| `POST /v2/mock/reset` | `{ scenario }` → clear, rebuild, re-issue ids, reseed delivery. Milliseconds. Unknown name → `422 SCENARIO_UNKNOWN` with the real ones in the hint |

Scenarios: `demo` (what the console opens on) · `empty` (nothing sold) · `exclusive-hold` (a zone
already promised, plus a deal that wants it) · `contended` (two campaigns sharing, both on track) ·
`overbooked` (the same zone promised past capacity) · `no-creative` (live with nothing attached) ·
`not-placed` (live on MensXP, whose live players carry no Campaign Console line). Every scenario seeds
the same `placements` — the wired surfaces: six properties on all five platforms, Gadgets Now and
Speaking Tree on the web only, MensXP not at all.

A reset re-issues ids from the same counter, so `cr_1011` is always the Arena banner — records stay
addressable by name across resets, which is what lets the test suite start every case from a known
world. `npm run scenario <id>` from the command line.
