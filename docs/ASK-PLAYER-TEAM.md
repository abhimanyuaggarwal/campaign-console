# What the Campaign Console needs from the Player Console and the Slike player

**Date** 1 Nov 2026 · **For** the player team and ad ops · **From** product (Campaign Console)
**Context** The Campaign Console books direct overlay campaigns — L-bands, banners, tickers — on live
streams. Phase 1 lands them on the **out-stream slot** of a live surface's ad setup, through one Special
line that points at the console. The console side is built and tested (`campaign-console/`, 76 cases);
this document is the other half. Decisions are the user's of 1 Nov 2026; the reasoning is in
`OVERLAYS-ON-LIVE-GAP-ANALYSIS.md` §9.

## 1. The slot — out-stream, over the playing picture

On a **live** surface, the out-stream slot's Special line may point at the Campaign Console. When it
does, the out-stream runs **over the playing picture on its schedule**, not only while nothing plays.

| Out-stream row today | For a Campaign Console line |
|---|---|
| Schedule (`0:30, 5:00, 10:00`) | Ignored — the console's answer carries the schedule (`first_at_s`, `hold_s`, `gap_s`) |
| Display duration | Ignored — `hold_s` from the answer |
| Repeats per show | Ignored — one showing per turn |
| Total Target Impressions | **Must not cap** a console campaign (no per-session cap in phase 1) |
| Hide during in-stream ads | **Yes, always** — and the player tells the console when an ad is on (§2) |
| Request timeout | Honoured as the player's wait. Please tell us the value a live setup will carry; the console answers in under a millisecond and reports `answered_in_ms` |
| Ad placement (display slot) | Ignored for a console line — the answer carries `layout` by your own key (`l_50` · `player_bottom` · `player_top`); the console shows the slot as a fact and never sells it (§4) |

Ask: one switch or marker on the Special line meaning *"this line is the Campaign Console"* so the
rows above read as facts rather than settings, and so ops cannot reorder, switch off or delete it
without a confirmation that names the campaigns on air behind it.

## 2. The request — six facts, one optional

`POST https://<campaign-console>/v2/serve` as JSON, or `GET` with a query string.

| Field | Values | Notes |
|---|---|---|
| `session_id` | the player's session id | No identity, ever |
| `property` | `toi`, `et`, `cb`, … | The console's property ids; the mapping from integration to property is ops' |
| `platform` | `web` (or `desktop`), `mweb`, `amp`, `android`, `ios` | CTV is not a surface |
| `country` | a country name as the console lists them | |
| `content_type` | `live` today; `vod` later | Anything but `live` is answered `none` by name |
| `ad_playing` | `true` / `false` | `true` → `none`; the player also hides the overlay the moment an ad starts |
| `live_kind` | `fast` · `special` · `loop` | **Needed in phase 1, unless `content_id` comes.** Live is bought by property and kind of viewing (nothing by name — events enter the catalogue minutes before they air), so a campaign bought on Special Live only cannot be matched to a session the console cannot place: it is skipped `NEEDS_LIVE_KIND`, never guessed. The catalogue entry the player is playing knows which kind it is |
| `content_id` (optional) | the stream's id in the Slike catalogue | Either this or `live_kind`: with it the console reads the kind from the catalogue. Needed for its own sake only the day the console sells one named stream — please keep it in reach |
| `showing` (asked of you, 8 Dec 2026) | `0`, `1`, `2` … — this session's count of overlay asks | **Please send it.** It is what moves a rotation along: Sequential gives the next creative each showing, Carousel starts where the viewer's last showing stopped. Without it a viewer meets one creative all session, and the answer carries a `hint` saying so. A count the player keeps — no identity |
| `cue_id` (8 Dec 2026) | the id from `GET /v2/cues/now` | Only when asking for a cue — see *Cues* below |

A request missing a fact is refused `422 REQUEST_INCOMPLETE` with the fields named. The player then
shows nothing — never a default.

## 3. The answer — one overlay or none

`overlay`: `format` (`lband` · `band` · `ticker`), `placement` (`around` · `over` · `crawl`), the
`layout` (`id` — your display-slot key — `name`, and the console's drawing of it as `geometry`), the
`creative` (`url`, `kind` still/gif/video, `poster`, `width`, `height`, `trackers[]`), the `exposure`
(`first_at_s`, `hold_s`, `gap_s`, and for a carousel `flip_s`), `exclusive_session`, `answered_in_ms`,
`rotation`, `trigger` (`timed` or `cue`) and — **a carousel only** (8 Dec 2026) — `carousel`: every
creative for this showing in order, each with `for_s` (the last takes what is left of the hold).

`none` with a `reason`: `AD_PLAYING` · `SURFACE_NOT_WIRED` · `NOTHING_BOOKED` · `CONTENT_TYPE_NOT_SOLD`
· `PROPERTY_UNKNOWN` · `PLATFORM_UNKNOWN` · `CONTENT_UNKNOWN`. Each is final for this request; ask again
at the next scheduled moment.

What the player does with it:

1. Shows it at `first_at_s` seconds after the viewer arrives (never over a break), holds `hold_s`
   seconds, removes it, asks again `gap_s` seconds after the first showing.
2. A clip loops to fill the hold; the poster is the fallback. A ticker strip crawls at the house speed
   (200 px/s on a 1920 frame, 40 px clear at the loop seam), right to left unless `direction` says `ltr`. **Typed text is not served** in phase 1.
3. Hides the overlay while any ad plays, and answers `ad_playing: true` meanwhile.
4. **`exclusive_session: true` → no other ad in this session** — no break fill, no out-stream banner —
   for the **whole session** (confirmed by product, 1 Nov). Hiding the overlay while an ad plays is the
   player's own rule and stays separate from this flag.
5. Reports each showing to Slike analytics (`ASK-SLIKE-ANALYTICS.md`), not to the console. **A carousel
   is one showing and one impression** — report the showing once, not once per turn.
6. **A carousel** (8 Dec 2026): within the one showing, draw each entry of `carousel` for its `for_s`, in
   order, swapping in place (no gap, no re-ask); `creative` is the first entry, for a player that cannot
   draw more than one yet.

### Cues — the moment trigger (8 Dec 2026)

Live ops can show a campaign at a moment it chooses (a wicket, a timeout), on top of its timed schedule.
While a live stream plays, the player polls `GET /v2/cues/now?property=…&live_kind=…` every `poll_s`
seconds (5): `{ cue: { id, campaign_id, until, hold_s } | null }`. On a cue it has not taken yet, and only
if no ad and no overlay is on screen, it asks `/v2/serve` with the usual facts plus `cue_id`; the answer
is the cue's overlay (`trigger: 'cue'`) or `none` with a reason (`CUE_OVER`, `CUE_NOT_HERE`,
`CUE_NOT_FOR_THIS_VIEWER`, `ZONE_HELD`, …). A cue is taken for its hold plus a 10-second pick-up window.
Its showing does not move the timed schedule.

## 4. The renderer — facts we need from you

- **Layouts are your display slots** (product, 1 Nov). The console shows `L-band 50`, `Player bottom`
  and `Player top` as facts with a clean preview of each, one slot drawn per format today (`l_50` for
  an L, `player_bottom` for a banner or a ticker), never as a thing a seller picks. Please confirm what
  `L-band 50` draws on web, mobile web, Android and iOS — the console draws the picture keeping 75 % ×
  75 % in the top-left, which is a drawing, not your number — and whether all four render it. Each
  new slot you build gets added to the console with its preview: tell us its geometry when you add one.
- **When a surface could draw more than one slot for a format**, which one wins — the line's Ad
  placement row, or the answer's `layout`? The console assumes the answer, and will show a per-surface
  fact the day ops can set one.
- **AMP.** Whether an overlay can be drawn over the player on an AMP page at all, and by which build.
- **Ticker crawl.** Whether a bitmap crawl is in reach for phase 1 on every surface, or a strip that
  sits still is the honest first step.
- **Crawl speed, measured (added 9 Dec 2026).** The console quotes a strip's pass as width ÷ 200 px/s on
  a 1920 frame ("one pass takes 12.8 s") and now draws typed lines into strips at that assumption. Please
  measure the real crawl on one web, one app and one CTV build and tell us the px/s per surface, so the
  seconds on the campaign are counted, not assumed — and whether the speed scales with the frame.
- The live surfaces in the Player Console today: which integrations are live players, so the console's
  seeded placements (six properties on five platforms; two on the web only) can be replaced by the real
  list.

## 5. What the console does not need

GAM line items (the console answers, GAM does not see these campaigns), a per-session cap, a beacon
endpoint on the console, any viewer identity.

## 6. The pre-roll line (added 30 Nov 2026)

Product decided on 30 Nov 2026 that **video spots with sound are bookable on live pre-roll now**, not
in a later phase. The console answers; your player plays what it answers through its ad library, the
same way it plays any pre-roll today.

1. **One more Special line, on the pre-roll break of each live surface**, pointing at
   `GET {console}/v2/serve/preroll?session_id=…&property=…&platform=…&country=…&content_type=live`
   (plus `content_id` or `live_kind` when you have it). Wired per surface, separately from the
   out-stream line: a surface can take overlays before it takes spots. Please say which surfaces get
   it first. Until then the console seeds TOI, ET, NBT, Cricbuzz and Times Now on every platform.
2. **The answer is VAST 4.2**: one inline linear ad, several progressive MP4 copies (made by Slike's
   pipeline), a click-through when the advertiser gave a website, and the agency's own impression,
   quartile and click pixels. **Always a 200** — an empty `<VAST version="4.2"/>` means "nothing from
   us": fall through to the next line as you would on any no-fill. The reason is in the
   `x-console-answer` header for debugging, never in the body.
3. **Skipping is the campaign's setting now (changed 9 Dec 2026)**, never the file's. The VAST carries
   `<Linear skipoffset="00:00:05.000">` when the campaign is skippable after 5 s and no `skipoffset` when
   it is not (the house default); the JSON answer says the same as `skip_after_s`. Please honour the
   offset as your ad library normally would, and tell us what the break does when the VAST carries none —
   the console assumes "not skippable", and a break that skips anyway would be selling a term we cannot
   keep.
6. **Two more lines, on the stream's own breaks (added 9 Dec 2026).** A **mid-roll** line pointing at
   `GET {console}/v2/serve/midroll?…`, asked only when the stream itself carries a break marker (SCTE-35
   or your equivalent) — the console never times a break — and a **post-roll** line pointing at
   `GET {console}/v2/serve/postroll?…`, asked when a Special Live event ends. Same facts as the pre-roll
   line, same VAST, same empty answer on no-fill. Each is wired per surface, separately: a surface can
   take pre-roll before it takes the others. Please say which surfaces carry markers today and which
   events end with a break. Until then the console seeds both lines on TOI, ET, Cricbuzz and Times Now.
4. **Exclusive.** An answer for an exclusivity campaign is one whose advertiser holds the zone; the
   console never answers a rival there. If an exclusive overlay holds the session, it is the same
   advertiser's or nobody's.
5. **Where a tap works.** Overlays now carry `click_url` (the advertiser's website, when given) on the
   out-stream answer. Please say on which platforms a tap on an overlay can open it in a new tab while
   the stream keeps playing — web and mobile web surely; AMP and the apps are yours to say.
