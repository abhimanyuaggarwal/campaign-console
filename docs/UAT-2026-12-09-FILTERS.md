# Campaign Console — UAT of the Looker filters, 9 Dec 2026 (evening)

The filters were rebuilt as Looker's the same day (user call: "make it like looker filters across the
project", commit 55f9e9d). This UAT walked them as the ad-ops desk would use them, on every surface that has
them: **Deals**, **Creatives**, **a deal's campaign list**, **the Campaigns room** (each tab) and **the report
builder**. The demo world was reset first, on a separate server so the console's own world stayed as it
was. Every act was a real mouse click at the control's centre, checked first that nothing covered it, or a
typed key. Everything at 1440 × 900 unless a width is given. The screenshots are on the walkthrough page
(artifact "Campaign Console UAT, 9 Dec 2026", third part).

## Verdict

The filters do what they say on every surface. On every listing, each filter's counts match the list:
*Any value* equals the rows shown, the values add up to it, and ticking a value alone leaves exactly the
count beside it. That held for 21 filter × listing pairs with no mismatch. The rest of the Looker grammar
works by mouse and by keyboard: is / is not, several values, Only, the ✕ on a box, Clear all, searching
inside a menu, and the date menu's periods and calendar. A report filter is the same control; an *is not*
filter is run, exported as `fx_`, saved, and reloaded intact.

Five faults were found and are fixed (F1–F5, commit b5d2bc0), with four UI cases and one changed
expectation to hold them. Two observations were left for a call (O9, O10); the call was "go ahead", and
both are built (see Open — closed the same evening).

## The walk

1. **Creatives at rest.** The bar reads Search · STATUS · AD TYPE · ADVERTISER · LANGUAGE · IN USE ·
   ADDED, each box *Any value* (*Any time* for Added). *15 creatives* and the pager *1–10 ‹ ›* sit at the
   right.
2. **Status by mouse.** A click on the box opens the menu under it, left edges aligned: *is │ is not*,
   *Any value 15*, then Ready 12 · Processing 0 · Needs a fix 3 · Ended 0 · Archived 0, with the zeros in
   grey. Ticking *Needs a fix* gives *3 of 15* and the box says *Needs a fix*. The menu stays open. Adding
   *Ready* gives *15 creatives*, and the box says *Needs a fix, Ready* in the order they were ticked.
3. **Only and is not.** Hovering a row shows *Only* where its count was. *Only* on Ready gives *Ready*,
   *12 of 15*. *is not* then gives *is not Ready*, *3 of 15*. Escape closes the menu and focus returns to
   the box. The box is tinted and carries its ✕, and *Clear all* has appeared. The ✕ puts *Any value*
   back, and *Clear all* goes away.
4. **The field's name** (the small label over the box) opens its menu too. A click anywhere else closes
   it.
5. **By keyboard.** Tab from the search lands on Status, and Enter opens it with focus on *Any value*. The
   arrow keys move down the values. Space ticks one and focus stays on it while the list repaints. Enter
   ticks the next. Escape closes, and Tab moves on to the box's ✕.
6. **Searching inside a menu.** Language has 11 values, so its menu opens with the caret in a search.
   Typing *hin* leaves only Hindi. ArrowDown goes from the search to Hindi. Ticking it gives *2 of 15*,
   and the search text survives the tick.
7. **The search and the counts.** Searching *freshfizz* with Hindi ticked gives *0 of 15*, *Nothing
   matches / No creative fits that search and those filters.* The Ad type menu then counts 0 everywhere,
   honestly. *Clear all* empties the search box and every filter box.
8. **The pager.** On page 2 (*11–15*), a filter goes back to the top: L-band gives 5 rows and the pager
   goes away.
9. **Added.** The periods run down the left (Any time · Last 7 days · Last 30 days · Last 90 days ·
   Custom range) with the calendar beside them. *Last 7 days* closes the menu, says so in the box and
   gives *3 of 15*. Two days on the calendar give *1 Dec – 3 Dec*; reopened, *Custom range* is lit. The
   calendar let me pick days after today. → **F3.** Opened from the keyboard, the menu put focus on the
   calendar's first day, not on the period in force. → **F5.**
10. **Leaving and coming back.** With Advertiser set to Tata Motors, I went to Deals and back. The box
    still said *Tata Motors*, tinted, with *5 of 15* and *Clear all*. A reload opens the list unfiltered.
    → **O9.**
11. **Deals.** FLIGHT → *Running now* gives *2 of 3*, and the Status menu then counts Live 2 and the rest
    0. The column under the filter is headed *Dates* while the filter over it says *Flight*, and every
    other table in the console says *Flight*. → **F4.**
12. **A deal's campaigns** (Arena — year-end push, 6 campaigns). Its own bar has Status · Ad type ·
    Flight. Status lists all eight campaign states with counts: Live 3 · Ended 1 · No creative 1 · Not
    placed 1, the rest 0. *Live* gives *3 of 6*. On the other deals (two campaigns or fewer, so no bar)
    the list is whole. The filter is still held, though, and would apply on the next deal with a bar.
    → **O10.**
13. **The Campaigns room.** Advertiser → *Freshfizz* and the tab counts follow: Needs attention 1 ·
    Live 1 · Upcoming 1 · Ended (none). The bar shows *1 of 5* only once it filters. On the Upcoming tab
    the filter is still set.
14. **A report.** *＋ Add a filter* → Property opens the Property menu at once. *is not* and then
    Cricbuzz give *is not Cricbuzz*, and the head's button reads *Run report* while the menu is still
    open. After the run, the CSV export address carries `fx_property=cb` (RP-06 checks that the file
    leaves the value out). I saved the report under a new name and reloaded it at its address: the box reads *is not Cricbuzz*,
    and the menu, reopened, has *is not* chosen and Cricbuzz ticked. The ✕ beside the field's name takes
    the filter away, and the stale note and *Run report* say the result no longer matches.
15. **What a screen reader hears.** The browser's accessibility tree named the Status box *STATUS* and
    the Ad type box *AD TYPE*: the field only, in capitals, never what it holds. → **F2.**
16. **Widths.** At 1440, with Status *is not Archived, Ended +1* and three advertisers ticked, the bar
    wraps. The pager dropped onto a line of its own at the far left, away from the count. → **F1.** At
    1280 and 1100 the bar wraps the same way. The room's bar fits on one line at 1100.

## Fixed in this commit

### F1. The count and its pager stay together, at the right
When the bar filled up (two set boxes, their ✕s and *Clear all*), the pager wrapped onto a line of its
own at the far left, 1,293 px from the count it pages. The count and the pager are now one group pushed
to the right, so a full bar wraps them together. `FLT-09`. Before the fix the case measured *not on the
count's line, 1,293 px short of the edge*.

### F2. Each box tells a screen reader its field and what it holds
The `<label for>` gave each box the field's name only, and the value was nowhere in it. A set box was
read as *STATUS*, and *Ready* only turned up as a hover description. Each box is now named
`Status: is not Ready`, `Ad type: Any value`, `Added: Last 7 days`, and the name is kept current
wherever the box's words are repainted. The label still opens the menu when clicked. `FLT-10`.

### F3. Added's calendar stops at today
A creative cannot be added tomorrow, yet every day to the end of the year could be picked, with the
tentpole dots on 29–31 Dec. The Added context now has `max: today`, the same bound the report's range
has. A flight's calendar still runs on into the future. `FLT-11`.

### F4. One word for a deal's dates: Flight
The Deals table's column was *Dates* under a filter named *Flight*. The deal page says *Flight*, and
so does every campaign table. The column is now *Flight*. `DL-01` now expects *Flight*.

### F5. A date menu opens on the period in force
A picker opens with focus on its chosen option, so the arrow keys work at once. A date menu's periods
sit in its rail, outside the list that was searched, so focus went to the calendar's first day instead.
It now lands on the lit period (*Any time*, *Last 7 days*, *Custom range*), and Enter on *Custom range*
goes on into the calendar. `FLT-12`.

## Seen, and right by design

- **Every status is listed, with its count; the zeros are greyed.** The statuses are a fixed list, so a
  status with nothing in it says 0 instead of disappearing.
- **A menu's counts are taken from what the other filters leave.** Under *is not Ready*, the Status menu
  still says Ready 12. Looker's faceted counts work the same way.
- **A report's values carry no counts.** A listing counts its own rows in the browser. A report's values
  come from the reporting schema, and counting them would mean running a query each time the menu
  opens. So the menu ticks values without numbers rather than show invented ones (principle 1).
- **A menu with no room below opens above its box.** In the report builder at 900 px high, the Property
  menu covers the Columns section above it. The box itself stays in view.
- **The deal page's Status menu has a search** (eight values). Every menu with more than seven values
  gets one.
- **In use offers is / is not**, even though *is not In use* is the same as *is Not used*. It is kept
  because every field uses the same control.
- **The ✕ resets the box to *is*; *Any value* keeps the is / is not already chosen.** The ✕ removes the
  filter. *Any value* only clears the ticks while you are still working in the menu.
- **The Campaigns room shows no count of its own until something is filtered,** and a tab with nothing
  left shows no number. The tabs already say how many.

## Open — closed the same evening

Both went ahead as recommended (user call, 9 Dec 2026). What was built follows each.

### O9. Filters do not travel in the address
Since 8 Dec every screen has an address (UAT P3), but a filter does not. A reload, or a link pasted into
a ticket, opens the list unfiltered. Within the session the filters stay put while you move around the
console. Looker writes its filters into the URL. Recommendation: the hash carries them after the screen,
`#creatives?status=needs+fix&adv=…` and `!` for *is not*, read on boot like the rest of the address. It
is a call because it widens the address scheme every screen shares.

**Built.** Each set filter rides after its screen by its field: `#creatives?q=arena&status=needs+fix&format!=lband&added=d30`.
`!=` is *is not*, values are joined by commas, and the date is its period (`flight=now`, `added=d30`) or a
range (`flight=2026-12-01..2026-12-31`). A filter change rewrites the address in place, so filtering
adds no Back steps. The address is the whole filter: what it does not name is *Any value*, and a field
the list has no filter for is dropped. The Campaigns room's tab is part of the screen
(`#campaigns/live?adv=Maruti+Suzuki`), because a link that opens on the wrong tab shows different rows.
Probed in headless Chrome with real clicks (24 checks: reload, Back, a pasted link in a fresh tab, junk in
the address, scroll kept), and held by FLT-13 and FLT-14.

### O10. A deal's campaign filter follows you onto the next deal
One filter holds the campaign list on every deal page. If you set *Live* on one deal, the next deal you
open is filtered to *Live* too. The box is tinted and the count says *N of M*, so you can see it, but
you did not ask for it there. The demo can't show this, because only Arena has more than two campaigns.
Recommendation: start each deal fresh, and keep its filter when you come back to the same deal with
Back.

**Built.** Opening a different deal starts its list unfiltered. The same deal opened again keeps what it
was left with, whether you come back by Back (the address carries the filter) or by the page's own way
in. A deal with two campaigns or fewer has no bar, so it never carries a filter. Held by FLT-15: two
drafts were added to Freshfizz's deal so that two deals have a bar. With the fix switched off, the case
fails: Freshfizz opened at *1 of 4*, filtered to *Live*.

## Checks run

- **Count probe**, in headless Chrome: on each of the 21 filter × listing pairs (Deals 2, Creatives 5, a
  deal's campaigns 2, the Campaigns room 3 × 4 tabs), *Any value* equals the list, the values add up to
  it, and each value alone leaves exactly its count. Language is the exception for the sum, because a
  creative can have several languages or none. No mismatches.
- **Real-input walk**: 3 scripts with a check at every step and about 30 screenshots. Every mouse
  click was hit-tested before it landed. The browser's accessibility tree was read for the boxes' names, and the bars were shot at 1440,
  1280 and 1100.
- `FLT-09` to `FLT-12` were added and `DL-01`'s expectation changed. Each would fail on the code
  before its fix. For F1 that was measured by putting the old markup back in the page; for F2–F5 the
  walk had already recorded the old behaviour.
- `TEST-CASES.md` was regenerated (235 cases). The full suite was run on a spare server (:4177), so the
  console's world stayed put: 234 / 234 in 482 s before F5, then 235 / 235 in 490 s after it.
- O9 and O10: a 24-check headless-Chrome probe with real clicks, reload, Back, a pasted link in a fresh
  tab and junk in the address; FLT-13 to FLT-15 added; FLT-15 was shown to fail with the O10 fix
  switched off. Full suite on :4177: 238 / 238 in 524 s.
