# What the Campaign Console needs from Slike analytics

**Date** 1 Nov 2026 · **For** the Slike data team · **From** product (Campaign Console)
**Context** Direct overlay campaigns (L-bands, banners, tickers) on live streams will be served by the
Campaign Console and rendered by the Slike player. The user's call of 1 Nov 2026: **Slike analytics
counts the showings**, and the Campaign Console reads those counts — it keeps no counter of its own.
Today no overlay metric exists in the feed (`mo`, `adplays`, `midadimp`, `padplays` are breaks).

## 1. The events to record

One row per event, sent by the player:

| Event | When | Carries |
|---|---|---|
| `overlay_shown` | The overlay is put on screen | `campaign_id` · `creative_id` · `agreement_id` · `format` · `property` · `platform` · `country` · `content_id` · `session_id` · timestamp |
| `overlay_held` | The booked hold ran to its end with the overlay still on screen | same |
| `overlay_clicked` | The viewer tapped it | same |
| `overlay_hidden` | Removed early — an ad started, the viewer left | same + `why` |

`overlay_shown` is the impression; `overlay_held` is the view. The console reports both, split by
every dimension above, and never blends them. Ids are the console's (`cmp_…`, `cr_…`, `ag_…`).

## 2. The counts the console reads

- Per campaign per day: showings, holds, clicks — the campaign page and the report engine.
- Per campaign per day per property / platform / country / content: the same, for the splits.
- Freshness: whatever the pipeline allows; the console labels every number with its "as of" — so each
  read must say the moment it is counted to. The console shows it as "Counted to 8 Dec, 14:00", and the
  day it falls on as *so far* (8 Dec 2026, UAT S5).
- **Taps by ad id — now needed before the pilot (8 Dec 2026, UAT S3).** `overlay_clicked`, and a spot's
  click-through, per campaign id × creative id × day, split like the rest. A creative can carry a
  website a tap opens, and the first question from a client who paid for that is the CTR: the console
  now shows a counted **Taps** column and a derived **CTR** in Reports and on the campaign page, and the
  mock stands in for these counts until yours arrive.
- **Completes, named as such.** `overlay_held` (and a spot's `adfinished`) is reported as
  **Completed** — never "views", which buyers read as viewable impressions (UAT S2).

## 3. The live filter — please confirm

Every live number quoted in `OVERLAYS-ON-LIVE-GAP-ANALYSIS.md` §2 used the Slike dataset with content
type = live. Product cannot vouch for that filter. Please confirm, or correct, what identifies a live
session (`ctype`, a stream flag, something else) and whether loop lives, Special Live events and FAST
channels are all inside it. Until then those numbers stay inside this repo.

## 4. For capacity — now needed before the pilot (updated 8 Dec 2026)

To say "how many we can sell" honestly the console needs, per property per platform per day:
**sessions that reached second N of playback** (N = the campaign's first showing, 30 s by default),
split by viewing kind (Special Live event · loop live · FAST channel) — **not** by event: events enter
the catalogue minutes before they air, so capacity is a property's history, never an event's. Counted,
over a window the console will state (30 days proposed). A property with no history says "no history
yet" rather than a number.

Since 8 Dec 2026 the fit card is built on exactly this count, so it moved from "later" to "before the
pilot". The UAT of that day found the old basis — what a zone had already delivered — reads "nothing
fits" in any zone that is already sold, because a zone's delivery only measures what was sold into it.
Two splits the card now applies, which the count therefore has to carry:

- **by hour of the day (IST)**, so a late-night or prime-time ask counts only those hours — hourly
  is enough; the console folds hours into its four dayparts (morning 6–12, afternoon 12–18,
  prime 18–23, late night 23–6);
- **by viewer country**, so a UAE-only or India-only ask counts only those viewers.

Days of the week the console works out from the dates. With minutes watched per session (or the
session's length) the console turns sessions into the turns the strip allows them (a session of
T seconds offers about T ÷ gap turns); without it, sessions alone, and the console says so.
The pre-roll seat needs only sessions that started (one pre-roll per session). Until the count
arrives, the mock writes stand-in counts so the card can be reviewed; production shows no number.

## 5. On-demand, later

On-demand is bought per property, like live (product, 1 Nov). When the console sells it: the same
events on on-demand playback with `content_type = vod`, and for capacity the same count — on-demand
sessions reaching second N, per property per platform per day.

## 6. Video spots — encoding and counting (added 30 Nov 2026)

Product decided on 30 Nov 2026 that video spots with sound are bookable on live pre-roll now, and
that **Slike's video pipeline prepares them** — the copies a slow connection needs and the loudness
evened — because it already does that for everything we publish. The console never encodes.

**Encoding.** When ad-ops saves a spot, the console holds the agency's master (MP4 or MOV, H.264 with
sound, 16:9, 5–30 s, ≤ 500 MB) and needs Slike to:

1. take the master by URL (an ingest call the console makes — tell us its shape);
2. make progressive MP4 copies a player can choose between (the console stands in Ad Manager's 16:9
   ladder: 1080p 4 Mbps, 720p 2 Mbps, 480p 1 Mbps, 360p 0.4 Mbps — yours is the real one), with the
   loudness brought to −24 LKFS;
3. call back `POST {console}/v2/creatives/:id/encoded` with
   `{ version, ok: true, renditions: [{ width, height, kbps, url, type }], loudness_out }` — or
   `{ version, ok: false, error }` in words a person can act on.

Until the callback arrives the spot reads **Processing** and cannot air. Please say how long a
30-second master usually takes, and whether ProRes masters are welcome (the console refuses anything
but H.264 inside until you say so).

**Counting.** A spot is counted the way you already count pre-roll (`adplays` · `adfinished`), but
attributed: the VAST the console answers names the campaign as `<Ad id>` and the creative as
`<UniversalAdId idRegistry="campaign-console">`. We need starts, quartiles and completes **by those
two ids**, per property × platform × day, so the console's delivery numbers stay counted, never
blended with GAM's pre-roll. Taps on a spot's click-through, by the same ids, when the player reports
them. The same for taps on overlays now that they can carry a website.
