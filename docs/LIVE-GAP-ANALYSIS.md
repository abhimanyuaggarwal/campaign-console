# Campaign Console × live streams — gap analysis and rescope

**Date** 28 Sep 2026 · **For** product, ad ops and the player team · **Status** proposal, for review
**Written against** Campaign Console (this repo, 62 cases green after today's revive + restyle) · Player Console
(`panel/`, 220 cases, branch `Ui/UX_Changes`) · Slike analytics (Pulse, 28 Aug – 27 Sep 2026).
**Superseded in phase order (27 Oct 2026)** by `OVERLAYS-ON-LIVE-GAP-ANALYSIS.md`: the initial use case
is L-bands and tickers on live streams, so overlays are phase 1 and video pre-roll phase 2. §1–§5 and
§8 below still stand; §6–§7 read through the newer document.

The question this document answers: **what has to be true for a deal booked in the Campaign Console to
play in a real live stream and be counted honestly — and what of the console's present scope stands in
the way.** It reads the Campaign Console from the Player Console's side, because the Player Console is the
only thing that already reaches a real player.

Every number below is counted. Where a number is a first read of an analytics feed, it says so.

---

## 1. Where the two consoles stand

| | Campaign Console (was "StreamAds v2 — direct") | Player Console (`panel/`) |
|---|---|---|
| Job | A direct partner buys impressions or exclusivity on our live inventory, with targeting; creatives are checked and hosted; delivery is reported | How a publisher's video player asks for ads: integrations (property × platform), ad setups (placements, breaks, ladders), templates; nothing serves until published |
| Reaches a player? | **No.** Nothing it books is served anywhere. Delivery facts are simulated (deterministic, seeded) | **Yes, by contract.** `GET /panel/live/:apiKey` is the player's JSON; the wire boundary speaks the player's legacy keys |
| Inventory | Invented: 9 properties, 3 viewing buckets (FAST Streams · Special Live · Live Streams), 4 channels, 22 events, 5 loops, dayparts, day pattern | Real shape: TOI · ET · NBT integrations per platform, GAM ad-unit directory (mocked), placements per surface |
| Formats sold | Three, all drawn over the picture: L-band · Banner · Ticker. Video film in a break and the full-screen still (pause, end card) are in the README's decisions but were never built | What the player renders: IMA video (pre/mid/post-roll), GPT display in fixed slots, CAN video by URL, out-stream banners |
| The "direct" idea | The whole product | One tier per break: **the one sold deal a break tries before its primary** (`slot.direct = { rungs:[one] }`, 1 Sep) |
| Decisioning | Availability at booking (clash, capacity, fit card); turn-taking between sharers is *simulated* | None. The player walks a ladder; GAM decides inside its tag |
| Counting | Simulated fact rows → reports | None. Ad funnel is counted by the player's beacons into Slike analytics |
| Identity | None (one fixed `x-user`) | A front door and a session; nothing authenticates |
| Persistence | In memory | In memory |

The decision both products already recorded (Player Console decision records, 13–14 Aug, Q7): *"Does
StreamAds emit tags for booked direct deals? **Yes** — small build, and it's what stops an operator
deleting a sold line."* And the same record parked everything beyond that: *"Everything more ambitious —
first-look, enforced exclusivity, our own decisioning — is SSAI territory … Livestreams on publisher
players bring it back into range, but it is a separate scoping session."* This is that session.

## 2. The live system, counted

Slike is the player and the ad funnel on every property. The live-stream catalogue comes from `cleo`
(the live-stream origin in the content catalogue); the ad funnel is per session, per position.

**Live content, last 30 days (catalogue, `origin = cleo`)**

| | |
|---|---|
| Live streams published | 1,109 |
| Hours of live content | 17,566 |

**Live sessions and the pre-roll funnel, 28 Aug – 27 Sep 2026** (`video_play_sessions`, filter
`ctype = live` — a first read; confirm the filter with the Slike data team before quoting it outside)

| Platform | Plays | Pre-roll opportunities | Ad starts | Completes | Unfilled | Unfilled share |
|---|---:|---:|---:|---:|---:|---:|
| Web | 20,82,390 | 13,23,738 | 10,36,856 | 7,22,879 | 2,86,880 | 22% |
| Mobile web | 25,32,066 | 8,78,641 | 5,00,077 | 3,05,240 | 3,78,564 | 43% |
| Android app | 12,13,732 | 18,83,194 | 1,59,222 | 67,774 | 17,09,720 | 91% |
| iOS app | 3,91,351 | 7,29,190 | 1,50,866 | 54,398 | 5,42,973 | 74% |
| Google AMP | 65,663 | 1,152 | 745 | 344 | 407 | 35% |
| Connected TV | 0 | 0 | 0 | 0 | 0 | — |
| **All** | **62,85,202** | **48,15,915** | **18,47,766** | **11,50,635** | **29,18,544** | **61%** |

Mid-roll on live: **0 requests on every platform.** Post-roll on live: not read separately.

What this says, in seller words:

- **Live is already a pre-roll business on the existing player.** Sixty-three lakh live plays a month
  reach the player, and the player already asks for a pre-roll on forty-eight lakh of them.
- **Six in ten of those asks go unfilled**, and on the apps nine in ten. Unfilled is not "sold to
  someone else"; it is a break that happened with nothing in it. That is the inventory a direct deal
  fills first, before any exclusivity or first-look argument.
- **There is no mid-roll on live today** because the player has no cue for one: a live stream has no
  fixed duration to hang cue points on, and no break marker reaches the player. Mid-roll on live is
  the SSAI question (§6, phase 3), not a console question.
- **Connected TV carries nothing**, so "Screens: web, app and connected TV" in the console's model is,
  for live, two of three.

## 3. How a booked deal reaches a viewer — the seam

Today there is no path. The shortest honest one runs through the Player Console's `direct` tier, which
was built for exactly this and is fed by nobody:

```
  Campaign Console                          Player Console                     the player (Slike)
  ─────────────                          ──────────────                     ──────────────────
  deal → campaign → creative (ready)     ad setup · placement · pre-roll    GET /panel/live/:apiKey
        │                                     │                                    │
        │  1. one request URL per campaign    │  2. ops place it on the break's    │  3. the player tries
        │     (a VAST endpoint the console    │     DIRECT rung as a CAN unit,     │     direct first, then
        │     answers itself)                 │     labelled "Sold · <deal>"       │     primary, then the fall
        │                                     │                                    │
        ▼                                     ▼                                    ▼
  /v2/serve/:campaign ──── VAST ──────────────────────────────────────────── ad request from a live session
        ▲                                                                          │
        │  5. counted delivery: impression · quartiles · complete                  │
        └──────────────────── 4. beacons (VAST tracking URLs the console issued) ◄─┘
```

Five pieces, and the two consoles already own the two ends:

1. **The Campaign Console answers a request.** A campaign gets a URL. When the player asks it, the
   console decides — is this session inside the campaign's targeting (property, viewing bucket,
   daypart, day, country from the request), is the campaign live, is it under its goal, whose turn is
   it if two campaigns share the zone — and answers a VAST document naming the hosted creative and the
   console's own tracking URLs, or an empty VAST so the player falls through to its primary.
2. **The Player Console carries it as a sold line.** The `direct` rung of the live surface's pre-roll
   points at that URL (provider `can`, since it is a URL). The line is labelled with the deal it belongs
   to, and reordering or deleting it is refused by name — the small build already agreed in August.
3. **The player does what it does today.** `direct` is tried before the primary on every break. No
   player change.
4. **Beacons come back to the console.** Impression, quartiles, complete — the tracking URLs the
   console put into the VAST. This is the count.
5. **Reporting reads real facts.** The fact store gains a second source beside the simulated one and
   never blends them; the fit card's run-rate becomes counted delivery of real zones.

Everything else in the console (booking, availability, clash, capacity, creatives, reporting) keeps
its shape. The gap is a serving path and a counting path, not a new product.

## 4. Pending scope, read from the Player Console's side

"Pending" here means: what the Campaign Console must gain (or shed) for §3 to be true on real traffic.
Severity: ● blocks the first rupee · ◐ blocks the promise the console already makes · ○ later.

| # | Area | Campaign Console today | What the seam needs | Sev. |
|---|---|---|---|---|
| P1 | **Serving** | No decision endpoint. Nothing it books is ever asked for | `GET /v2/serve/:campaignId` answering VAST (inline linear, one MediaFile, tracking URLs) or an empty VAST; deadline-bound (the player's `tagTimeoutMs`, 1.5 s by default) | ● |
| P2 | **Counting** | Facts are seeded per campaign by a deterministic RNG | A beacon endpoint writing fact rows (impression at start, quartiles, complete) with the request's property/platform/country; the simulated source stays for the mock world and is never mixed in | ● |
| P3 | **Creative for in-stream** | Video is an *overlay* clip: MP4 H.264, **muted, ≤ 15 s, ≤ 6 MB**, loops to fill a hold | An in-stream video ad has sound, runs 10/15/20/30 s once, and must be served in the player's bitrate ladder. New checks, a transcode step, a poster still. "Video film" appears only in the README's 4 Aug decisions; no such format exists in the code | ● |
| P4 | **Inventory is invented** | Fixtures under `api/mock/` | A live adapter: properties and platforms from the Player Console's integrations (one key per property × platform), live events and loops from the Slike catalogue (`cleo`), FAST channels from the FAST schedule. Ids stay stable across resets, as the mock does today | ● |
| P5 | **Placement status** | A campaign is `live` the moment it is booked, whether or not anything can serve it | A campaign knows on which surfaces its line is placed and published ("placed on 3 of 5 live surfaces of Times of India"); `live` with no placement reads as `no placement`, the way `no creative` does | ◐ |
| P6 | **Capacity** | Supply = what the zone has carried, from simulated facts; "no history" says so | Supply from counted opportunities: Slike's pre-roll opportunities per property × platform × day are a real, labelled ceiling ("48 lakh asks counted last 30 days"), and unfilled is the honest free number | ◐ |
| P7 | **Sharing and turn-taking** | Decided inside the simulation ("furthest behind goes first") | Decided at request time in P1, with the same rule, over counted delivery | ◐ |
| P8 | **Frequency** | Not modelled | Per-session cap in P1 (a live session sees the same film at most N times); the request carries no viewer identity, only a session id | ◐ |
| P9 | **Identity and roles** | One fixed user, no sign-in | The Player Console's front door and session, shared; roles come with it | ◐ |
| P10 | **Persistence** | In memory | A database behind `store.js` (same gap as the Player Console's §11) | ◐ |
| P11 | **Overlays (L-band, band, pause, end card, ticker)** | Fully built: intake, checks, previews, exposure schedule | **No renderer in the player.** Slike renders IMA/GPT/CAN units and out-stream banners in fixed slots; it does not draw a hosted PNG over the picture, cut an L-band window, or hold a card on pause | ○ |
| P12 | **Mid-roll on live** | Targetable, sellable (break seat, which break) | No cue reaches the player on live (0 mid-roll requests). Needs markers + SSAI, the four parked decisions | ○ |
| P13 | **FAST carrier share** | FAST channels are targetable inventory | Per channel: is the break ours or the carrier's; refuse exclusivity where it is not ours (already written up 5 Aug, not built) | ○ |
| P14 | **Connected TV** | A sellable screen in the model | Zero live sessions; leave it measured-only until it carries traffic | ○ |

## 5. Where the two consoles conflict

These are not gaps to fill but places where the two products say different things, and one of them
has to give.

| # | The conflict | Campaign Console says | Player Console says | Resolution |
|---|---|---|---|---|
| C1 | **One deal per break vs sharing** | Two non-exclusive campaigns may always share a zone; the split follows the goals | A break carries **ONE** direct deal, uncapped, tried first | The direct rung points at the **console**, not at a campaign: one URL per surface × break, and the console decides which campaign answers. Sharing lives in P1/P7. The "one deal" rule holds on the wire and the console's rule holds in the answer |
| C2 | **Screens are measured, never sold** vs **configuration is per platform** | Platform is a reporting dimension; there is no way to buy it | Every integration IS a property × platform; a line placed on the Android integration serves Android only | Keep the principle at booking: a campaign targets a property, and placement means *every* live surface of that property. The console shows placement coverage (P5) and refuses to call a campaign fully placed while a live surface of its property has no line |
| C3 | **Exclusivity owns the zone, every format** | A holder blocks everyone; enforced at booking | Nothing in the ladder knows about exclusivity; GAM fills the primary regardless | Phase 1 exclusivity is exclusivity **among direct deals**, and the copy must say so ("exclusive among direct deals; the open market still fills what we do not"). Zone-wide exclusivity on the whole break needs the primary switched off on those surfaces for the flight — an ops act the console can name but not perform |
| C4 | **Formats** | Three formats, all overlays (L-band, Banner, Ticker) — so nothing built today can air on the player | Video and display units only | Phase 1 sells **video film** only. Overlays stay bookable as drafts? No — a format the player cannot render must grey out with the reason (principle 5), not sit in the tiles as if it could air. Rescope: phase 1 adds video film as a new format; the three overlay formats grey out until a player renderer exists (P11) |
| C5 | **Video creative rules** | Muted, ≤ 15 s, loops | An in-stream ad is a film with sound at a fixed length | P3. The overlay video rules are right for overlays and wrong for in-stream; they are format-specific checks already, so this is a new format's checks, not a change to the old ones |
| C6 | **Status vocabulary** | `draft · live · no creative · paused · complete` | `Unpublished · On air · Off air · Changes not on air` | Different objects, different words — keep both. Add `no placement` (P5) beside `no creative` so a booked campaign that nobody placed does not read as delivering |
| C7 | **Language** | Seller-facing, no engineering words | Ops-facing; the record notes it *"inverts the StreamAds language rule"* | Fine across two rooms. The one shared object must have one name in both: the Player Console calls it a **sold line**; the Campaign Console calls it the campaign's **line**. "Tag", "VAST" and "CAN" never appear in the Campaign Console |
| C8 | **The word "direct"** | The product's name until 28 Sep | The tier a break tries first | Renamed **Campaign Console** (29 Sep) so "direct" means one thing, the tier, and so the name still holds when indirect campaigns arrive (C11) |
| C11 | **Indirect ads** (29 Sep, user call) | This console will hold indirect campaigns as well as direct deals | Ad setups already own every indirect wire: GAM units, the waterfall, header bidding, templates | Split by job, not by demand type. This console holds the commercial record of an indirect campaign: programmatic deal, partner, deal ID, floor, flight, and what it delivered and earned. The Player Console keeps where and in what order it is asked. Neither edits the other's half, and nothing indirect grows a second ladder here |
| C9 | **Two shells** | Sidebar, teal accent, its own tokens | Header band, blue accent, the design system | Resolved today: the Campaign Console wears the Player Console's grammar (band, tabs, tokens, controls, dialog ladder). Component code stays per repo; a shared `console-base.css` is a later extraction, not a coupling to do now |
| C10 | **Counted vs configured numbers** | Every number counted or arithmetic | Every number counted or arithmetic | No conflict — the one principle both keep. It is why the seam must count beacons rather than trust "placed" |

## 6. Rescope — three phases, the first one small

**Phase 0 — done today.** Revived (server, 62 cases green), restyled to the Player Console's design
system, renamed Campaign Console, in its own git repository.

**Phase 1 — the first rupee on live: video pre-roll, direct deals, counted.**
Campaign Console: P1 serving · P2 counting · P3 in-stream video film · P4 inventory adapter · P5 placement
status · P6 counted capacity · P7 turn-taking at request time · P8 session frequency. Formats other than
video film grey out with their reason (C4). Player Console: `deals` as an ad provider word; a CAN unit
that points at the Campaign Console wears `Sold · <deal>` and refuses reorder/delete by name (Q7, August).
Player: no change. Out of phase 1: overlays, mid-roll, FAST carrier share, CTV, auth, persistence
(the last two are shared with the Player Console and land once for both).

**Phase 2 — overlays come back.** L-band, band, pause card, end card, ticker need the player to draw a
hosted still or clip over the picture. Decide with the player team: a Slike overlay renderer fed by
the same VAST (companion/non-linear), or nothing. Until then the console's overlay intake stays built
and greyed, not deleted — it is the part reviewers liked most and it is finished.

**Phase 3 — mid-roll and FAST.** Break markers + SSAI, the four parked decisions (buy or build the
stitcher · who conditions the ad · when an impression counts · what fills unsold seconds) and per-channel
carrier share. Nothing in phase 1 has to be undone for it: the decision endpoint that answers one
pre-roll answers a pod when a stitcher asks.

**Unchanged:** no identity or demographic targeting; screens measured, never sold; page display out;
counted or arithmetic, never invented.

**Widened 29 Sep:** indirect campaigns are now in scope for this console (the 3 Aug cut was direct
only). They are not in phase 1; where they stop and the Player Console starts is C11.

## 7. Decisions needed

1. **Phase 1 is video pre-roll on the existing player, direct deals only.** Overlays wait for a
   renderer. (Recommended: yes — it is where sixty per cent of live asks go unfilled today.)
2. **The direct rung points at the console, not at a campaign** (C1). One line per surface × break;
   the console decides which campaign answers. (Recommended: yes — anything else re-implements sharing
   in ad ops' hands.)
3. **Exclusivity in phase 1 means exclusive among direct deals**, said in those words on the fit card
   and the review (C3). Zone-wide exclusivity is an ops act on the primary. (Recommended: yes.)
4. **Where live events come from.** Import from the Slike catalogue (`cleo`) with the property from the
   integration, or keyed in by ad ops. (Recommended: import; an event nobody registered is inventory
   nobody can sell.)
5. **Who owns the beacon pipeline** — the console's own endpoint, or Slike's existing ad-funnel
   collection with the campaign id carried on the request. (Either counts; one has to be named.)
6. **One front door for both consoles**, the Player Console's, with roles (sales · ad ops · product).
7. **The name — settled 29 Sep: Campaign Console.** A campaign is what a seller makes here whether the
   demand is direct or indirect, and the Player Console already calls its direct tier "special
   campaigns". "Demand Console" was considered and dropped: the Player Console already uses "demand" for
   an ad setup. Nothing on the wire carries the name.
8. **Where indirect lives** (C11). Recommended: the commercial record here, the wiring in the Player
   Console. Indirect is not in phase 1; the decision is needed before its data model is drawn.

## 8. Rules that do not move

Carried unchanged from the Campaign Console's principles, and now read against real traffic:

- **Counted or arithmetic, never invented.** A placed line is not delivery; a beacon is.
- **Exclusivity owns the whole zone** — within what we control, and the copy says what that is.
- **Booking is control-plane and fails closed.** A campaign with no placement, no creative or no
  answer from availability does not read as live.
- **Screens are measured, never sold.** Placement coverage is the console's job, not a targeting knob.
- **Seller-facing language.** The seam's vocabulary on this side is *line · placed · on air on N
  surfaces · counted*; never tag, VAST, rung or CAN.
- **One control per concept.** The Player Console keeps its rooms; the Campaign Console keeps its
  booking. Neither grows a copy of the other.

## Appendix — what changed today (28 Sep 2026)

- **Revived.** `npm start` on :4100, `npm run test:api` 23/23, `npm test` 62/62.
- **Restyled to the Player Console's design system.** One dark band with the three rooms and the
  signed-in name; page heads with the room's own act; a sticky editor header on detail pages; the
  panel's tokens (blue accent, three inks, state pairs); dot-and-word status; search pill + filter
  pills above the table card; 620 / 860 sheet frames and the 440 confirm; the receipt toast. The
  stylesheet is split like the panel's: `web/css/01-base.css` (the house) then `02-screens.css`.
- **Renamed** to Deals Console on 28 Sep, then **Campaign Console** on 29 Sep (C8, C11): package, band,
  mark, docs. The HTTP prefix `/v2/…` stays as the wire until
  a real backend replaces the mock — renaming a prefix buys nothing a seller can see.
- **Its own repository.** `git` history preserved; remote to be created as `campaign-console`.
