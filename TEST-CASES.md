# Test cases

Generated from `test/specs/*.spec.js` — run `npm run test:doc` to refresh. Do not edit by hand.

211 cases across 17 journeys. 104 run over HTTP alone (about half a second for the lot); 107 drive the console in headless Chrome.

## How to run

```
npm run v2                 # the server must be up — the suite talks to a real one
npm test                   # everything
npm run test:api           # rules only, no browser
npm run test:smoke         # the set that must be green before a demo
npm test -- --grep AV-02   # one case
npm test -- --headed       # watch it happen
```

A failing UI case leaves a screenshot in `v2/test/failures/<id>.png`.

## Starting states

Each case names the world it needs. The runner loads it before the case runs, so no case 
inherits what the one before it booked.

| Scenario | What it is | Cases |
|---|---|---|
| `demo` | Three advertisers, eight campaigns — one for each thing the Campaigns room flags — and the full creative gallery. What the console opens on. | BK-01, BK-02, BK-03, BK-04, BK-05, BK-06, BK-14, BK-17, BK-09, BK-10, BK-11, BK-12, BK-13, BK-15, BK-16, CP-01, CP-02, CP-03, CP-04, CP-05, CP-06, CP-07, CP-08, CP-09, CP-10, CP-11, CP-12, CP-13, CP-14, CP-15, CP-16, CP-17, CP-18, CP-19, CP-20, CHG-01, CHG-02, CHG-03, CHG-04, CHG-05, CHG-06, CHG-07, CHG-08, CHG-09, CHG-10, CON-01, INV-01, INV-02, DEAL-01, DEAL-02, DEAL-03, DEAL-04, DEAL-05, DEAL-06, DEAL-07, AV-09, CAP-02, DEL-01, DEL-03, DEL-05, CR-01, CR-02, CR-03, CR-04, REP-01, REP-02, MOCK-01, MOCK-02, MOCK-03, CV-01, CV-02, CV-03, CV-04, CV-05, CV-06, CV-07, CV-08, CV-09, CV-10, CV-12, CV-13, CV-14, CV-15, CV-16, CV-17, CV-18, CV-19, CV-20, CV-21, CV-22, CV-23, CV-24, CV-25, CV-26, CV-27, CV-28, CV-29, CV-30, CV-31, CV-32, DL-01, DL-02, DL-03, DL-05, DL-06, DL-07, DL-08, DL-09, DL-11, PUI-01, PUI-02, PUI-03, PUI-04, PUI-05, PUI-06, PUI-07, PUI-08, PIL-01, PIL-03, PIL-04, PIL-05, PIL-06, PIL-07, PIL-08, PIL-09, PIL-10, PIL-11, PIL-12, PIL-13, PIL-14, PL-01, PL-02, PL-03, PL-04, PL-05, PL-06, POL-01, POL-02, POL-03, POL-04, POL-05, POL-06, POL-07, POL-08, POL-09, RP-01, RP-02, RP-03, RP-05, SV-01, SV-02, SV-03, SV-04, SV-05, SV-06, SV-07, SV-08, SV-09, SV-10, SV-11, SV-12, SUI-01, SUI-02, SUI-03, SUI-04, SUI-05, SUI-06, SUI-07, SUI-08, SUI-09, SOON-01, SOON-02, SOON-03, SOON-04, SOON-05, SOON-06, SOON-07, SOON-08, SOON-09, SOON-10, SOON-11, SOON-12, TRF-01, TRF-02, TRF-03, TRF-04, TRF-05, TRF-06, TRF-07, TRF-08, TRF-10, TRF-09, TRF-11 |
| `empty` | Advertisers and creatives only — no deals, no campaigns, no saved reports, no counted viewing yet. Empty states. | AV-01, DL-04, RP-04 |
| `exclusive-hold` | One exclusivity campaign owns Special Live on Cricbuzz. Every booking into it must be refused. | AV-02, AV-03, AV-05, AV-08 |
| `contended` | Non-exclusive campaigns sharing FAST on TOI and ET. Sharing, and how contested turns split by what each is owed. | BK-07, AV-04, AV-06, CAP-01, DEL-02, PIL-02 |
| `overbooked` | The same zone with goals far past capacity, so both run visibly behind. | BK-08, AV-07 |
| `no-creative` | A live campaign with nothing attached — the “no creative” status and its gate. | DEL-04, CV-11 |
| `not-placed` | A live campaign on a property whose live players do not carry the Campaign Console line — the “not placed” status. | DL-10 |

## Booking a campaign

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **BK-01** | A goal is a number and a unit, never a typed shorthand | A new campaign on a draft deal | The goal is set to 50 Lakh | The stored goal is 50,00,000 and the units offered are Actual, Thousand, Lakh and Crore — the words every other screen reads back in | `demo` | Console |
| **BK-02** | One page: every section open, the act in the head, targeting is properties then viewing | A new campaign on a deal | An ad type is chosen | Campaign · Targeting · Schedule · Creatives are all on the page, there is no step rail, Book sits in the head, and Targeting has exactly Properties and Streams | `demo` | Console |
| **BK-03** | The availability answer sits in view, not below the fold | A campaign targeting a zone somebody else holds | The check comes back blocked | The verdict card is on screen without scrolling | `demo` | Console |
| **BK-04** | A kind of viewing the platform would refuse greys out where it sits, with the reason | A campaign narrowed to Cricbuzz, where Freshfizz holds Special Live | The viewing cards are read | Special Live is disabled in place wearing who holds it — never offered and then refused | `demo` | Console |
| **BK-05** | No availability answer, or a zone already promised, means no Book — and the reason sits beside it | A campaign whose zone is already promised | Book is examined | It is disabled and the reason is named next to it rather than left to be guessed | `demo` | Console |
| **BK-06** | A clear zone books end to end from the head | A campaign narrowed to a zone nobody holds | Book campaign is pressed | The campaign page opens on the new campaign, and the deal carries one campaign | `demo` | Console |
| **BK-07** | Sharing a zone is allowed, and the split is stated rather than configured | Two campaigns already share FAST on TOI and ET | A third campaign asks for the same zone | The answer is clear, the incumbents are named, and there is no share control to set | `contended` | Console |
| **BK-08** | A shortfall says what does not fit and offers levers, without blocking | A zone promised more than it can deliver | Another campaign asks for a large goal on it | The fit card says it does not all fit, offers no lever that would not help (nothing is free), and Book stays available | `overbooked` | Console |
| **BK-14** | Trim the goal puts what fits into the Goal field, and the card says Fits | The live Arena banner (cmp_1007), whose 20L doesn’t all fit | It is edited and Trim the goal is pressed | The Goal field reads the number the lever named — what is free, down to the ten thousand — the rail lists the goal change, and it fits | `demo` | Console |
| **BK-17** | The library shows only this advertiser’s creatives and counts the rest — nothing moves from here | A new L-band on Tata’s deal; the library holds Freshfizz’s and Maruti’s L-bands too | Choose an L-band is opened | Only Tata’s L-bands are in the grid, one line counts the others, and nothing offers to move one | `demo` | Console |
| **BK-09** | Leaving a half-built campaign asks in our own dialog | A campaign part-way through | Ad-ops navigates away | Our own confirmation appears — never the browser one | `demo` | Console |
| **BK-10** | The first showing is a dial ad-ops sets, and leads the Schedule | A banner campaign | The Schedule section is read | It is titled Schedule (the campaign page’s word); First at is the first control, starts at 30 s, and the 30-minute view counts from it | `demo` | Console |
| **BK-11** | Where it sits is the player’s layout — a fact, never a dial, shown in the rail’s player | An L-band campaign | The Schedule section and the rail are read | A Position fact names L-band 50, no corner or size dial is offered, and the rail’s player draws it | `demo` | Console |
| **BK-12** | Duplicate makes a new campaign from an old one — same everything, a flight from today | The live Arena banner — news and business (cmp_1007), which started on 21 Nov | Duplicate is chosen from its ⋯, narrowed to a clear zone and booked | The editor opens as a duplicate named “(copy)”, ad type locked, its creative carried, the flight starting today; booking makes a second campaign and leaves the first as it was | `demo` | Console |
| **BK-13** | Editing keeps the campaign’s name and lists the changes in the rail before Save | The live Arena banner (cmp_1007) | It is edited — the goal moved and Weekdays chosen — and saved | The rail lists “Goal 20L → 25L” and “Days Every day → Weekdays”; after Save the name is unchanged and the history keeps the same two lines | `demo` | Console |
| **BK-15** | The flight calendar stops at the deal’s last day | Arena’s deal (ag_1006), which ends 16 days from today | A new campaign is started on it and the flight calendar is open at the deal’s last month | The deal’s last day can be picked; the day after it is greyed | `demo` | Console |
| **BK-16** | Duplicate keeps the flight’s length but never runs past the deal | A deal ending in 5 days, and a 9-day campaign on it that ended yesterday | The campaign is duplicated | The copy starts today and ends on the deal’s last day, not 9 days on | `demo` | Console |

## Campaigns room

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **CP-01** | Every campaign on every deal is in one list, each saying where it stands | The demo world — three deals, eight campaigns | The book is read | All eight come back with their deal and advertiser named, and each sits in exactly one phase | `demo` | HTTP |
| **CP-02** | “Behind” is arithmetic on counted delivery, the same arithmetic as the campaign page | A banner whose goal is far past what its only feed carries | The book is read and the campaign’s own delivery is read | It is flagged behind, with the delivered and due-by-today figures the campaign page counts | `demo` | HTTP |
| **CP-03** | “Not placed” names the property whose players lack the line | A spot booked on Maharashtra Times, whose players carry no pre-roll line | The book is read | It is flagged not placed, naming Maharashtra Times and the pre-roll slot | `demo` | HTTP |
| **CP-04** | A booked campaign with nothing to play is flagged before its first day | A banner booked to start in two days with no creative attached | The book is read | It is upcoming, flagged no creative, and the flag carries the day it starts | `demo` | HTTP |
| **CP-05** | A creative that ends before its flight does is flagged, and moving its date clears the flag | The cricket L-band, whose only creative’s offer ends three days in | The book is read, then the creative’s last day is moved past the flight | First it is flagged with both dates; after the move it says nothing | `demo` | HTTP |
| **CP-06** | An ended campaign counts what is owed; a draft says nothing | A banner that ended on a goal larger than its feed’s whole capacity, and a draft | The book is read | The ended one owes exactly goal minus delivered; the draft carries no flag | `demo` | HTTP |
| **CP-07** | The console opens on Campaigns, on what needs attention, worst first | The demo world | The console opens | Campaigns is the lit room, Needs attention is the tab, the four flagged on purpose are listed (and anything pacing has put behind today), the one that cannot air first | `demo` | Console |
| **CP-08** | Tabs sort the book, and typing narrows every tab’s count without losing the caret | The demo world, on the Campaigns room | Live is chosen, then “arena” is typed | Live lists what is in flight; the counts follow the search and the box keeps focus | `demo` | Console |
| **CP-09** | “Add creative” opens that campaign with the library — not the editor | The weekend banner, booked with nothing to play | Its Add creative is pressed in Needs attention | The campaign page opens with the library sheet over it, offering this advertiser’s banners | `demo` | Console |
| **CP-10** | A row opens its campaign, and the way back is the room it came from | The demo world, on the Campaigns room | A campaign is opened from Live and its back arrow pressed | The campaign page shows it; back returns to Campaigns on the same tab | `demo` | Console |
| **CP-11** | New campaign asks which deal first | The demo world, on the Campaigns room | New campaign is opened and the Tata Punch deal chosen | The builder opens on that deal | `demo` | Console |

## Campaign page

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **CP-12** | Swapping a creative names both in the history, and a creative that runs to the end clears the flag | The cricket L-band, whose only creative ends three days in, and Freshfizz’s other L-band, open-ended | The campaign’s creative is swapped for the other one | It stays live, the history says which went out and which came in, and the room stops flagging it | `demo` | HTTP |
| **CP-13** | Removing the only creative of a live campaign takes it off air, and both the history and the room say so | A live banner with one creative | That creative is removed | The campaign reads no creative, the history names the creative removed, and the room flags it | `demo` | HTTP |
| **CP-14** | A campaign page lists what airs, each with Open · Limits · Swap · Remove, and keeps End campaign behind ⋯ | A live banner with one creative, delivering | Its page is opened | The creative is listed by name with its four acts; the head carries Edit and Pause, and End campaign sits in the ⋯ menu | `demo` | Console |
| **CP-15** | “Add creative” in the room opens the campaign with the library, and one pick puts it on air | The weekend banner, booked with nothing attached, flagged first in Needs attention | Its Add creative is pressed and Maruti’s spare banner is picked | The campaign page shows it attached and booked to start on its first day (not Live — nothing is on air yet), and back in the room the flag is gone | `demo` | Console |
| **CP-16** | Swap puts another creative in the same place without opening the editor | The cricket L-band, whose only creative ends before its flight | Swap is pressed on that creative and Freshfizz’s other L-band chosen | The page stays put, lists the new creative in its place, and the history names the swap | `demo` | Console |
| **CP-17** | Removing the last ready creative asks first; the campaign then reads No creative, with Add creative where it was | A live banner with one creative | Remove is pressed on that creative, and confirmed | A danger dialog asks first; after it, the status is No creative and the empty card offers Add creative | `demo` | Console |
| **CP-18** | Delivery reads in lakh with the exact figure on hover, marked where it should be by today | A live banner with counted delivery | Its page is opened | The delivered figure is lakh shorthand with the exact count in its title, the bar carries the due-by-today mark, and the trend’s dates read as days, not ISO strings | `demo` | Console |
| **CP-19** | An edit cannot put another advertiser’s creative on a campaign | Arena’s NBT banner, and Freshfizz’s banner in the library | The campaign is edited to carry Freshfizz’s banner | It is refused CREATIVE_WRONG_ADVERTISER naming both advertisers; the campaign keeps its own creative and serve still answers with it | `demo` | HTTP |
| **CP-20** | A campaign that has delivered is ended from ⋯, never removed; one that never delivered is removed | The live Arena banner (delivering), the Times Now banner that ended last week, and the Christmas-week draft | Each page’s ⋯ is opened, then the live banner is ended through our dialog | Live offers End campaign and no Remove; the ended one offers neither; the draft offers Remove. Once ended, the pill reads Ended, Edit and Pause are gone and the history says so | `demo` | Console |

## Saying what changed

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **CHG-01** | The editor’s list before Save is exactly what the history keeps | The live Arena banner (TOI and ET, FAST), opened in Edit campaign | The goal, properties, streams, daypart, days, time on screen, a creative, a creative’s limits and the rotation are changed, then saved | The rail names each one in the control’s words — no “changed” lines — and the history’s new entry is the same list, line for line | `demo` | Console |
| **CHG-02** | The history names what moved in the targeting, the goal in lakh, and a creative’s limits | The Arena banner on TOI and ET, every day, 20L | Its goal goes to 25L, ET is swapped for NBT and weekends chosen; then one creative is limited to TOI; then its only other creative is removed from a weighted pair | “Goal 20L → 25L”, “Properties + Navbharat Times − Economic Times”, “Days Every day → Weekends”; “Limits arena_banner none → Only Times of India”; a lone creative carries no weight line | `demo` | HTTP |
| **CHG-03** | A typed weight wins: the other takes the rest, and a lone creative has no weight | The Arena banner with its two creatives, weighted | The first is set to 70%, then the second to 50%; the second is previewed; then it is removed | They read 70/30, then 50/50 — never refused for coming to more than 100%; each save ends on a receipt naming the weight as its row showed it (50% → 70%); the preview is captioned B with its name; the one left has no weight and the history no weight line | `demo` | Console |
| **CHG-04** | With three creatives the typed weight wins and the others keep their proportions; what is added takes an even share | Three creatives on even shares (the rule both the page and the editor use) | A is set to 50%, then B to 40%, then 99% is tried; a third is added to a 70/30 pair; one is removed from 50/20 | 50/25/25, then 40/40/20; 99% is refused naming 1–98%; the added one takes 33% and the pair 47/20; the two left scale to 71/29 | `demo` | Console |
| **CHG-05** | Undo changes sits on the list of what moved and puts all of it back — and is there only once something moved | The Arena banner with its two creatives — 10 s on screen, weighted and even — opened in Edit campaign | On screen is set to 15 s, the first creative to 70% and the name edited; then Undo changes is pressed on the rail’s list | No list and no undo at first, and never one on the Schedule; then the list names all four with Undo changes on it; after it, 10 s, 50/50 and the saved name are back, the name field reads it, and nothing is listed | `demo` | Console |
| **CHG-06** | Switching to Carousel is one line carrying its turn; Each for is said only between two carousels; a weight reads as its row showed it | The Arena banner with its two creatives, weighted and even — each row reads 50% | The first is set to 70%; it becomes a carousel at 5 s each; it is held 20 s at 10 s each; then it is made Sequential | “Weight arena_banner 50% → 70%”; “Rotation Weighted → Carousel, each for 5 s” alone — never an Each for from a value nobody saw; “On screen 10 s → 20 s” and “Each for 5 s → 10 s”; “Rotation Carousel → Sequential” alone | `demo` | HTTP |
| **CHG-07** | Carousel on the page ends on a receipt naming the rotation, and the editor lists the same line | The Arena banner with its two creatives, weighted, 10 s on screen | Carousel is pressed on the campaign page; then, in Edit campaign, it is set back to Weighted and to Carousel again | The receipt reads “Saved — Rotation Weighted → Carousel, each for 5 s”; the editor lists nothing after the round trip, and “Rotation Carousel → Sequential” alone after Sequential | `demo` | Console |
| **CHG-08** | A creative’s limits offer only the screens the campaign is placed on, named the way its terms name them | The Arena banner, placed on TOI and ET on desktop, mobile web, AMP, Android and iOS | Its terms are read, then Limits is opened on its row — on the page, then in Edit campaign | Placed on reads “2 properties · Desktop, Mobile web, AMP, Android app, iOS app”; both sheets offer exactly those five screens — no Connected TV, which the server refuses | `demo` | Console |
| **CHG-09** | The editor’s rows swap a creative in place, like the page’s: Open · Limits · Swap · Remove | The Arena banner with its one creative, opened in Edit campaign | Swap is pressed on its row and the animated banner chosen | The row reads the animated banner; the list says “Creative arena_banner → Arena banner (animated)” | `demo` | Console |
| **CHG-10** | Seconds read one way everywhere — “20 s”, never “20s”; the 30-minute view says weights without a word for the draw | The cricket L-band (20 s every 8 min, first at 30 s, on cue) on its deal; the Hindi spot in the Creatives room; the Arena banner weighted 70/30 and even | The deal page, the Creatives room and the banner’s Schedule are read | “20 s every 8 min · first at 30 s · on cue”; “Film · 15 s”; the view reads “A 70% · B 30%”, and even “50% each” — no “drawn afresh” | `demo` | Console |

## One structure for every record

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **CON-01** | History is the last thing on every record — a full-width card on the deal and the campaign, the same rows at the foot of the creative’s sheet | The Arena deal, the Arena banner on it, and the Freshfizz L-band creative | Each is opened | On both pages History is the last card and spans the page, never in the right rail; the sheet ends on History in the same timeline rows | `demo` | Console |

## Contract — what the platform promises

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **INV-01** | Inventory is properties, viewing and time — never people | The demo world | The inventory is fetched | It offers properties, channels, events, loops and dayparts, and carries nothing about who is watching | `demo` | HTTP |
| **INV-02** | Screens are reported, never sold | The demo world | A format is asked what it reaches | Platforms come back as measurement, and no targeting field accepts them | `demo` | HTTP |
| **DEAL-01** | A deal keeps the billing facts an insertion order carries | The demo world | A deal is created with agency, PO, terms and rate type | All four come back on the record | `demo` | HTTP |
| **DEAL-02** | A deal without an advertiser is refused in words | The demo world | A deal is posted with no advertiser | It is refused 422 with a machine-readable reason and a hint ad-ops can act on | `demo` | HTTP |
| **DEAL-03** | A flight stays inside its deal — booking past the deal’s end is refused with both dates | The demo world: Arena’s deal ends 16 days from today | A campaign is booked to run 20 days, then a live campaign is edited to end past the deal | Both are refused FLIGHT_OUTSIDE_DEAL, naming the deal’s dates next to the flight’s | `demo` | HTTP |
| **DEAL-04** | A deal’s dates cannot be cut under a campaign already on it | The demo world: Arena’s campaigns run to the deal’s last day | The deal is edited to end a week sooner | It is refused DEAL_DATES_CUT_CAMPAIGNS, naming the campaign and its dates; the deal is unchanged | `demo` | HTTP |
| **DEAL-05** | Cancelling a deal stops everything on it and frees its zones — what it delivered stays | The demo world: Freshfizz’s deal holds Special Live on Cricbuzz exclusively, and carries a draft | The deal is cancelled | Its campaigns read cancelled and end today, serve stops answering them, the zone is free to another advertiser, delivery is unchanged, and nothing more can be booked or cancelled on it | `demo` | HTTP |
| **DEAL-06** | A deal closes only once nothing on it can still run — then it takes no more bookings and never reopens | Freshfizz’s deal: a live L-band and a draft | It is closed; then the L-band is ended, the draft removed, and it is closed again | The first close is refused DEAL_STILL_RUNNING naming both; the second leaves it complete; a booking is refused DEAL_CLOSED and the status cannot be set back | `demo` | HTTP |
| **DEAL-07** | A deal is edited in place, each change lands in its history, and bad values are refused by name | Arena’s live deal, and Tata’s draft deal cancelled | Arena’s PO is added and its end moved out; then a blank name, a bad email and a negative value are tried; then Tata’s dates and PO are edited | The edit saves with both changes in the history; each bad value is refused; a cancelled deal keeps its dates but takes a late PO | `demo` | HTTP |
| **AV-01** | An open zone answers clear, and says it has no history rather than guessing | Nothing sold yet | Availability is asked about FAST on Times of India | The verdict is clear and the capacity block reports zero counted days instead of a forecast | `empty` | HTTP |
| **AV-02** | A promised zone refuses another deal, and names who holds it until when | Freshfizz holds Special Live on Cricbuzz exclusively | A different deal books a banner into the same zone | It is refused 409 ZONE_ALREADY_PROMISED, naming the holder, the date it frees up, and what they own | `exclusive-hold` | HTTP |
| **AV-03** | Exclusivity blocks every format, not only its own | The holder owns the zone with an L-band | A banner — a different format entirely — is booked into it | It is still refused: a holder owns the zone, not a slot in it | `exclusive-hold` | HTTP |
| **AV-04** | Exclusivity cannot be promised over inventory already sold | Two non-exclusive campaigns already run on FAST across TOI and ET | A third campaign asks for exclusivity on the same zone | It is refused — the rule runs in both directions | `contended` | HTTP |
| **AV-05** | A holder is not blocked by itself | Freshfizz holds the zone | Freshfizz books a second campaign into it from the same deal | It goes through — exclusivity is against other advertisers, not against yourself | `exclusive-hold` | HTTP |
| **AV-06** | Non-exclusive campaigns share, each by what it is still owed | Two campaigns already share FAST on TOI and ET | A third asks for the same zone | The answer is clear, lists both incumbents, and gives each campaign — this one too — its share of a contested turn, adding up to 100% | `contended` | HTTP |
| **AV-07** | A capacity shortfall warns — it never blocks the booking | The zone is already promised more than it can deliver | One more campaign is booked into it | The booking succeeds and the availability answer says plainly that it does not all fit | `overbooked` | HTTP |
| **AV-08** | A draft reserves nothing, so activation re-runs the clash check | A draft saved into a zone somebody else holds | The draft is activated | Activation is refused — a draft never held the zone in the first place | `exclusive-hold` | HTTP |
| **AV-09** | Nothing is bought by name — a request naming an event is refused, never trimmed | Live is bought by property and kind: events enter the catalogue minutes before they air | A campaign is booked on one named event | It is refused 422 NAMED_FEEDS_NOT_YET, naming what cannot be bought by name | `demo` | HTTP |
| **CAP-01** | Capacity is arithmetic on counted days, and says how many it counted | A zone with delivery history | Availability is asked about it | Supply, committed and free are consistent, and the answer names the number of counted days behind them | `contended` | HTTP |
| **CAP-02** | Free space comes from counted viewing in the asked hours, days and countries — not from what was already sold | The demo world, where campaigns already run on FAST and Live Streams | An L-band for Tata on FAST and Live Streams is asked about all day, then late night only, weekends only and UAE only; then a big banner is booked into the zone | 1 lakh fits; each narrower ask counts less viewing; weekends count only weekend days; the booking adds to what is promised and leaves the viewing untouched | `demo` | HTTP |
| **DEL-01** | Counted delivery is deterministic — a reset never moves history | The demo world | The world is reset and the same campaign is read again | Its delivered figure is identical, so a fact from yesterday still reads the same today | `demo` | HTTP |
| **DEL-02** | Overbooking shows up as under-delivery, not as a rounder number | The same zone, once within capacity and once far past it | Each campaign is asked how it is pacing | The contended one is on track and the overbooked one is behind | `contended` | HTTP |
| **DEL-03** | Something booked today has delivered nothing — and booking never rewrites anyone’s past | The demo world, with Arena’s campaign counted on Times of India and ET | A second campaign is booked into the same zone from today, with a ready creative | It reads 0 delivered and `not started` (never `behind`), and the first campaign’s counted figure is unchanged | `demo` | HTTP |
| **DEL-04** | A campaign with nothing that could air has delivered nothing, whatever its flight | A live campaign, days into its flight, with nothing attached | Its delivery is read | 0 delivered and every day in the series is 0 | `no-creative` | HTTP |
| **DEL-05** | Anything that has delivered is ended, never removed | The demo world: a banner that ended with 1.29L delivered, a live banner, a draft | Each is removed, and the live one is ended | Delivered ones are refused CAMPAIGN_HAS_DELIVERY and the deal’s total stands; the draft goes; End stops the live one today — no more serving, editing or resuming | `demo` | HTTP |
| **CR-01** | A file that cannot air is refused, and every failing check is named | The demo world | A 40-second, 86 MB, 640×360 video is offered as an L-band | The preview refuses it and each failure is listed separately, not summarised | `demo` | HTTP |
| **CR-02** | Status follows the checks — never set by hand | The demo world | A conforming file and a failing file are both saved | The first is ready (saving is the approval) and the second is refused at the door | `demo` | HTTP |
| **CR-03** | A creative that is running somewhere cannot be deleted | cr_1011 is attached to a live campaign | Someone deletes it | It is refused with CREATIVE_IN_USE and told what to do first | `demo` | HTTP |
| **CR-04** | A creative that has aired is archived, never deleted or handed to another advertiser — even once it is off every campaign | Freshfizz’s L-band (cr_1013) has aired on the cricket campaign; another Freshfizz L-band (cr_1014) never has | cr_1013 is taken off the campaign, then deleted, then moved to Tata; then archived; then cr_1014 is deleted | Delete and move are refused CREATIVE_HAS_DELIVERY; archiving works; the one that never aired can go | `demo` | HTTP |
| **REP-01** | Reporting splits by what we sell and by where it was measured | The demo world | The reporting schema is fetched | Partner is a dimension; platform, country and what-was-playing are not | `demo` | HTTP |
| **REP-02** | A split adds up to the unsplit total | The demo world | The same window is run once flat and once split by partner | The parts sum to the whole — reporting splits, it never blends | `demo` | HTTP |
| **MOCK-01** | Every scenario loads, and each one is a different world | A running server | Each named scenario is loaded in turn | All of them load, and their record counts differ as documented | `demo` | HTTP |
| **MOCK-02** | A reset re-issues the same ids, so a test can address a record by name | Any scenario | The demo world is loaded twice with bookings in between | cr_1011 is the Arena banner both times | `demo` | HTTP |
| **MOCK-03** | An unknown scenario is refused, and lists the ones that exist | A running server | A scenario nobody defined is requested | It is refused 422 and the hint names every real scenario | `demo` | HTTP |

## Creatives

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **CV-01** | The list carries what ad-ops sorts by, and nothing they do not | The demo world | The creatives list is opened | Added is a column and the raw file size is not | `demo` | Console |
| **CV-02** | Filtering by ad type shows exactly the ones of that type | The demo world | The list is filtered to L-band | The visible rows match the number of L-bands on file | `demo` | Console |
| **CV-03** | Upload asks for the files first, and works out what each one is | The upload page | A banner, an L-band, a ticker strip and a video spot are dropped together | No ad-type question comes first; each row names its own type and none fails | `demo` | Console |
| **CV-04** | A file that fails is read as the type it was meant to be: one red line on its row, every miss beside it | The upload page | A 1920 × 300 strip is dropped | It reads as a banner; its row says the size found beside the sizes taken, with Replace; its side sheet lists the check it missed; nothing can be saved | `demo` | Console |
| **CV-05** | Saving waits for the advertiser, leaves failing files out, and saving approves | Two passing files and one failing file on the upload page, named nothing that says whose they are | They are saved without an advertiser, then with Freshfizz and a website on each | Save is held, saying why on the button; then two creatives are saved ready, carrying the website — the failing one is not saved | `demo` | Console |
| **CV-06** | A file that fails offers the template for its type and a file that passes | The upload page | A banner of the wrong size is dropped | Its side sheet: Replace, the banner template and a banner that passes | `demo` | Console |
| **CV-07** | The preview is our own surface: light, split, with the advertiser stated first | The demo world | A creative is previewed | The player sits on one side and a record on the other, opening with the advertiser | `demo` | Console |
| **CV-08** | The one action the preview exists for is never out of reach | A creative preview | The sheet is measured | The call to action is on screen and Delete is not offered at all | `demo` | Console |
| **CV-09** | Putting a creative into a campaign happens in the sheet you are already in | A creative preview | Use in a campaign is pressed | The deal picker replaces the panel in place — no second modal opens | `demo` | Console |
| **CV-10** | A video creative previews as video, cropped to the shape it will air in | The demo world | An L-band video is previewed | A video element is on the stage with the L-band window cut out of it | `demo` | Console |
| **CV-11** | A live campaign with nothing attached says so where it is seen | A live campaign with no artwork | The deal is opened | Its state reads "No creative" rather than Live | `no-creative` | Console |
| **CV-12** | A typed ticker is refused by name until the player can draw type; a seeded one needs a fix | The demo world, whose library holds a typed Arena ticker | A line of text is posted as a ticker, and the seeded one is read | 422 TYPED_TEXT_NOT_YET for the post; the seeded record needs a fix, on the Typed text check | `demo` | HTTP |
| **CV-13** | Saving is the approval: a passing file is ready at once, and nothing approves or rejects | A banner that passes every check | It is saved, and the approve and reject routes the console used to have are called | Ready on save with one history line naming who saved it; both routes are gone and no reject reasons are offered | `demo` | HTTP |
| **CV-14** | Booking never waits on Slike: the campaign reads creative processing, then airs; a spot Slike could not encode cannot be booked | A spot still with Slike, and one Slike could not encode | The first is booked on pre-roll and Slike makes its copies; the second is booked | "creative processing" (flagged in the Campaigns room), then live; the second is refused CREATIVE_NOT_CLEARED — it needs a fix | `demo` | HTTP |
| **CV-15** | A corrected file goes on air the moment it is saved; the one it replaces is kept | The Arena banner (cr_1011), live on TOI FAST | A corrected file is saved and the player asks | The player is handed version 2 at once; version 1 is in the history, replaced by version 2 | `demo` | HTTP |
| **CV-16** | Only what a viewer meets makes a new version — and it airs at once | The live Arena banner (cr_1011) | Its name, labels, language and note change; then its website changes | The first edit stays version 1; the website is version 2, on air, with version 1 kept | `demo` | HTTP |
| **CV-17** | When the offer in a creative ends, it stops airing by itself | The live Arena banner (cr_1011), the only creative on a live campaign | Its offer-ends date is set to yesterday | It reads ended, its campaign has nothing to run, the player gets nothing from it, and it cannot be booked | `demo` | HTTP |
| **CV-18** | Archive keeps the library clean without taking anything off air | The Arena banner on a live campaign, and an unused banner | Both are archived, then the unused one is restored | The live one is refused with the campaign named; the unused one archives, cannot be booked, and comes back ready | `demo` | HTTP |
| **CV-19** | The file says what ad type it is — nobody has to pick before dropping it | Five files with nothing said about them | Each is previewed without a format | Strip → banner, 16:9 still → L-band, 120-px strip → ticker, 16:9 MP4 with sound → video spot; every type carries its own verdict | `demo` | HTTP |
| **CV-20** | A video spot is refused for what it is, with the number found beside the number needed | A 1080p H.264 spot with sound | It is offered silent, at 34 seconds, in HEVC, at 640 × 480 and at 12 fps | Each is refused on its own check; loudness is shown as measured and never refused | `demo` | HTTP |
| **CV-21** | A spot is processing until Slike answers, then ready on its own | A spot that passes every check | It is saved, Slike answers without copies, then with them | processing → RENDITIONS_REQUIRED → ready, with the copies recorded and no second step | `demo` | HTTP |
| **CV-22** | A creative only ever goes on a campaign of its own ad type | The live Arena 20s spot (cr_1023) | It is put on a banner campaign | Refused CREATIVE_WRONG_FORMAT, naming what the campaign plays | `demo` | HTTP |
| **CV-23** | The library speaks five statuses, and a creative that needs a fix opens on the fix | The demo world: a Hindi cut of the Punch spot that Slike could not encode (cr_1026) | The status filter is read, narrowed to Needs a fix, and the spot is opened | Ready · Processing · Needs a fix · Ended · Archived and no review queue; the sheet says what Slike said and its one act is Replace file | `demo` | Console |
| **CV-24** | Inside a campaign, a file of another ad type is named for what it is and never attached | A video-spot campaign being built for Tata | Upload new is used with a spot and a banner | The banner row says it is a banner; only the spot is offered to the campaign | `demo` | Console |
| **CV-25** | A creative that needs a fix is fixed in its own sheet; the new file goes to Slike and airs when it is done | The Punch spot Slike could not encode (cr_1026) | Replace file is pressed in its sheet and a passing spot is dropped and saved | The sheet never closes; the creative is version 2 — processing, then ready once Slike answers | `demo` | Console |
| **CV-26** | When Slike cannot encode a new file, it needs a fix and says why — the version on air carries on | The live Arena 20s spot (cr_1023) | A new file is saved and Slike cannot encode it; then another file is saved and Slike makes its copies | Version 1 airs throughout; version 2 needs a fix in Slike’s words; version 3 replaces it and airs when Slike answers | `demo` | HTTP |
| **CV-27** | A new version goes on air at once; a spot’s waits for Slike while the old one airs | The live Arena banner (cr_1011) and the live Arena 20s spot (cr_1023) | Each gets a new file, and Slike reports the new spot | The banner is on version 2 with nothing waiting; the spot keeps version 1 on air until Slike answers, then version 2 airs | `demo` | HTTP |
| **CV-28** | Upload ends on the campaign: the advertiser comes from the file names, the bar fills every ticked file, Save approves | Two Freshfizz L-bands, named the way an agency sends them | They are dropped, every file ticked and Hindi set from the bar, they are saved and added to the cricket L-band | The Advertiser field reads Freshfizz on its own; both carry Hindi; the cricket campaign is offered, and its page opens rotating three creatives | `demo` | Console |
| **CV-29** | A creative uploaded under the wrong advertiser is moved from its own sheet, behind a confirm naming both — never once it has aired | Freshfizz’s spare L-band (never aired, on nothing) and Freshfizz’s cricket L-band (aired, then taken off its campaign) | The spare one’s advertiser is changed to Tata Motors; then the aired one is opened | Our dialog names both advertisers before anything moves, and the sheet then reads Tata Motors; the aired one offers neither Change nor Delete | `demo` | Console |
| **CV-30** | A campaign chosen before saving takes the files of its type, and the page ends on its Creatives & rotation card | A Freshfizz L-band and a Freshfizz banner, dropped together | The cricket L-band is chosen under Add to campaign, then they are saved | The field says it takes 1 of 2; both are saved; the cricket campaign opens with the L-band added, and the receipt says the banner is in the library | `demo` | Console |
| **CV-31** | The bar fills only the ticked files that pass, and removes the ticked ones; a row opens in the side sheet, and what is set there shows on the row | Two passing files and a banner of the wrong size | All three are ticked and a bare address set from the bar; then the failing one is ticked alone and removed; then a row is opened and Hindi set in its sheet | Both passing files carry the full https:// address and the failing one nothing; it goes on Remove; the row’s Open opens it, and it reads Hindi once the sheet closes | `demo` | Console |
| **CV-32** | Saving clears the ticks, and the Creatives room lists the newest first — what was just uploaded is at the top | Two passing files, both ticked | They are saved, then the Creatives room is opened | The selection is cleared as soon as saving starts; the room’s first rows are the two just saved, newest first | `demo` | Console |

## Deals

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **DL-01** | The list shows every deal with its dates and its state | The demo world | Deals is opened | Three deals are listed, and the columns carry the dates ad-ops sorts by | `demo` | Console |
| **DL-02** | Typing narrows the list without losing the caret | The demo world | An agency name is typed into the search box | The list narrows to one and the box still has focus | `demo` | Console |
| **DL-03** | The date filter answers "what is running now" | The demo world | The running-now preset is chosen | Only the deals live today remain, the chip lights up, and Clear appears | `demo` | Console |
| **DL-04** | With nothing sold, the list says so instead of showing an empty grid | Nothing sold yet | The console opens | An empty state is shown rather than a table with no rows | `empty` | Console |
| **DL-05** | New deal uses our own controls throughout | The demo world | The new-deal sheet is opened | There is not a single native select in it, and the value field is a number with a unit beside it | `demo` | Console |
| **DL-06** | A value is entered as a number and a unit, and read back in full | The new-deal sheet | 25 is typed with Lakh chosen | The exact figure is spelled out, and the deal stores 25,00,000 rather than the string | `demo` | Console |
| **DL-07** | Dates come from the one range calendar, not a second date control | The new-deal sheet | The date picker is opened and a tentpole is chosen | The shared range calendar opens and sets both ends of the flight | `demo` | Console |
| **DL-08** | The deal dossier states the commercial facts, not the schema | The demo world | A deal is peeked at | It says who it is bought through and how each campaign is sold, in ad-ops words | `demo` | Console |
| **DL-09** | A campaign is a page under its deal, with its acts in the sticky head | A booked campaign | It is opened from the deal's list | The page carries its name, its state, Edit · Pause (End or Remove behind ⋯), what airs and how it is going — no drawer | `demo` | Console |
| **DL-10** | A campaign nothing in the Player Console asks for reads “Not placed”, and says where it is missing | A live banner on MensXP, whose live players carry no Campaign Console line | Its page is opened | The status is Not placed, the record says so over HTTP, and the page names the gap | `not-placed` | Console |
| **DL-11** | A deal is edited, closed or cancelled from its page — Close greys out while anything on it can still run | Arena’s live deal, with campaigns still running | Its ⋯ is opened; Edit deal adds a PO; then Cancel deal is confirmed | Edit opens the deal sheet filled in and the PO lands in the history; Close is greyed with how many can still run; after Cancel the pill reads Cancelled, Add campaign is gone and nothing on it reads Live | `demo` | Console |

## Before pilot — on screen

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **PUI-01** | Every screen has an address: Back works, reload stays, and the head shows the id | The Deals room | A deal row is opened, the page is reloaded, then Back is pressed | The address is #deal/ag_1006 and the head carries its id; reload lands on the same deal; Back returns to #deals | `demo` | Console |
| **PUI-02** | A pasted address opens the thing it names | A fresh tab | Addresses for a campaign, its editor, a new campaign on a deal, the Reports room and the Deals room are opened | Each opens on its own screen — never Campaigns by default | `demo` | Console |
| **PUI-03** | Unsaved edits to a booked campaign are never thrown away without asking | The Arena banner open in the editor with its name changed | Deals is clicked; the question is answered with Enter; then the page is reloaded | It asks “Leave without saving 1 change?” with Keep editing focused — Enter keeps the edit — and reload asks the browser’s own question | `demo` | Console |
| **PUI-04** | The New deal dialog survives a menu’s Escape, a stray drag and a backdrop click | The New deal dialog with a name typed | The Advertiser menu is opened and Escape pressed; a drag from the name field ends on the backdrop; the backdrop is clicked | Escape closes only the menu; the drag closes nothing; the click asks “Discard what you typed?” and Keep editing keeps it | `demo` | Console |
| **PUI-05** | A double press books once | A banner ready to book on Arena’s deal, and the New deal dialog filled in | Book campaign and Create deal are each pressed twice in a row | One campaign and one deal exist; the pressed button read Booking… while it worked | `demo` | Console |
| **PUI-06** | When the server can’t be reached, the console says so — and picks up when it answers | A banner in the editor whose zone check has answered | The server stops answering and the goal is changed; then it answers again | One line under the band says it can’t reach the server, the rail says it couldn’t check (never the old answer) and Book waits; then the line goes and the check runs by itself | `demo` | Console |
| **PUI-07** | The keyboard reaches everything: rows, menus, days; and names say what they are | The Campaigns room, then the editor and a report | A campaign row is opened with Enter; a menu is walked with the arrows and closed with Escape; the days and report tools are read | Enter opens the campaign; Down opens the menu and moves through it, Escape hands focus back; days and icon buttons have names and pressed states; heads are legible | `demo` | Console |
| **PUI-08** | Booked but not started reads Booked, and a deal’s delivery compares like with like | A banner booked today on Tata’s draft deal, starting in two days; Freshfizz’s deal with a live exclusive and a draft | The campaign, Tata’s deal and the Deals room are opened | Campaign and deal read “Booked · starts …”, not Live; Freshfizz’s row shows the exclusive’s delivery on its own, never “of 4L” | `demo` | Console |

## Before pilot — the 8 Dec UAT

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **PIL-01** | A creative that has ended never blocks the edit that replaces it | The Freshfizz L-band’s only creative, whose offer ended yesterday | Its replacement is added, then — with both ended — the campaign is renamed; then an ended creative is added | Adding the replacement and renaming both save; only adding an ended creative is refused | `demo` | HTTP |
| **PIL-02** | Contested turns are shared in proportion to what each campaign is still owed | Two campaigns sharing FAST on TOI and ET | 400 different sessions ask on the same day | Both campaigns get turns, each close to its share of what is owed per day left, and one session always meets the same one | `contended` | HTTP |
| **PIL-03** | An exclusive takes no goal | The Freshfizz exclusive, live | An edit sets a goal of 1,000 on it, and a new exclusive is booked with a goal | Both are refused with GOAL_NOT_FOR_EXCLUSIVE, and the exclusive stays live | `demo` | HTTP |
| **PIL-04** | A flight can’t be moved off a day that has counted delivery | The Arena banner on news and business, delivering since its first day | Its start is moved three days before today, and then its end to before yesterday | Both are refused with FLIGHT_CUTS_DELIVERY, naming the first or last counted day; moving the end later is fine | `demo` | HTTP |
| **PIL-05** | A creative’s own restrictions are checked — none can be one that never matches | The Arena banner on TOI and ET | Its creative is limited to a platform called fridge, a property called mars, Cricbuzz, dates that run backwards, or dates outside the flight | Each is refused with ATTACHMENT_INVALID, naming what it found | `demo` | HTTP |
| **PIL-06** | A flight that has already ended can’t be booked or activated | The Arena deal, which started eleven days ago | A banner is booked for last week; then saved as a draft and activated | Booking and activation are refused with FLIGHT_OVER; the draft saves | `demo` | HTTP |
| **PIL-07** | A date that isn’t a real day is refused at the door — and one bad write can’t take a room down | The demo world | A banner is booked to start 2026-12-01x; deals are made with banana, 30 Feb and a number as dates | Each is refused with DATE_INVALID naming what it found, and the Campaigns room still answers | `demo` | HTTP |
| **PIL-08** | A goal is a whole number of impressions under 100 crore | The Arena deal | Banners are booked with goals of 1.5, true, "lots", 1e400 and 2,000 crore | Each is refused — GOAL_INVALID or GOAL_TOO_LARGE — and nothing is stored as Infinity | `demo` | HTTP |
| **PIL-09** | Targeting only takes what we sell — never quietly widened | The Arena deal | Banners are booked on no streams, on-demand, a property called mars, a country called Atlantis, a day called funday, a brunch daypart, and Special Live in the evening | Each is refused by name — STREAM_REQUIRED, STREAM_UNKNOWN, PROPERTY_UNKNOWN, COUNTRY_UNKNOWN, DAY_UNKNOWN, DAYPART_UNKNOWN, DAYPART_NOT_ON_SPECIAL | `demo` | HTTP |
| **PIL-10** | Everything else at the edge: offer dates, deal values, Slike’s URLs, and nothing answers in HTML | The demo world | An offer date is sent as 24/12/2026; a deal is valued "lots"; Slike answers with a javascript: copy; a body is not JSON; a route does not exist | Each is refused in JSON with its rule, and the offer date is left as it was | `demo` | HTTP |
| **PIL-11** | A deal’s totals compare like with like | Freshfizz: a live exclusive and a 4 lakh draft. Arena: booked impressions campaigns | The deals are fetched | Freshfizz has no impressions goal and its exclusive’s delivery stands on its own; Arena’s goal is the sum of its booked goals | `demo` | HTTP |
| **PIL-12** | The VAST answer carries an Impression and an AdServingId, always | The Arena 20s spot on TOI pre-roll, whose creative carries no agency impression pixel | The pre-roll line asks twice | Each answer has our own Impression (which answers 204 and counts nothing) and its own AdServingId | `demo` | HTTP |
| **PIL-13** | The same booking sent twice within seconds is one booking | The demo world | A deal is created twice with the same body, and a banner is booked twice the same way | The second of each gets the first answer back (marked replayed); one deal and one campaign exist | `demo` | HTTP |
| **PIL-14** | One clock: the console’s day is the Indian day | Any moment | The Campaigns room is asked what day it is | It answers the date in India — the same day serving uses | `demo` | HTTP |

## Across the console

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **PL-01** | Every screen paints without a console error | The demo world | Deals, a deal, creatives and reports are each opened | Nothing is logged as an error and nothing throws | `demo` | Console |
| **PL-02** | The console never uses a browser dialog | The demo world | A destructive action is started from a listing | Our own dialog appears and the browser is never asked to confirm | `demo` | Console |
| **PL-03** | Every date range in the product goes through the one calendar | The demo world | A date range is opened in the deal sheet and again in a listing filter | Both are the same control, and no native date input exists anywhere | `demo` | Console |
| **PL-04** | Screens speak to the backend only through the API layer | The demo world | The transport is stood in front of and the console is driven | Every request passes through it — no screen reaches for a URL of its own | `demo` | Console |
| **PL-05** | Big numbers are said the way ad-ops says them, with the exact figure on hover | The demo world | A deal value is read from the list | It is shown in lakh or crore shorthand and carries the exact number in its title | `demo` | Console |
| **PL-06** | A scenario swap changes the console without a restart | The demo world on screen | The world is reset to the empty scenario and the page reloaded | The console reflects the new world immediately | `demo` | Console |

## Polish — the 8 Dec UAT

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **POL-01** | Every refusal carries a hint — the bare codes the UAT found now say what was found and what to do | A deal sent without dates, an unknown rate, a blank advertiser, an unknown ad type, a check with no file, a creative archived twice and one restored that never was | Each is sent | Each is refused 422 with its code and a hint in plain words — none reads undefined or Invalid Date | `demo` | HTTP |
| **POL-02** | A flight edited by half moves only that half; an emptied date is named and found nothing | The Christmas week L-band, a draft flying 17–24 Dec on the Freshfizz deal | Only its start is moved, then its end is emptied, its start cleared, its end put before its start, and its end pushed past the deal | The move keeps the end; each refusal names the field and what it found in words (“found nothing”, “ends 15 Dec”) — never undefined or Invalid Date | `demo` | HTTP |
| **POL-03** | The CSV keeps its dates as ISO — the one place a machine reads them | A report by Date | It is exported | Every day row (after the header, before the Total) starts with a YYYY-MM-DD day | `demo` | HTTP |
| **POL-04** | An ad type inside a sentence keeps its own spelling — an L-band, banners, video spots | The uploader’s last step for an advertiser with no campaign, a file of the wrong type, and the inline upload sheet | Each is painted for L-bands and banners | They read “L-bands or banners”, “an L-band”, “Upload L-bands”, “Drop L-band files” — never l-band | `demo` | Console |
| **POL-05** | A report by Date reads its days as 27 Nov, like every other screen | The Arena banner’s report, opened from its campaign page | It is run | The Date column reads “27 Nov”, not 2026-11-27 — the day the server sent, in the words every screen uses | `demo` | Console |
| **POL-06** | The reports room has one name — Reports in the band, New report from a deal and from a campaign | The Arena deal and the Arena banner | Each page is opened | The deal head and the delivery card both offer New report, and it opens the report builder called New report | `demo` | Console |
| **POL-07** | A page opens at its top — leaving the editor for the campaign does not keep the editor’s scroll | The Arena banner open in the editor, scrolled to the bottom | The editor is painted again, then hands over to the campaign page, as it does after booking or saving | Painted again, the editor keeps where you were; the campaign page opens at its top | `demo` | Console |
| **POL-08** | The campaign page leads with its facts — the player is half the column and Terms sits above the fold | The Freshfizz L-band through the cricket | Its page is opened at 1440 × 900 | The player is at most half its card wide and the Terms card’s facts start inside the first screen | `demo` | Console |
| **POL-09** | An overlay’s preview draws no player controls over it — the band’s base line stays readable | The Freshfizz L-band, the Arena banner, and a ticker | Each is previewed on the stage | No play bar is drawn over the L-band, the banner or the ticker; the spot’s placeholder and a pause still show the player | `demo` | Console |

## Reports

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **RP-01** | Saved reports open with delivery already on screen | The demo world | Reports is opened | The saved reports are listed, delivery by day among them | `demo` | Console |
| **RP-02** | Distribution partners are reportable; screens and countries are not | The reports screen | The available splits are read | Partner is offered, and platform, country and what-was-playing are absent | `demo` | Console |
| **RP-03** | The date range lives on the report, not among the filters | The reports screen | The filter row is inspected | There is no second date control competing with the range at the top | `demo` | Console |
| **RP-04** | With nothing delivered, reporting says so rather than showing zeroes | Nothing sold yet | Reports is opened | An empty state appears instead of a grid of noughts | `empty` | Console |
| **RP-05** | Export carries the report you are looking at | A report on screen | The export link is built | It carries the same window and the same splits, through the one API layer | `demo` | Console |

## Serving a live stream

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **SV-01** | A wired live surface gets one creative, with its schedule and how long the answer took | The demo world — the Arena banner runs on TOI FAST, all day | A TOI web viewer on the headlines channel asks at 3 pm | The answer is that banner, first at 30 s, not exclusive, in well under the player’s wait | `demo` | HTTP |
| **SV-02** | Nothing goes over an ad that is playing | The same viewer | The player says an ad is on screen | The answer is none, and says why | `demo` | HTTP |
| **SV-03** | On-demand viewing is answered none by name, not matched to a live campaign | The same viewer | The content type is vod | The answer is none with CONTENT_TYPE_NOT_SOLD | `demo` | HTTP |
| **SV-04** | A surface nobody wired in the Player Console gets nothing | MensXP has no live player carrying the console’s line | A MensXP viewer asks | The answer is none with SURFACE_NOT_WIRED, naming the surface | `demo` | HTTP |
| **SV-05** | An exclusivity campaign answers first and asks the player to hold the session | Freshfizz holds Special Live evenings on Cricbuzz | A Cricbuzz Android viewer on that series asks at 8 pm | The L-band is served with exclusive_session set | `demo` | HTTP |
| **SV-06** | Outside its daypart a campaign is not served — and Special Live has none | The Arena banner on TOI FAST, moved to evenings; the Freshfizz hold on Cricbuzz Special Live | A TOI viewer asks at 10 am and at 8 pm; a Cricbuzz Special Live viewer asks at 10 am | The banner answers only in the evening; the Special Live hold answers at any hour, because an event airs when it airs | `demo` | HTTP |
| **SV-07** | Without the kind of live, a campaign bought on one kind is skipped and said so — never guessed | Freshfizz bought Special Live only, on Cricbuzz evenings | The player asks without a content id or a live kind, then again saying the kind | First: none, with the campaign and the missing fact in the skipped list. Then: the L-band | `demo` | HTTP |
| **SV-08** | A request missing a fact is refused with the fields named | Nothing | An empty request is sent | 422 REQUEST_INCOMPLETE lists all six facts the player has to send | `demo` | HTTP |
| **SV-09** | The pre-roll break gets the video spot in the player’s own language, with every copy Slike made | The demo world — the Arena 20s spot runs before FAST and loop lives on TOI, ET and NBT | A TOI web viewer starts the headlines channel and the pre-roll line asks | A VAST 4.2 inline linear ad: 20 s, four progressive MP4s, the website as click-through; the overlay line still gets an overlay | `demo` | HTTP |
| **SV-10** | A pre-roll line nobody wired gets an empty answer, and a spot bought there reads not placed | Maharashtra Times carries the overlay line but not the pre-roll line | Its pre-roll asks, and a spot campaign is booked on it | Empty VAST with SURFACE_NOT_WIRED in the header; the campaign is "not placed"; JSON callers get the same | `demo` | HTTP |
| **SV-11** | An overlay carries the advertiser’s website when it has one | The Arena banner, with a website saved on it | The out-stream line asks | The creative in the answer carries it as click_url | `demo` | HTTP |
| **SV-12** | Each daypart is answered in its own hours — late night runs 11 pm to 6 am | Freshfizz holds Speaking Tree loops exclusively at late night; Arena runs a banner there in the afternoon | The loop asks at 23:30, 02:30, 05:59, 06:00 and 14:00 | Freshfizz answers all night, Arena in the afternoon, and nobody at 6 am | `demo` | HTTP |

## Soon — on screen

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **SUI-01** | A spot’s delivery card says how many were watched to the end, its taps, and when it was counted | The Arena spot before the news, whose creative opens a website | Its page is opened | Watched to the end and Taps sit under the bar with their rates; the foot says Counted to today; today’s bar is pale and marked so far | `demo` | Console |
| **SUI-02** | Behind is followed by what it needs a day and what it has been averaging | The Arena banner on NBT Live, behind | Its page is opened | Needs a day and Averaging sit under the bar, in exact figures | `demo` | Console |
| **SUI-03** | A report offers Completed and Taps as counted, Completion rate and CTR as derived, and says when it was counted | A new report | The columns are read, Completion rate and CTR are switched on, and it is run | No column says Views; the rates read as percentages; the foot says Counted by Slike to today | `demo` | Console |
| **SUI-04** | Needs attention keeps a paused campaign that owes impressions, and flags an oversold one | The Arena banner on NBT Live paused, and a banner booked far past what its zone offers | The Campaigns room opens on Needs attention | One row reads Paused — since today, what it owes — and the other Oversold — owed next to ≈ free | `demo` | Console |
| **SUI-05** | New deal chooses no advertiser for you and copies no deal’s name | The Deals room | New deal is opened and Create deal is pressed with a name but no advertiser | The advertiser reads Choose…, no field’s placeholder is an existing deal’s name or PO, and it asks for the advertiser | `demo` | Console |
| **SUI-06** | Every status is a dot and a word — paused, not placed and no creative included | The Arena deal’s campaigns, one of them paused | The deal page and a not-placed campaign’s page are opened | Each status carries its dot and no filled badge, in the table and in the page head | `demo` | Console |
| **SUI-07** | At 1024 px and at 200% zoom nothing falls off the page | The console at 1024×768, then at 720×450 (a 1440 screen at 200%) | Creatives, the editor with an evening daypart, the Campaigns room and a deal are opened | At 1024 the Creatives status column is whole and every daypart fits its card; at 720 no page scrolls sideways and the profile menu and Add creative are on screen | `demo` | Console |
| **SUI-08** | A field reached with Shift+Tab is never hidden under the sticky head | The Arena banner in the editor, scrolled so its Name sits under the head | Shift+Tab moves back into Name | Name is scrolled clear of the head | `demo` | Console |
| **SUI-09** | A long name shows whole on hover where it is cut, and a name field counts down to its limit | The Arena deal renamed to 110 characters | Its page head is hovered, the New campaign deal list is opened and hovered, and a campaign name is typed to 70 characters | Both carry the whole name as their title; the field shows 70/80 | `demo` | Console |

## Soon — the 8 Dec UAT

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **SOON-01** | A spot’s delivery carries how many were watched to the end, counted beside the impressions | The Arena spot before the news, part-way through its flight | Its delivery is read | It names its seat (pre-roll) and carries completed views — fewer than its impressions, more than none | `demo` | HTTP |
| **SOON-02** | Reports say Completed, not Views, and every rate is worked out from two counts and labelled so | The reporting schema, and a report by campaign with every column | The schema is read and the report is run | Impressions, Completed and Taps are counted; Completion rate and CTR are derived percentages that match the counts in the same row | `demo` | HTTP |
| **SOON-03** | Taps are counted only where a tap opens something | The Arena banner (its creative opens a website) and the Freshfizz L-band (none of its creatives does) | Their deliveries are read | The banner has taps, fewer than its impressions; the L-band’s are blank, not zero — nothing could be tapped | `demo` | HTTP |
| **SOON-04** | Behind says what it needs a day from here, next to what it has been doing | The Arena banner on NBT Live, behind | Its delivery is read | Its pace carries the impressions it needs a day for the days left, and its average over the complete days counted | `demo` | HTTP |
| **SOON-05** | Counts say when they were taken, and today’s are marked as so far | A campaign mid-flight and a report over the last 14 days | Its delivery and the report are read | Both carry the moment the counts were taken (today, not in the future); only today’s day in the series is marked so far | `demo` | HTTP |
| **SOON-06** | A paused campaign that still owes impressions stays in Needs attention, with the day it was paused | The Arena banner on NBT Live, behind | It is paused, then resumed | Paused, it is flagged paused with what it owes and when; resumed, it is flagged behind again | `demo` | HTTP |
| **SOON-07** | A zone booked past what its viewing offers is flagged Oversold in the room | A banner booked into FAST on TOI for next week with a goal far beyond what that viewing offers | The Campaigns room is read | It is flagged oversold with what it is owed beside the ≈ free room the counted viewing leaves; a small booking elsewhere is not | `demo` | HTTP |
| **SOON-08** | Pause and resume refuse moves that change nothing | A live campaign, a paused one, and one whose flight is over | The paused one is paused again, the live one is resumed, and the ended one is paused | ALREADY_PAUSED, NOT_PAUSED and FLIGHT_OVER — no history line for any of them, and the ended one stays ended | `demo` | HTTP |
| **SOON-09** | The CSV tells two campaigns apart and never hands a spreadsheet a formula | Two campaigns renamed to the same name, one starting with “=” | A report by campaign is exported | Each row carries its campaign id; the name is written with a leading quote so a spreadsheet shows it as text | `demo` | HTTP |
| **SOON-10** | A reset leaves nothing of the old world behind: no late answer from the stand-in Slike, and files kept per server | A spot whose bytes have just gone to the stand-in Slike | The world is reset before Slike answers, and a new spot takes the same id | The new spot is still processing after the old answer was due; the bytes landed in this server’s own uploads folder | `demo` | HTTP |
| **SOON-11** | A name that is too long is refused by the numbers, never cut quietly | A campaign, a creative and a deal | Each is given a name one character over its limit, then one at the limit | TEXT_TOO_LONG naming the field, the length found and the most allowed; at the limit the name is kept whole | `demo` | HTTP |
| **SOON-12** | A saved report must be one that can run | The saved reports | A report is saved with no setup, with a row that does not exist, with no columns, then a good one | REPORT_INVALID naming what is wrong each time; the good one saves and the list still reads | `demo` | HTTP |

## Trafficking an overlay on live

| ID | Case | Given | When | Then | Starts from | Where |
|---|---|---|---|---|---|---|
| **TRF-01** | A carousel is a fourth rotation, and a showing too short for two turns is refused by the numbers | The rotations and schedule the console offers, the Arena banner (10 s on screen) and the Arena spot | The banner is set to Carousel at 10 s each, then held 30 s at 15 s each; the spot is set to Carousel | Carousel is offered with its “each for” choices; 10 s on screen is refused naming both numbers; 30 s at 15 s is taken; a spot is refused — it plays one creative a break | `demo` | HTTP |
| **TRF-02** | Sequential is a real round robin: the player says which showing this is, and each one moves to the next creative | The Arena banner on TOI FAST with two banners, set to Sequential | One viewer’s player asks for showings 0, 1, 2 and 3, and then asks three times without saying which showing | The showings alternate A, B, A, B; without the count the viewer meets one creative and the answer says the count is missing | `demo` | HTTP |
| **TRF-03** | A carousel showing carries its creatives in turn, each for its seconds, and the next showing carries on from where it stopped | The Arena banner with two banners, 30 s on screen, a carousel at 10 s each | One viewer’s player asks for showings 0 and 1 | Each answer carries three turns of 10 s that alternate, the first being the creative named; showing 1 starts where showing 0 stopped | `demo` | HTTP |
| **TRF-04** | Live ops shows an overlay on cue — on a campaign set to take cues, where it runs, one cue at a time — and the player picks it up | The Freshfizz L-band through the cricket (exclusive, on Cricbuzz and TOI Special Live, set to take cues) and the Arena banner (not) | The banner is cued; the L-band is cued on Cricbuzz, cued again at once, and cued where it does not run; a player polls and asks with the cue | The banner is refused until it takes cues; the L-band’s cue is on air until its hold and the pick-up window pass, a second is refused naming when the first ends, a wrong property is refused naming where it runs; the poll finds the cue and the answer is that L-band, on cue | `demo` | HTTP |
| **TRF-05** | Taking cues is a setting of the campaign’s schedule, said in its history; a spot never takes cues | The Arena banner, timed only | It is switched to take cues, then cued on TOI FAST | The history reads “On cue Timed only → Also on cue” — the control’s own words; the cue is taken | `demo` | HTTP |
| **TRF-06** | The campaign page carries the run: rotation on the Creatives card, the clock on a Schedule card, edited where they sit | The Arena banner with its one creative | The campaign is opened, then its time on screen is changed on the page | Every rotation is greyed with the reason; the Schedule card draws the 30-minute view; the rail’s terms no longer repeat a frequency or a position; the new time is saved, redrawn, said in a receipt, and the history says it in the control’s words | `demo` | Console |
| **TRF-07** | Two creatives rotate on their rows — letters and arrows for a sequence, a carousel greyed until two turns fit, a weight edited on the row | The Arena banner with its spare animated banner beside it, in sequence, 5 s on screen | The second is moved first; Carousel is tried, the time on screen raised to 30 s, Carousel picked; then Weighted, with the first set to 70% | The rows read A, B and the view alternates them; the order is saved swapped; Carousel is greyed naming 5 s, then shows 3 turns of 10 s with an Each for; the weight is saved and the view says A 70% · B 30% | `demo` | Console |
| **TRF-08** | Show now on a live overlay that takes cues: one pick per place it runs; once shown, the card says what is on air and that place greys | The cricket L-band — live, set to also take cues, on Cricbuzz and Times of India Special Live | Show now is opened and Cricbuzz is picked, then the menu is opened again | The menu offers exactly the two places; the card reads “On air · Cricbuzz until …”; Cricbuzz is greyed with until when, Times of India still offered; the History card reads “Shown on cue — Cricbuzz · Special Live” | `demo` | Console |
| **TRF-10** | Show now is always on a live overlay’s card — greyed with the reason while it is timed only | The Arena banner — live, timed only | Its page is opened, then Also on cue is switched on | Show now is there, greyed, with “Needs Also on cue” beside it (and the full reason on hover); once on cue it is live | `demo` | Console |
| **TRF-09** | The editor draws the run the way the campaign page does — the Schedule, lettered rows with arrows and Limits, the carousel’s turn beside the rotation, the 30-minute view | The Arena banner with two creatives, in sequence, 30 s on screen, opened in Edit campaign | Carousel is picked, Also on cue switched on, then the time on screen cut to 15 s | Rows read A, B with ↑↓ and Open · Limits · Swap · Remove; Each for sits by the rotation and the view says 3 turns of 10 s; On cue is stored as a yes; at 15 s the editor says it fits one turn, in the controls’ units | `demo` | Console |
| **TRF-11** | A creative’s limits are a link on its row in every rotation, in the editor as on the page — no longer only behind a weight | The Arena banner with two creatives, rotating evenly, opened in Edit campaign | Limits is clicked on the first row, Times of India picked, Done | The sheet opens on an even rotation; the row then reads “Only Times of India”; saving keeps it | `demo` | Console |

## The smoke set

88 cases, one per rule that would make a demo embarrassing if it broke. `npm run test:smoke`.

- **BK-01** — A goal is a number and a unit, never a typed shorthand
- **BK-02** — One page: every section open, the act in the head, targeting is properties then viewing
- **BK-03** — The availability answer sits in view, not below the fold
- **BK-05** — No availability answer, or a zone already promised, means no Book — and the reason sits beside it
- **BK-06** — A clear zone books end to end from the head
- **BK-17** — The library shows only this advertiser’s creatives and counts the rest — nothing moves from here
- **BK-12** — Duplicate makes a new campaign from an old one — same everything, a flight from today
- **CP-01** — Every campaign on every deal is in one list, each saying where it stands
- **CP-07** — The console opens on Campaigns, on what needs attention, worst first
- **CP-14** — A campaign page lists what airs, each with Open · Limits · Swap · Remove, and keeps End campaign behind ⋯
- **CP-19** — An edit cannot put another advertiser’s creative on a campaign
- **CP-20** — A campaign that has delivered is ended from ⋯, never removed; one that never delivered is removed
- **CHG-01** — The editor’s list before Save is exactly what the history keeps
- **CON-01** — History is the last thing on every record — a full-width card on the deal and the campaign, the same rows at the foot of the creative’s sheet
- **INV-01** — Inventory is properties, viewing and time — never people
- **DEAL-01** — A deal keeps the billing facts an insertion order carries
- **DEAL-03** — A flight stays inside its deal — booking past the deal’s end is refused with both dates
- **DEAL-05** — Cancelling a deal stops everything on it and frees its zones — what it delivered stays
- **AV-01** — An open zone answers clear, and says it has no history rather than guessing
- **AV-02** — A promised zone refuses another deal, and names who holds it until when
- **AV-04** — Exclusivity cannot be promised over inventory already sold
- **AV-07** — A capacity shortfall warns — it never blocks the booking
- **AV-09** — Nothing is bought by name — a request naming an event is refused, never trimmed
- **CAP-02** — Free space comes from counted viewing in the asked hours, days and countries — not from what was already sold
- **DEL-01** — Counted delivery is deterministic — a reset never moves history
- **DEL-03** — Something booked today has delivered nothing — and booking never rewrites anyone’s past
- **DEL-05** — Anything that has delivered is ended, never removed
- **CR-01** — A file that cannot air is refused, and every failing check is named
- **CR-03** — A creative that is running somewhere cannot be deleted
- **CR-04** — A creative that has aired is archived, never deleted or handed to another advertiser — even once it is off every campaign
- **REP-01** — Reporting splits by what we sell and by where it was measured
- **MOCK-01** — Every scenario loads, and each one is a different world
- **CV-01** — The list carries what ad-ops sorts by, and nothing they do not
- **CV-03** — Upload asks for the files first, and works out what each one is
- **CV-05** — Saving waits for the advertiser, leaves failing files out, and saving approves
- **CV-07** — The preview is our own surface: light, split, with the advertiser stated first
- **CV-08** — The one action the preview exists for is never out of reach
- **CV-13** — Saving is the approval: a passing file is ready at once, and nothing approves or rejects
- **CV-15** — A corrected file goes on air the moment it is saved; the one it replaces is kept
- **CV-19** — The file says what ad type it is — nobody has to pick before dropping it
- **CV-23** — The library speaks five statuses, and a creative that needs a fix opens on the fix
- **CV-29** — A creative uploaded under the wrong advertiser is moved from its own sheet, behind a confirm naming both — never once it has aired
- **CV-30** — A campaign chosen before saving takes the files of its type, and the page ends on its Creatives & rotation card
- **DL-01** — The list shows every deal with its dates and its state
- **DL-05** — New deal uses our own controls throughout
- **DL-11** — A deal is edited, closed or cancelled from its page — Close greys out while anything on it can still run
- **PUI-01** — Every screen has an address: Back works, reload stays, and the head shows the id
- **PUI-03** — Unsaved edits to a booked campaign are never thrown away without asking
- **PUI-05** — A double press books once
- **PUI-06** — When the server can’t be reached, the console says so — and picks up when it answers
- **PUI-07** — The keyboard reaches everything: rows, menus, days; and names say what they are
- **PUI-08** — Booked but not started reads Booked, and a deal’s delivery compares like with like
- **PIL-01** — A creative that has ended never blocks the edit that replaces it
- **PIL-02** — Contested turns are shared in proportion to what each campaign is still owed
- **PIL-04** — A flight can’t be moved off a day that has counted delivery
- **PIL-07** — A date that isn’t a real day is refused at the door — and one bad write can’t take a room down
- **PIL-09** — Targeting only takes what we sell — never quietly widened
- **PIL-11** — A deal’s totals compare like with like
- **PIL-12** — The VAST answer carries an Impression and an AdServingId, always
- **PIL-13** — The same booking sent twice within seconds is one booking
- **PL-01** — Every screen paints without a console error
- **PL-02** — The console never uses a browser dialog
- **PL-03** — Every date range in the product goes through the one calendar
- **PL-04** — Screens speak to the backend only through the API layer
- **POL-01** — Every refusal carries a hint — the bare codes the UAT found now say what was found and what to do
- **POL-02** — A flight edited by half moves only that half; an emptied date is named and found nothing
- **POL-05** — A report by Date reads its days as 27 Nov, like every other screen
- **POL-08** — The campaign page leads with its facts — the player is half the column and Terms sits above the fold
- **RP-01** — Saved reports open with delivery already on screen
- **RP-02** — Distribution partners are reportable; screens and countries are not
- **SV-01** — A wired live surface gets one creative, with its schedule and how long the answer took
- **SV-09** — The pre-roll break gets the video spot in the player’s own language, with every copy Slike made
- **SV-12** — Each daypart is answered in its own hours — late night runs 11 pm to 6 am
- **SUI-01** — A spot’s delivery card says how many were watched to the end, its taps, and when it was counted
- **SUI-02** — Behind is followed by what it needs a day and what it has been averaging
- **SUI-04** — Needs attention keeps a paused campaign that owes impressions, and flags an oversold one
- **SUI-07** — At 1024 px and at 200% zoom nothing falls off the page
- **SOON-01** — A spot’s delivery carries how many were watched to the end, counted beside the impressions
- **SOON-02** — Reports say Completed, not Views, and every rate is worked out from two counts and labelled so
- **SOON-04** — Behind says what it needs a day from here, next to what it has been doing
- **SOON-05** — Counts say when they were taken, and today’s are marked as so far
- **SOON-06** — A paused campaign that still owes impressions stays in Needs attention, with the day it was paused
- **SOON-07** — A zone booked past what its viewing offers is flagged Oversold in the room
- **SOON-08** — Pause and resume refuse moves that change nothing
- **TRF-01** — A carousel is a fourth rotation, and a showing too short for two turns is refused by the numbers
- **TRF-02** — Sequential is a real round robin: the player says which showing this is, and each one moves to the next creative
- **TRF-04** — Live ops shows an overlay on cue — on a campaign set to take cues, where it runs, one cue at a time — and the player picks it up
- **TRF-06** — The campaign page carries the run: rotation on the Creatives card, the clock on a Schedule card, edited where they sit
