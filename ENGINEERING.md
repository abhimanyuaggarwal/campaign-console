# StreamAds v2 — engineering notes

Everything the code enforces, why it enforces it, and the edges that will bite if you move them.
Read `README.md` first for the product model; this is the layer underneath.

The one rule that shapes everything else: **a number is counted, or it is arithmetic on counts, or
it does not appear.** Forecasts exist only when derived from measured delivery and are labelled on
screen. When there is no history, the UI says "nothing honest to project from" — it never estimates
around the gap.

---

## 1. The model

```mermaid
erDiagram
    ADVERTISER ||--o{ AGREEMENT : signs
    AGREEMENT ||--o{ CAMPAIGN : funds
    CAMPAIGN ||--o{ ATTACHMENT : plays
    CREATIVE ||--o{ ATTACHMENT : "is used by"
    ADVERTISER ||--o{ CREATIVE : owns
```

An agreement is the commercial object (the insertion order) and never delivers anything itself.
A campaign has exactly one format and one deal type, both locked after booking — change either and
it is a different campaign. A creative attaches to a campaign *with its own settings* (share, dates,
restrictions): the settings belong to the attachment, never to the file, so one file in two
campaigns can carry two different shares.

Edges:

- A creative can only attach to campaigns of **its own advertiser** and **its own format**. The
  server rejects both; the UI never offers them.
- A creative any campaign uses **cannot be deleted**. The delete affordance only renders for unused
  files, so the destructive action is never offered where it would be refused.
- IDs are monotonic (`nextId`) and never reused, including across deletes.

## 2. Status — three vocabularies, none inferred from another

A deal can be `live` while every campaign under it is a draft. Nothing cascades.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> draft : save as draft
    [*] --> live : book
    draft --> live : activate (re-runs clash check)
    live --> no_creative : last creative removed
    no_creative --> live : creative attached
    live --> paused : pause (human)
    paused --> live : resume
    live --> complete : delivered >= goal (derived)
```

- `draft` **reserves no inventory.** Availability ignores drafts entirely, so activation re-runs
  the clash check and can 409 with `ZONE_ALREADY_PROMISED`. Between drafting and activating,
  someone else may legitimately take the zone.
- `complete` is recomputed from counted delivery, never stored as a decision. An exclusivity
  campaign has no goal, so it never completes — it ends with its flight.
- `paused` is the only status a human sets. Edits re-derive `live`/`no creative`/`complete` but
  leave `paused` and `draft` alone, so an edit never silently restarts anything.
- Creative status is **derived from its checks** — `ready` when every check passes, `refused`
  otherwise. It was once a stored field; a spec change could then leave a failed file marked
  airworthy. Don't reintroduce that. Checks are format-specific: the same file can be `ready` as a
  banner and refused as an L-band.

## 3. Targeting

A tree, because the inventory is one: properties own feeds, and feeds are what a campaign buys.

```
streams:    which of the three viewing buckets   (fast / special / loop)
properties: []  = all of them, incl. future ones
fast.channels / special.events / loop.loops:  [] = everything on the picked properties
daypart_by: per bucket — never offered on Special Live (an event airs when it airs)
days:       day-of-week set; [] = every day
```

**Empty list means "all of it, including anything scheduled after booking."** This is a promise,
not a snapshot — which is why the UI hides the feed list while a bucket is on "All": showing
today's lineup would misrepresent what was bought.

Edges:

- The day pattern is stored as an arbitrary set (`['fri']` is as real as weekends). The last lit
  day-circle refuses to toggle off — a campaign that plays on no day is not a thing anyone means.
  A pattern × flight that yields **zero running days** blocks Continue with a named reason.
- Jumping the flight to a tentpole resets `days` to every-day — a festival window is every-day by
  nature.
- Screens/platforms and identity are **measured, never targetable**. Distribution partner
  (On Platform / YouTube / JioTV / …) is a reporting dimension carried per impression fact; there
  is deliberately no way to buy it.

## 4. Availability — the selling brain

`POST /v2/availability` answers a draft ask before it is booked. The decision:

```mermaid
flowchart TD
    A[ask: targeting + flight + deal type + goal] --> Z{zones overlap\nany live campaign?}
    Z -- no --> CLEAR[clear + capacity]
    Z -- yes --> E{either side\nexclusivity?}
    E -- no --> CLEAR
    E -- yes --> OWN{same advertiser?}
    OWN -- yes --> CLEAR
    OWN -- no --> BLOCKED[blocked: who, what, until,\nfree_from = latest end + 1]
```

Zone overlap is judged **per branch**: two campaigns collide on a bucket only if both run it and
their picks intersect — where an empty pick means everything. FAST is property-level *unless both
sides named channels*, in which case disjoint channel lists coexist. Dayparts only conflict when
both are set and different.

The rules that must not regress:

- **Exclusivity owns the whole zone — every format, both directions.** A rival's banner during
  "their" cricket evening is a broken promise, so it is one. And exclusivity cannot be promised
  over inventory already sold, whatever format that inventory is. The only exemption is the
  holder's own advertiser.
- **Two ordinary impressions campaigns never block each other** — identical targeting is fine.
  They take turns (see §6); the fit card prices what that costs.
- **Geometry settles per placement per zone.** The first booker fixes where the format sits on
  that screen; everyone after inherits, visibly, with the reason. Timing stays free.
- **Booking is control-plane and fails closed.** No availability answer → no Continue. The reason
  a Continue is disabled is always written next to it (`gateReason()`); a greyed button that keeps
  its reasons to itself reads as broken.

## 5. Capacity — "will the promise fit"

Attached to the availability response when the verdict is clear. All arithmetic on counts:

```
per_day   = zone's counted delivery ÷ days with history   (last 14 days, property + stream match)
supply    = per_day × window days
committed = Σ other campaigns' (goal − delivered), apportioned to the overlap days
free      = supply − committed
fit       = asked ≤ 0.85·free → comfortable | ≤ free → tight | else short
```

- **A shortfall warns and offers levers — it never blocks.** Trim-to-free and give-it-N-days are
  one-click; extending is only offered when the answer is human-sized (≤120 days) and fits inside
  the deal's own window. Booking the full ask anyway is allowed and the copy says exactly what
  happens: everyone in the zone paces behind, visibly.
- `history_days === 0` → no run-rate, and the card says so. Never invent one.
- Supply is what the zone **has carried**, not what it could — a floor, not a ceiling. The copy
  says "has been carrying" on purpose. True opportunity counting is a known not-built.
- `POST /v2/availability/options` grades every targeting option (`ok` / `held` / `full`) for the
  asker's dates and goal, each with a one-line reason. The UI greys unusable options where they
  sit. Two guards: **a partial hold never gates a whole property** (it greys only when *every*
  bucket is unusable), and **a selected option never locks** — the way back out stays open.
- Known coarseness: channel-level `full` verdicts lean on property-level facts. Fact rows carry
  `feed`, so narrowing this is a small follow-up.

## 6. Delivery simulation — scarcity is real

The mock seeds delivery facts deterministically, and since 13 Aug it models contention, so
overbooking a zone visibly produces the shortfall the fit card warns about.

```mermaid
flowchart LR
    subgraph each day
        O[order active campaigns:\nexclusivity → furthest behind → eldest] --> D[each draws its demand\nfrom its feeds' remaining capacity]
        D --> S[unserved demand never\nbecomes a fact row]
    end
    S --> P[shortfall compounds into\ntomorrow's priority]
```

- Every feed has an intrinsic daily capacity: `capOf(feed, day)` hashes feed+day into a stable
  range (fast 18–30k, special 50–90k, loop 10–20k). Not drawn from any shared RNG.
- **Each campaign rolls its own dice** (`makeRng(hash(campaign.id))`). Consequence and guarantee:
  an unrelated booking never shifts another campaign's counted history by even one impression;
  a *competing* booking re-simulates the shared past — the overbooked world is the one the numbers
  describe. That asymmetry is intended.
- The campaign counter is always set **from** the facts (`c.delivered = Σ facts`), never maintained
  beside them, and `complete` falls out of that.
- Pace = delivered ÷ expected-on-the-flight-curve. `projected` is the one forecast in the system
  and is labelled as one on screen.

Known limitation: deleting a campaign does not reseed, so its facts linger until the next booking
or restart rebuilds the book.

## 7. Creatives and media

One format can carry three kinds of file; the frame and mask are identical, only the checks and
the element differ.

| Kind | Accepts | Ceiling | Playback |
|---|---|---|---|
| still | PNG, JPG | 350 KB | held for the booked time |
| gif | GIF | 2 MB | loops in `<img>` natively |
| video | MP4 (H.264) | 6 MB, ≤ 15 s | **muted**, loops to fill the booked hold |

- The L-band window is cut by **us**, with a CSS `clip-path` — never by the agency's file. The
  same polygon masks `<img>` and `<video>` alike; that is the whole render path.
- At upload the browser reads the real file (dimensions, duration, JPEG colour components — CMYK
  ships from print agencies more often than you'd think and browsers render it inverted rather
  than failing). Video gets a first-frame **poster** captured to canvas: it is the list thumbnail
  and the decode-failure fallback, so a broken clip degrades to a still, never to a hole.
- Refusals name the number found next to the number required (`25.28, allowed 25.00` — not
  "invalid duration"). That is the difference between a fixed file and an email thread.
- A clip longer than the campaign's hold draws a warning (a viewer never sees one full pass) but
  does not block — the hold is a campaign setting and may change.
- VPAID/interactive is excluded at intake and at render. Overlay video reports impression +
  complete only — quartiles would imply a watch-through measurement we don't make.

## 8. Money and the insertion order

- Amounts are **a number and a unit**, chosen separately. Money speaks the Indian dialect
  (Actual/Thousand/Lakh/Crore, deals default to Lakh); audience counts speak metric
  (Actual/Thousand/Million, goals default to Million). Each field remembers its dialect for blur
  re-expression: paste `5000000` and it says `50 · Lakh` back.
- Inputs reformat **on blur only**. Rewriting a value under a moving caret is how these controls
  get ruined.
- Deal fields are the ones reconciliation searches on: agency (suggestion list, never closed),
  rate type (CPM / fixed / sponsorship), PO/IO number, payment terms, contact. `PATCH` validates
  the same things `POST` does — backwards dates and unknown statuses are refused on both paths.
- Displayed shorthand (`7.9L`, `42%`) always carries the exact figure in a hover title. Rounding
  for display is not estimating; the stored number is exact.

## 9. The UI system

No build step. Plain scripts in `web/js/`, one concern per file, loaded in dependency order —
everything is a deliberate global because inline `onclick` handlers need it. The layout table is
in `README.md`.

- **One backend, declared once.** No screen writes a URL. `web/js/api.js` holds the entire surface
  as named operations (`API.deals.get(id)`, `API.campaigns.activate(id)`, `API.availability.check(…)`),
  and everything goes out through one swappable `API.transport`. Three things follow: the surface
  reads end to end on one page, pointing at a different host is `window.STREAMADS_API`, and a test
  can stand in front of the seam to record or stub every call (case PL-04 does exactly that).
  `util.js`'s `api()` is the transport underneath — headers, the load bar, reading a body — and is
  never called from a screen.
- **One calendar.** Every date range — flights, deal terms, listing filters, report ranges,
  per-creative windows — goes through `rangeCalHtml(ctx)`. A context supplies where its range
  lives and its bounds (`min`, `max`, `past`, and `skip` for crossing out days the pattern won't
  play). Nothing draws its own grid; the CSS keys off `.picker:has(.calgrid)` so a new calendar
  context inherits the chrome for free.
- **No native controls.** `selectHtml` (searchable past 8 options, a note line per option — how
  "Net 45" explains itself), `ask`/`askName` (buttons named after the action, Esc/backdrop
  cancel). Native `select`/`confirm`/`prompt` are gone; keep them gone.
- **Toolbars paint once.** The search input must keep its caret, so listing toolbars render a
  single time and only rows repaint. Anything stateful in the bar — counts, chip highlights, the
  Clear button — is toggled imperatively in `paintCount`. Computing them in the template is the
  bug you will otherwise ship.
- Filters are tokens: the field's name when idle, `Name · Value ✕` when set; the ✕ clears that
  one filter. Counts always carry their noun ("3 deals" → "2 of 3").

## 10. The mock layer

Everything invented lives under `api/mock/`, and nothing outside it holds a fixture. The rest of the
API imports behaviour — `store.js`, `availability.js`, `reporting.js`, `formats.js` — and knows
nothing about demo records. On the day a real backend exists, this folder and three routes are what
gets deleted; no other file changes.

```
api/mock/
  fixtures.js    the records — advertisers, deals, campaigns, creatives, reports. Data only.
  scenarios.js   named worlds built from those records. One pure function each.
  artwork.js     draws the PNG bytes a seeded creative needs, so a preview is never blank.
  index.js       loadScenario() + the three control routes.
  cli.js         npm run scenario <id>
```

**Scenarios.** A scenario is a starting state with a point to make — not "a database", but the moment
before the interesting thing happens.

| id | The moment it sets up |
|---|---|
| `demo` | What the console opens on: three advertisers, two live campaigns, the full gallery |
| `empty` | Nothing sold — every empty state, and availability with nothing to clash against |
| `exclusive-hold` | One holder owns India–Australia, plus a second deal that wants it |
| `contended` | Two non-exclusive campaigns sharing a zone, both on track |
| `overbooked` | The same zone promised far past capacity, so both run visibly behind |
| `no-creative` | Live, booked, nothing attached — the `no creative` state and its gate |

```
GET  /v2/mock/scenarios     what exists, and what is loaded
GET  /v2/mock/state         the current scenario and its record counts
POST /v2/mock/reset         { scenario } → load it
```

Three properties make this the QA primitive rather than a convenience:

- **A reset costs milliseconds**, so a test can start from a known world instead of inheriting what
  the test before it booked. The suite resets before every case.
- **Ids are re-issued from the same counter** (`resetIds()`), so `cr_1011` is always the Arena banner
  and `ag_1006` is always the Arena deal. Tests and screenshots address records by name.
- **Delivery stays deterministic** because the RNG is seeded from the campaign id — so a reset never
  moves counted history, which is the whole point of §6. Case DEL-01 asserts it.

Control routes are gated on `STREAMADS_MOCK !== '0'`: a build pointed at a real backend cannot wipe
it. Fixtures also cannot lie — `loadScenario` re-derives every campaign's status through
`deriveStatus`, so a scenario claiming `live` with nothing attached is corrected to `no creative`.

## 11. Testing

`v2/test/` — no framework, no config, one dependency (`puppeteer-core`). 62 cases, two surfaces.

```
npm run v2                 the suite talks to a real server; start it first
npm test                   everything — about two minutes
npm run test:api           rules only, no browser — about half a second
npm run test:smoke         the set that must be green before a demo
npm test -- --grep AV-02   one case
npm test -- --headed       watch it happen
npm run test:doc           regenerate TEST-CASES.md from the specs
```

**Two surfaces, on purpose.** `surface: 'api'` cases talk HTTP only and run in milliseconds — that is
where the *rules* belong (what must be refused, which numbers may exist, what a split sums to).
`surface: 'ui'` cases drive the console — that is where *journeys* belong. When a rule can be checked
over HTTP, check it there; the fast lane is the one people actually run while working.

**A case is a record, not just a function.** It carries an id, its journey, and given/when/then in
review English, so `npm run test:doc` prints `v2/TEST-CASES.md` from the same source that runs. The
plan cannot drift from the suite.

```js
test({
  id: 'AV-02', journey: 'Contract', surface: 'api', tags: ['smoke'],
  scenario: 'exclusive-hold',
  title: 'A promised zone refuses another deal, and names who holds it until when',
  given: 'Freshfizz holds India–Australia exclusively',
  when:  'A different deal books a banner into the same zone',
  then:  'Refused 409 ZONE_ALREADY_PROMISED, naming the holder and the date it frees up',
  async run({ api, expect }) { … },
});
```

Runner behaviour worth knowing:

- Every case names a `scenario`; the runner loads it first. Full isolation, no ordering assumptions.
- A UI case fails if **anything** reached the console error log during it — no separate assertion
  needed, and it catches the class of bug that used to ship silently.
- A UI failure leaves `v2/test/failures/<id>.png`.
- A hung case fails at 45s (`--timeout`) instead of stalling the suite. UI helpers must not `await`
  a function that waits on a dialog — return `undefined` from the `evaluate` and assert the dialog.
- The runner leaves the world on `demo` when it finishes, so the browser tab is usable after.

**Editing conventions that came from real breakage.** Over-wide text splices have deleted live
functions more than once — count identifier occurrences before and after any block deletion, and
print what falls between the markers. CSS range replacements have swallowed unrelated rules living
inside the range — list every selector in the range first. Prefer scripted, verified edits for
anything structural, and run `npm run test:api` between steps; it is fast enough to run constantly.

Puppeteer screenshot `clip` takes page coordinates — add `scrollX/scrollY` to `getBoundingClientRect`.

## 12. Edge cases, quick reference

| Area | Edge | Behaviour |
|---|---|---|
| Booking | draft activated after zone was taken | 409 `ZONE_ALREADY_PROMISED` — drafts reserve nothing |
| Booking | zero running days (pattern × flight) | Continue blocked, reason named beside the button |
| Booking | goal missing on impressions deal | blocked at step 1; drafts exempt until activation |
| Availability | asker is the exclusivity holder's advertiser | not blocked — exclusivity keeps *others* out |
| Availability | both campaigns named disjoint channels/events/loops | no clash; either side on "All" collides |
| Capacity | no delivery history in zone | card says so; nothing projected, nothing gated as `full` |
| Capacity | extend lever would exceed deal window or 120 days | lever not offered |
| Options | property partially held (one event, one daypart) | property stays open; only the held option greys |
| Options | option already selected turns bad | never locks — deselect stays possible |
| Creatives | file passes checks, spec changes later | boot pass re-derives status; may become `refused` |
| Creatives | creative in use | delete refused server-side, never offered client-side |
| Creatives | video won't decode on a device | poster still renders in the same clip-path |
| Campaign edit | edit collides with a newer exclusivity | 409, same rule as booking |
| Campaign edit | goal lowered below delivered | status flips to `complete` on the next derive |
| Days | untoggling the last weekday | ignored — no-day campaigns don't exist |
| Numbers | pasted raw integer ≥ 10,000 | re-expressed in the field's own unit on blur |
| Legacy | stored `gap_min` instead of `gap_s` | migrated on read, not crashed on |
| Deletion | campaign deleted | facts linger until next reseed (known) |
| Uploads | raw bytes ≠ checked metadata | not re-validated (known; intake checks metadata only) |
| Mock | scenario name unknown | 422 `SCENARIO_UNKNOWN`, hint lists every real one |
| Mock | fixture claims `live` with no creative attached | corrected to `no creative` on load — fixtures cannot lie |
| Mock | reset while the console is open | server state changes immediately; the tab needs a reload |
| Mock | `STREAMADS_MOCK=0` | control routes never register — a real backend cannot be wiped |
| Tests | a case hangs (dialog awaited inside `evaluate`) | fails at 45s rather than stalling the suite |
| Tests | console logged an error during a UI case | that case fails, whatever else it asserted |
