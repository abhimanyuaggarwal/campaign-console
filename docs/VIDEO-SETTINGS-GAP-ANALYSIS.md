# Video settings on live — why the Schedule card says only "Pre-roll", what a mature platform lets you set, the settings per creative type, and where validation belongs

*9 Dec 2026. A senior-platform-PM read of the console's video spot against the way mature video ad
platforms configure a video line, prompted by the review question "why is there only pre-roll in the
schedule and no configuration available?". Everything marked built was checked in the code
(`api/formats.js`, `api/serve.js`, `api/store.js`, `api/validate.js`, `web/js/run.js`,
`web/js/builder-creative.js`). Read with `docs/CREATIVE-INTAKE.md` (the 30 Nov intake study) and
`docs/SCOPE-REVIEW.md`. Nothing here is built; it is the case for what to build and what to leave.*

Legend in the tables: **●** built · **◐** partly · **○** not built · **—** does not apply.

## Built on 9 Dec 2026 (after the walkthrough's calls)

The calls on the Creative Settings Walkthrough artifact were taken and built the same day: **V1**
skippable as a campaign setting (`skip_after_s` 0 │ 5, house default not skippable, `skipoffset` in the
VAST); **V4** mid-roll and post-roll **only on the stream's own markers** (`midroll` · `postroll` dials,
`/v2/serve/midroll` and `/v2/serve/postroll` lines wired per surface, post-roll refused off Special Live);
**V8** the codec is a note, not a refusal (HEVC / ProRes pass `warn: true`, Slike re-encodes; unnamed
codecs still refused); the ticker's typed line is **drawn into a strip by the console** at upload (Type a
ticker); the crawl-speed measurement is asked of the player team; the Pre-roll card became **Breaks**;
the README seat table is fixed. Kept as decided: the 30 s ceiling house-wide (V5), no companion banner
(reaffirmed), no per-viewer cap (V2 stays scoped). The rest of this page is the analysis as written.

## The short of it

1. **The card is thin because a spot has no clock of its own.** The three dials of the Schedule
   (First at · On screen · Repeats every) say when an overlay appears over a picture that keeps
   playing. A pre-roll has a natural start — the viewer's join — so none of them applies, and the
   editor swaps the section for two facts. That is correct as far as it goes. It is not enough,
   because a video line on every mature platform carries **four decisions the console never asks**:
   can it be skipped and after how long, how often one viewer meets it, which break moment it takes
   (pre · mid · post, and its seat in the pod), and what it is sold as (impressions or completed
   views). Two of the four are sale terms ad-ops writes on an IO today.
2. **"Skippable — set on the player's pre-roll break" is a pointer, not a fact.** Ad-ops cannot act on
   it, the Player Console has not told us what the break is set to (ask 3 in `ASK-PLAYER-TEAM.md`,
   unanswered), and the VAST we send carries no `skipoffset` either way. Skippability is sold and
   priced; it belongs on the campaign, with the player's break as the ceiling.
3. **"Once per session" on live means "on every join".** A viewer who backgrounds the app, reconnects,
   or opens a second stream meets it again, and nothing caps how often across a day. The 1 Nov "no
   per-session cap" call was made for overlays; a film with sound is the format advertisers cap first.
4. **Validation belongs where the fact is decided, not only at upload.** Intake should refuse what the
   file *is* and cannot stop being (shape, sound, a length no break on the platform can take). Booking
   should judge the fit of file × placement × campaign (length against the break it will run in,
   non-skippable against length, offer against flight). The 30-second cap is a placement policy, not a
   file fact: keep refusing at upload today, because no surface takes more, but move the number to the
   placement so one source answers both edges. And loosen the one upload check that refuses what Slike
   can repair — the codec.

## 1. Why the Schedule card reads "Pre-roll" with two facts

What is built, and why:

| | Overlay (L-band · banner · ticker) | Video spot |
|---|---|---|
| The moment | Over the playing picture, on a schedule the campaign sets | The player's pre-roll break, when a viewer joins |
| The Schedule section | First at · On screen · Repeats every · Motion · On cue · Position, with a 30-minute view (`run.js`) | `exposure` is `null` for a spot (`EXPOSURE` has no `spot` entry), so the editor draws **Pre-roll** with two fixed lines and the campaign page draws no Schedule card at all; the terms say `Pre-roll · once per session` |
| Why one moment | — | 30 Nov call: mid-roll on live needs break markers; post-roll "does not exist on a stream that never ends" — pre-roll is the one moment |
| Skipping | — | "The break's setting in the Player Console, never the file's" (README, ask 3). The VAST carries no `skipoffset` |
| How often | One on screen at a time, never over an ad break, one creative per showing — rules, not knobs | Once per pre-roll ask; nothing across asks |

The reasoning holds for the three dials. It does not hold for the card, which states two generic facts
about the format where every other card on the page states this campaign's facts. The honest version of
the same card, with nothing new built underneath, is already better:

| Fact | Today | Could say now, from what the record holds |
|---|---|---|
| Plays | Once per session, with sound | **On every join, before the stream** — with sound |
| Length | — | **20 s** (one creative) · **15 – 30 s** (several) — from the files |
| Skippable | Set on the player's pre-roll break | **Not known yet — asked of the player team** (greyed), per surface once answered |
| Website | — | the tap-through, when given |
| Pixels | — | `Impression · Complete · Click` — the agency's events on file |

## 2. What a mature platform lets you set on a video line

The reference is the publisher side (Ad Manager, FreeWheel) with the buy side (DV360 / Campaign Manager,
YouTube's format conventions) and broadcast practice where it bears. Grouped by the question each
setting answers, with where it sits there and what the console has.

| Question | On mature platforms | Where it sits | Console today |
|---|---|---|---|
| **Which moment** | Pre-roll · mid-roll · post-roll as targeting on the line; on live, mid-roll breaks come from SCTE-35 cue markers in the stream or a manual "go to break" from the gallery | Line item | Pre-roll only ● · mid ○ · post ○ — though **Special Live events do end**, so post-roll exists there |
| **Which seat** | Pod position: first · last · any; position-in-pod; the publisher's ad rule sets ads-per-pod and max pod length | Line item (seat) · ad rule (pod) | One spot per break — a rule ● · pod ○ |
| **Skippable** | Skippable after N s (5 s is the convention) or non-skippable (up to 15 s, longer in some markets); carried in VAST as `skipoffset`; priced differently | Creative / ad rule; VAST | ○ — the player's break; nothing sent |
| **How often one viewer meets it** | Frequency caps per viewer: N per hour · day · week · month · lifetime, several per line; on pre-roll also "once per content view" | Line item | ○ — once per ask; 1 Nov call "no per-session cap" (made for overlays) |
| **Length** | Fixed cuts (6 · 15 · 20 · 30) or any up to the break's max; duration targeting so a 30 s never lands in a 15 s break | Creative · ad rule | Any 5 – 30 s ● (user call) · the break's own max ○ |
| **What it is sold as** | Impressions · viewable impressions · completed views (CPCV) · clicks | Line item goal | Impressions or exclusive ● · completes are counted but cannot be a goal ○ |
| **Pacing** | Evenly · front-loaded · as fast as possible; priority tiers (sponsorship · standard · house) | Line item | Even by construction — contested turns shared by what each is still owed per day left; not a knob ● (a deliberate call) |
| **Which creative** | Even · weighted · optimised · sequential; creative sets (roadblock) | Line item | Even · Weighted · Sequential ● · carousel refused for a spot ● |
| **Keeping rivals apart** | Competitive exclusion labels (brand / industry) across a pod and a session; same-ad separation | Line item + ad rule | ○ — exclusive = no other ad in the session ●; non-exclusive rivals may meet in one session (pre-roll, then an overlay) |
| **Click and companions** | Click-through; companion display beside the player; CTV has no click, QR instead | Creative | Website ● · companion out (decided) · CTV measured, not sold |
| **Agency measurement** | Impression · quartile · click pixels; OMID verification scripts (IAS, DV, MOAT) through the player SDK; viewability | Creative | Pixels on every event ● · OMID ○ · viewability ○ |
| **Policy and quality** | −24 LKFS loudness, no slates / bars / countdown, abrupt endings refused, min bitrate, category and brand on the creative | Intake + review | Loudness measured and shown, Slike evens it ● · slates / black frames ○ (preview only) · category ○ |

The pattern to take from it: a mature platform keeps the **file** thin (anything it can transcode is
taken) and the **line** rich (every commercial term is a setting with a default). The console has the
file side nearly complete and the line side, for video, nearly empty.

## 3. The settings, per creative type

### A. The file — checked at upload (`api/formats.js check`)

| Check | L-band | Banner | Ticker (strip) | Video spot |
|---|---|---|---|---|
| File type | PNG · JPG · GIF · MP4 ● | same ● | PNG · JPG ● (GIF refused by name) | MP4 · MOV ● |
| Size cap | 350 KB · 2 MB · 6 MB by kind ● | same ● | 350 KB ● | 500 MB ● |
| Shape | 16:9, 1280 wide or more ● | 1920×320 · 1280×214 · 728×90 exact ● | 120 px tall, 1920 – 7680 wide ● | 16:9, 1280 wide or more ● |
| Length | a clip ≤ 15 s, loops to fill the hold ● | ≤ 15 s ● | one pass = width ÷ 200 px/s, arithmetic ● | 5 – 30 s, half a second of slack ● |
| Codec | MP4 taken, codec not read ○ | ○ | — | H.264 only ● — HEVC · ProRes · VP9 refused (open item O5) |
| Frame rate | ○ | ○ | — | 23.976 · 24 · 25 · 29.97 · 30, constant ● |
| Sound | not checked; plays muted ◐ | ◐ | — | required and not silent ● · loudness measured (BS.1770) and shown ● |
| Colour | RGB; CMYK refused ● | ● | ● | ○ — colour space / HDR not read |
| Duplicate | named by hash, never refused ● | ● | ● | ● |
| Poster frame | captured ● | ● | — | ● |
| Safe-area template | SVG ● | ● | ● | SVG (action-safe · title-safe · the controls strip) ● |
| Head / tail black, slate, 4:3 inside 16:9, burnt-in text | ○ | ○ | ○ | ○ — a person's preview is the only check |

### B. The record — what a creative carries (`API-SPEC.md` creatives)

| Field | Overlays | Video spot |
|---|---|---|
| Name · advertiser | ● | ● |
| Language · labels · notes · offer ends | ● | ● |
| Website (tap / click-through) | ● where a tap works — ask 5 open | ● `ClickThrough` |
| Agency pixels | impression only ● (user call) | every event ● |
| Versions · Replace · archive, never delete | ● | ● (a new file waits beside the one on air) |
| Companion | — | out (decided) |
| Verification scripts (OMID) | ○ | ○ |
| Category · brand (for separation) | ○ | ○ |

### C. On the campaign — the moment

| Setting | Overlays | Video spot |
|---|---|---|
| Slot | out-stream ● | pre-roll ● |
| Position on screen | the player's layout, a fact (L 50 · bottom · top) ● | — the whole picture |
| Pre · mid · post | — | pre ● · mid ○ (needs break markers) · post ○ (exists on Special Live) |
| Seat in the pod · ads per break | — | one spot per break — a rule ● · pod ○ |
| On cue (Show now) | ● | ○ — a break on cue would be a mid-roll |

### D. On the campaign — when, how often, how long

| Setting | Overlays | Video spot |
|---|---|---|
| First at · On screen · Repeats every | ● | — |
| Motion (ticker) · Each for (carousel) | ● | — |
| Skippable · skip after | — | ○ |
| How often one viewer meets it (per day · week) | ○ (1 Nov call) | ○ |
| Within a session | one at a time, never over a break — rules ● | once per join — the player's, not a setting ● |
| Length | the hold ● | from the file; no fixed cuts ● (user call) · the break's max per surface ○ |
| Flight · days · daypart · geo | ● | ● |
| Pacing | owed-per-day share, not a knob ● | ● |
| Sold as | impressions · exclusive ● | impressions · exclusive ● · completed views ○ |

### E. Which creative plays

| Setting | Overlays | Video spot |
|---|---|---|
| Rotation | Even · Weighted · Sequential · Carousel ● | Even · Weighted · Sequential ● (carousel refused by name ●) |
| Weight, typed on the row | ● | ● |
| Per-creative limits: properties · screens · dates | ● | ● |
| Per-creative daypart · language by property | ○ (left out) | ○ |
| Competitive separation | ○ (left out) | ○ |

### F. What is counted

| | Overlays | Video spot |
|---|---|---|
| Showings (Slike) | ● | ● |
| Completes · quartiles | — | completes counted ● · quartiles by the agency's pixels ● |
| Taps · clicks | ● | ● |
| Viewability · OMID | ○ | ○ |
| As-run log | ○ (scope review) | ○ |

## 4. The gaps, ranked

| # | Gap | Why it matters | Size | Owner |
|---|---|---|---|---|
| **V1** | **Skippable is a sale term with no setting.** A 30 s non-skippable and a 30 s skippable-after-5 are different products at different prices; today both are "set on the player's break", which nobody has told us | Ad-ops cannot write the IO's term into the record; the player may skip a spot that was sold unskippable | One choice on the campaign (`Not skippable` · `Skippable after 5 s`), `skipoffset` in the VAST, the player's break as the ceiling; a non-skippable over 20 s warns | Console; player answers ask 3 |
| **V2** | **No frequency per viewer.** "Once per session" is once per join; a loyal reader joining a match five times meets the same film five times, with sound | The first thing an advertiser asks of a video buy, and the first complaint a viewer makes | Needs a viewer id from the player (device id in apps, a first-party id on web) on the pre-roll ask; then `N a day` on the campaign, enforced at serve. Until then say "on every join" honestly | Player team (the id) · console |
| **V3** | **The Pre-roll card states the format, not the campaign.** No length, no sound, no website, no pixels, and a skippable line that points elsewhere | A reviewer reads "no configuration"; ad-ops has nothing to check against the IO | Re-cut the card to this campaign's facts (§1) — console only, no new data | Console |
| **V4** | **Mid-roll on Special Live by cue, and post-roll on events.** "Post-roll does not exist" is true of FAST and loops, not of an event with an end; and the moment trigger built for overlays (`Show now`) is exactly how a gallery calls a break at a timeout | Live sport sells its breaks on the stoppages; pre-roll alone leaves the valuable minutes to the overlays | A break on cue is the overlay cue with a spot in it; the player must take a break on our cue (or on SCTE-35). A scope call, not a small one | User (scope) · player team |
| **V5** | **The break's own ceiling is unknown.** The console's 30 s is house-wide; a surface's pre-roll break may be set to 15 s, or 60 s | A 30 s spot booked on a 15 s break is cut or refused by the player, and the console never knew | The player says max length per surface (one more fact in ask 3); booking checks length against the surfaces it will run on | Player team · console |
| **V6** | **Rivals can meet in one session.** Exclusive is handled; two non-exclusive rivals may land as pre-roll then overlay | An agency clause ("no competing brand in the same session") the console cannot honour or refuse by name | Deferred on purpose for overlays; name it as a non-goal on the deal, or carry brand/category and separate at serve (needs the session's history) | User (call) |
| **V7** | **Completed views cannot be a goal.** Completes are counted (UAT S1) but a spot is sold on impressions only | Video is routinely bought CPCV | A goal type on the campaign; pacing by completes | Console |
| **V8** | **Intake refuses what Slike can repair.** HEVC / ProRes / VP9 masters are refused by codec though Slike's pipeline transcodes every video it publishes | Agencies send ProRes masters; the refusal starts an email thread the platform did not need | Warn, not refuse, once Slike confirms what it takes (O5) | Slike · console |
| **V9** | **No verification or viewability.** Agency pixels yes; OMID scripts no | Enterprise video buys (IAS / DV) ask for it in the IO | Phase 2, through the player SDK's OM support | Player team |
| **V10** | **Doc drift.** README's "the file is not the placement" table still says a video film can take any seat / first / last and pre / mid / post | Engineering reads a seat model that was never built | Fix the table to pre-roll, one spot a break | Console (docs) |

Left as decided, and worth re-stating rather than re-opening: no companion, no fixed cuts, pacing not
a knob, CTV measured never sold, no named events, one layout per format.

## 5. Where validation belongs

The question was whether to be "very fixated" on validation at upload — the 30 s cap in particular.
The principle: **a check sits where the fact it checks is decided**, and there are four such places,
not one.

| Edge | What is decided there | Check | Built |
|---|---|---|---|
| **Upload** | What the file *is*, and cannot stop being: container readable, 16:9 and wide enough, a constant frame rate, a sound track that is not silent, RGB, a length no break on the platform takes | Refuse by name, the number found beside the number needed | ● for spots and overlays |
| **Booking / edit** | The fit of file × placement × campaign: length against the break it will run in, non-skippable against length, the offer's end against the flight, a creative's limits against the targeting, the advertiser | Refuse what can never air; warn what will air badly | ◐ — advertiser, limits, offer, format ●; length vs break ○ (V5); skippable vs length ○ (V1) |
| **Slike's answer** | The copies a player will be handed | Renditions present, https or our own path | ● |
| **Serve** | Is it still `ready`, on a wired surface, inside its window | Never answer what cannot show | ● |
| **Over time** | A spec that changes under a file | Status re-derived → `needs fix` | ● |

Against that, three calls:

- **Keep the refusal at upload for the 30 s cap, but move the number.** A 45 s file has nowhere to run on
  this platform, so refusing it at upload is right — a library of unplayable assets helps nobody. But the
  cap is a *placement* policy (a viewer's tolerance at a join), not a file fact, so it should live on the
  pre-roll placement, read by the upload check ("the pre-roll break takes 5 – 30 s") and by the booking
  check against the surface's own ceiling (V5). One number, two edges, and it changes once when the
  player's answer comes.
- **Refuse what nobody downstream can repair; measure and warn what Slike repairs.** Shape, silence, and
  length are not repairable. Codec, container, bitrate and loudness are — Slike transcodes and evens.
  The console already does this for loudness (measured, shown, never refused). It should do the same for
  the codec once Slike says what it takes (V8). That is the one upload check I would loosen.
- **Add the checks a person cannot be asked to make by eye, and show what they can.** Not refusals —
  facts on the upload row: a black or near-black first and last frame (a slate or a fade left in), a 4:3
  picture pillar-boxed inside a 16:9 file (passes the shape check, airs with bars), and the first / last
  frame as thumbnails so the uploader sees an abrupt ending before the client does. These are the checks
  Amazon's and FreeWheel's reviewers make by hand; a thumbnail pair gets most of the value for nothing.

What not to do: a second review step. Decision 2 (saving is the approval) stands; these are facts on the
row, not a gate.

## 6. The order I would run it in

1. **Console only, now:** re-cut the Pre-roll card to the campaign's facts (V3); fix the README table
   (V10); put the length cap on the placement and read it from there (first half of V5).
2. **Decide, then build small:** skippable as a campaign setting with `skipoffset` (V1) — one choice,
   two values, one line in the VAST; completed views as a goal type (V7).
3. **Ask the player team, in one note:** the break's skip setting and max length per surface (ask 3,
   V1 + V5); what id a pre-roll ask can carry for a per-viewer cap (V2); whether the player takes a break
   on our cue, and whether Special Live carries SCTE-35 (V4). The codec question goes to Slike (V8).
4. **Defer and say so:** competitive separation (V6), OMID and viewability (V9).

## 7. The calls that are yours

1. Skippable: a term on the campaign (sold), or the player's break (one setting for everything)?
2. A per-viewer frequency cap on spots in phase 1, if the player can carry an id — or stay with "on every
   join" until overlays get one too?
3. Mid-roll on Special Live by cue (a break at a stoppage), and post-roll on events — in scope for the
   next cut, or parked with named events?
4. Completed views as a goal type, or impressions only until Slike's completes are counted in production?
5. Non-H.264 masters: refuse until Slike confirms, or take them now and let `needs fix` catch a failure?
