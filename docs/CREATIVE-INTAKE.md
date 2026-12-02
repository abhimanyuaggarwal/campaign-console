# Creative intake — what mature platforms do, what we decided, what is built

*30 Nov 2026. A study of how mature ad platforms take creatives in, the user's answers to the
questions it raised, and what the console now does. Read with `docs/OVERLAYS-ON-LIVE-GAP-ANALYSIS.md`
(the overlay phase-1 calls) — this document pulls the video pre-roll it parked as phase 2 into phase 1.*

> **1 Dec 2026 — the approval step is gone (decision 2).** The 30 Nov answers below took approval to be
> a hand-over between people. Later that day the user said ad-ops is the only user of the console, so the
> uploader is the approver and **saving is the approval**. Creative statuses are now `processing` ·
> `ready` · `needs fix` · `ended` · `archived`; the review queue, Approve / Reject…, the reject reasons
> and the campaign's `awaiting approval` are removed (a campaign waiting on Slike reads `creative
> processing`). A new version — file, website or pixels — goes on air the moment it is saved; a spot's
> waits beside the one on air while Slike encodes it, and when Slike cannot, it reads `needs fix` with
> Slike's words. Rows below marked *superseded 1 Dec* are kept as the record of what was decided then.

## 1. Where the console stood

| | Before 30 Nov 2026 |
|---|---|
| Upload | One file at a time, after two questions (what kind of ad, what kind of file) |
| Gate before air | The automatic checks only — passing them made a creative `ready` |
| Metadata | Name and advertiser. Impression pixels in the data model, no screen for them. No website |
| Fixing a file | Upload a new creative and swap it on every campaign by hand |
| Library hygiene | Delete only while unused; nothing for a creative that has run |
| Video | Only the muted clip that loops inside an L-band or banner |

## 2. What mature platforms do

| Platform | Upload | Checks and processing | Review | Library |
|---|---|---|---|---|
| **Ad Manager** | Video in a line item; bulk up to 50 (display only). Destination URL required | Transcodes after save into up to 9 copies; audio normalised to −24 LKFS; errors in plain sentences | None for a publisher's own direct creatives | Deactivate in every line item; preview link valid 180 days; QR for phones |
| **Campaign Manager 360** | Name defaults to the file name; 1 GB | A Progress column per copy (done / failed / N/A) | — (advertiser side) | **Archive, never delete**; Replace swaps a creative everywhere it runs |
| **DV360** | Bulk up to 100 by drag-drop or CSV; name, click-through, file required | Save validates every field; errors by row, downloadable | Pending → Approved / Rejected, usually under 8 h. **File, landing page or trackers re-review; rename and notes do not** | Shareable no-login preview, 14 days |
| **The Trade Desk / Amazon** | Spec-driven | Amazon refuses blurry video, shrill or uneven sound, mismatched landing pages, abrupt endings | TTD needs the CTV publisher's approval ("Creative Not Eligible" until then) | — |
| **FreeWheel** | Four renditions (mezzanine, high, medium, low); no slates, HTTPS only, no VPAID | Replacing renditions retires the old ones | Pending Audit → Approved / Denied; the publisher keeps the final say | — |
| **SpringServe** | — | Scans each ad in seconds: language, context, loudness, duplicates | Quarantine rules route categories to a person | — |
| **Meta / YouTube** | Many files at once; per-placement crops | YouTube's Checks step (~3 min), save as draft meanwhile | YouTube: request review | — |

**Video numbers the field agrees on** (each from the vendors' own specs): H.264 + AAC in MP4 (MOV /
ProRes for masters); 1920 × 1080 16:9, 1280 × 720 accepted; constant 23.976 / 24 / 25 / 29.97 / 30 fps;
audio stereo 48 kHz ≥ 192 kbps; loudness **−24 LKFS ±2** (ATSC A/85; Ad Manager and CM360 normalise to
it; EBU R128 is −23); no slate, countdown, bars or tone. Ad Manager's ladder: 1080p 4000 kbps, 720p
3000/2000, 480p 1500/1000, 360p 400. Upload ceilings run from Amazon's 500 MB to Ad Manager's 1.9 GB.

**Overlays.** No settled spec: the IAB CTV Ad Portfolio (final 22 Jul 2026) names lower-third and
corner overlays and L / frame / double-box squeezebacks, and each vendor publishes its own template.
The console's choice — the player's own display slots, shown as facts — matches the field.

**India.** ASCI's disclaimer rules (2023) bear on any L-band or ticker carrying an offer: at most two
lines, each held over 4 s, in the language of the claim. Hence a reject reason of its own.

**What every mature platform does** — and where the console now stands:

| Pattern | Built |
|---|---|
| Checks on intake that name the number found beside the number needed | Already true; extended to video spots (codec, length, shape, frame rate, sound) |
| A review state separate from file readiness, with reasons; file / website / pixels re-review, rename does not | Built 30 Nov, *superseded 1 Dec* — no review state; file / website / pixels still make a version, rename does not |
| Processing visible per file; safe to leave the page | Yes — Slike encodes; `processing` until its callback |
| Name from the file; click-through; impression + click pixels; language; notes | Yes (pixels on spots only — user call) |
| Library: search and filter by status, type, language; used-in count; archive not delete | Yes |
| Replace keeps the creative, as a new version, with history | Yes |
| Many files at once, errors per file | Yes, up to 50, typed from the file |
| In-place preview per placement | Already true; the spot previews as a player with sound |
| Shareable no-login preview for client sign-off | **Not built** — the user chose ad-ops approval without client sign-off |

## 3. The questions and the user's answers (30 Nov 2026)

| Question | Answer |
|---|---|
| Video ads with sound alongside the overlays? | **Fully bookable on pre-roll now** (pulls the 27 Oct phase 2 forward) |
| A person's review before air? | **Checks + ad-ops approval** (no client sign-off link) — *superseded 1 Dec: saving is the approval* |
| Who may approve? | **Anyone in ad-ops, their own uploads included** — *superseded 1 Dec: the uploader, by saving* |
| Who uploads? | **Ad-ops** (sellers keep the inline upload in the builder) |
| Does a tap on an overlay open the advertiser's website? | **Yes, when a website is given** — optional per creative |
| What does Replace do on a live creative? | **A new version of the same creative**; the approved one airs until the new one is approved — *since 1 Dec the new one airs once saved (a spot's once Slike answers)* |
| What else does every creative carry? | **Language, offer-ends date, labels and notes** (pixels not picked for overlays) |
| Spot lengths? | **Any length up to 30 s** (5 s floor) |
| Who prepares a spot for playback? | **Slike's video pipeline** — the console never encodes |
| Companion banner? | **No** — page display stays out |
| Agency measurement on spots? | **Our file + their pixels** — no agency ad tags |

Calls made in the build and said to the user (each reversible):

1. A creative in review may be attached; the campaign reads `awaiting approval` and airs on approval —
   booking never queues behind a reviewer. *(1 Dec: the same holds for a spot with Slike — `creative
   processing`.)*
2. Re-review on a new file, website or pixels only. *(1 Dec: those make a new version, on air at once.)*
3. The ad type is read from the file; types it fails grey out with the reason.
4. Loudness is measured in the browser (counted, BS.1770) and shown; a silent spot is refused, a loud
   one is not, because Slike evens it.

## 4. What is built

- **Upload page** (`web/js/uploader.js`, `web/js/probe.js`): advertiser, then drop any mix of files;
  one row per file — thumbnail, editable name, detected ad type, verdict; opened, a player preview,
  every check, the types it does not fit with the reason, and (spots) the agency's pixels. Shared
  details for the batch: language, offer ends (the one calendar, single-day), website, labels, note.
  Save uploads with progress; each creative lands in review *(1 Dec: lands ready — saving approves; the
  page was redrawn the same day, see README "The upload screen")*. The same component is the builder's
  inline sheet (ad type and advertiser fixed; a file of another type is named for what it is) and the
  creative sheet's **Replace file**.
- **Library** (`web/js/views-creatives.js`): Needs review button with its count *(removed 1 Dec)*; filters for status,
  ad type, language, in use, dates; labels searchable; archived hidden unless asked for; a replacement
  waiting shows under the status.
- **Creative sheet**: where the version stands (waiting / processing / rejected with the reason /
  ended / archived / approved by whom), the record, checks, Slike's copies and the pixels (spots),
  running-in, history; Approve / Reject… (our own dialog, a reason from a fixed list and a line on
  what to fix) at the foot *(removed 1 Dec — the foot's act is Replace file when it needs a fix)*; version switch when a replacement waits; edit details in place; replace,
  withdraw, archive, restore, delete.
- **Server** (`api/server.js`, `api/store.js`, `api/formats.js`, `api/encode.js`, `api/serve.js`):
  the routes in `API-SPEC.md`; the `spot` format and its checks; `guessFormat`; per-slot wiring,
  capacity and serving; the VAST answer; statuses re-derived before every request.
- **Mock** (`api/mock/`): Slike stood in (`slike.js`); two real sample spots with sound
  (`samples/spot_*.mp4`, with posters) made for this; pre-roll wiring; a demo library mid-review *(1 Dec: a ready L-band and a spot Slike could not
  encode instead)*.

## 5. Open items

| # | Item | Owner |
|---|---|---|
| O1 | Wire the pre-roll break's Special line to `GET /v2/serve/preroll` on live surfaces | Player team (`ASK-PLAYER-TEAM.md`) |
| O2 | Slike ingest: take a master by URL, call back with the copies; count starts and completes by ad id | Slike (`ASK-SLIKE-ANALYTICS.md`) |
| O3 | Where a tap on an overlay works on each platform (web, mweb, AMP, apps), and counting taps | Player team, Slike |
| O4 | Client sign-off by preview link — not asked for in phase 1 | User, later |
| O5 | ProRes / MOV masters: accepted as containers, refused unless H.264 inside, until Slike confirms it takes ProRes | Slike |
| O6 | ~~Roles: approval is open to anyone signed in~~ — closed 1 Dec: no approval step | — |

## Sources

Ad Manager: support.google.com/admanager/answer/1181018 · /9317029 · /1171783 · /7358411 · /3187642 ·
/177231 · /2666929. Campaign Manager 360: support.google.com/campaignmanager/answer/3312854 · /6003041.
DV360: support.google.com/displayvideo/answer/3129957 · /6063030 · /9803072 · /12951085. Amazon:
advertising.amazon.com/resources/ad-specs/dsp/video. FreeWheel: freewheel.com/ad-policy-and-specifications.
Magnite: magnite.com/blog/introducing-bingewatcher-to-make-creative-review-smarter. IAB Tech Lab: CTV Ad
Portfolio; VAST 4.2. ASCI: the 2023 disclaimer guidelines.
