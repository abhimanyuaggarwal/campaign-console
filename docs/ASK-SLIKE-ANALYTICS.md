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
- Freshness: whatever the pipeline allows; the console labels every number with its "as of".

## 3. The live filter — please confirm

Every live number quoted in `OVERLAYS-ON-LIVE-GAP-ANALYSIS.md` §2 used the Slike dataset with content
type = live. Product cannot vouch for that filter. Please confirm, or correct, what identifies a live
session (`ctype`, a stream flag, something else) and whether loop lives, Special Live events and FAST
channels are all inside it. Until then those numbers stay inside this repo.

## 4. For capacity, later

To say "how many we can sell" honestly the console needs, per property per platform per day:
**sessions that reached second N of playback** (N = the campaign's first showing, 30 s by default),
split by viewing kind (Special Live event · loop live · FAST channel) — **not** by event: events enter
the catalogue minutes before they air, so capacity is a property's history, never an event's. Counted,
over a window the console will state (30 days proposed). A property with no history says "no history
yet" rather than a number.

## 5. On-demand, later

On-demand is bought per property, like live (product, 1 Nov). When the console sells it: the same
events on on-demand playback with `content_type = vod`, and for capacity the same count — on-demand
sessions reaching second N, per property per platform per day.
