# Scope review — L-bands, tickers and video spots on live

*2 Dec 2026 · read as a senior PM who has trafficked direct-sold L-bands, tickers and spots on live news,
FAST and cricket. Every claim about the product names the file it was checked in. Figures are the
27 Sep – 26 Oct live counts in `OVERLAYS-ON-LIVE-GAP-ANALYSIS.md` §2.*

## The short of it

The booking core is right and better than most: clash rules that fail closed, exclusivity that owns
the whole zone, intake checks that refuse by name, statuses that say why nothing airs. What is missing
is the layer a live desk needs on day one — **pull everything off a stream in a minute, keep
competitors apart, and hand the client something billable.**

Two commercial calls matter more than any feature:

- **Sell overlays by time, not impressions, until Slike counts them.** Nobody counts an overlay
  impression today (`OVERLAYS…` §3: "an overlay impression is counted by nobody"). An L-band sold on
  impressions is a goal the platform cannot measure. Broadcasters sell L-bands per day, per match, or
  per show anyway. Sell exclusivity or sponsorship for a flight now. The impressions deal type for
  overlays waits for Slike's overlay events (ASK-SLIKE-ANALYTICS).
- **Spots earn first.** The player already plays pre-roll and Slike already counts it. **54% of live
  pre-roll opportunities go unfilled — 28 lakh a month.** A direct-sold spot fills them within weeks.
  An overlay needs a new renderer on four platforms.

## 1. Fix before anything airs (checked in the code)

| | What | Where | Size |
|---|---|---|---|
| 1 | **Cancelling a deal leaves its campaigns airing and holding the zone.** Only a deal can be cancelled. Availability and capacity skip campaigns whose *own* status is `cancelled`, which a campaign never carries. Serve checks only `c.status === 'live'`. A cancelled exclusive keeps airing and keeps refusing rivals. README line 450 says the opposite. The API can do this today, but the console has no Cancel. | `availability.js:96,134` · `reporting.js:361` · `serve.js` eligible filter | S |
| 2 | **One campaign takes every session.** Serve ranks by pace from the counted figure, which moves only when Slike's counts land. Between counts, the campaign furthest behind wins every request. In the `contended` world, where two campaigns share a zone and both are on track, 500 of 500 sessions went to one of them. On real traffic that means delivery in surges and running past goal. Fix: a weighted share by remaining need over remaining time, plus a provisional tally of answers kept only for pacing. | `serve.js` ranked sort | M |
| 3 | **The mock still invents.** Seeded overlay and spot impressions are split about 50% across YouTube, JioTV, Samsung TV Plus, Airtel and Facebook. Our overlays and spots play only in the Slike player on our own sites and apps, so half the demo's delivery sits where it could not have aired. Seed *On Platform* only for these slots. | `inventory.js` PARTNERS · `reporting.js` pickPartner | S |

Fixed on 2 Dec (this pass): delivery no longer counts days nothing could air. A flight can no longer
run outside its deal.

## 2. What the ad-ops desk hits in week one (ranked)

1. **A stop switch per stream and per property.** Breaking news, a tragedy, election counting under
   the model code: the desk needs "no ads on Times Now live" as one act, checked first in serve and
   written to the history. Today the desk can only pause one campaign at a time (`server.js` pause
   route). **S**
2. **Competitive separation.** Advertiser category is stored "to separate competitors", but nothing
   reads it (`availability.js`, `serve.js`). Maruti and Tata are both Auto in the fixtures. Auto, BFSI
   and telecom IOs carry separation clauses. At minimum, allow one advertiser per category per
   session in serve. A category exclusive can come later as a sold option. **M**
3. **A clearance for restricted categories.** Political ads need ECI/MCMC pre-certification. Real-money
   gaming and surrogate brands sit under ASCI codes. Decision 2 (saving is the approval) can stand: for
   these categories, saving asks for the certificate number. It is a field, not a review queue. **S**
4. **Tickers as typed text.** Today it is strips only (`TYPED_TEXT_NOT_YET`, `server.js` POST
   creatives). Ticker copy changes daily, in Hindi, Marathi and English, so every change becomes a
   design job. The renderer also needs a minimum rendered text height on a phone. A 120-px strip on a
   1080 frame draws about 22 px tall on a 360-px-wide phone, and **68% of live sessions are mobile.**
   Typed text belongs at the top of the player-team asks for tickers. **M (player)**
5. **Language in serve.** Creatives carry a language; serve never reads it (`serve.js`
   chooseCreative). A Marathi creative airs on an English stream unless someone restricts it by
   property. Serve should prefer a creative in the stream's language. **S**
6. **Make-goods.** The room already shows what an ended-short campaign owes (`book.js`), and
   Duplicate exists. "Book the make-good" is a Duplicate with goal = owed, linked to the original,
   zero-rated. **S**
7. **Money on the campaign.** The deal has value, rate type, PO and terms. A campaign has no rate,
   so there is no delivered value and no invoice line. Add a rate per campaign (CPM, or fixed per day
   or per match) and show delivered value. **S–M**
8. **Proof of play.** GroupM and Madison ask for dated captures per property and day, and an as-run
   log. Serve keeps no record of what it answered; write one, labelled *answered*, never *delivered*.
   Captures are player-side. **M**

## 3. Calls I would challenge (yours to make)

- **Named events (your 1 Nov call).** Cricket, elections and Budget day are sold by name. The reason
  for the call — events enter Slike's catalogue minutes before they air — is a catalogue problem.
  Register the event ahead as a window on a property's Special Live and bind the stream at go-live.
  Until then, an exclusive on Cricbuzz Special Live locks the whole property, all day, for the whole
  flight. That is too blunt to price.
- **Pixels on overlays (your 30 Nov call: spots only).** Agency IOs usually require a third-party
  impression tag for discrepancy checks, on display formats too. Revisit it once overlays are counted.
- **"An answer is never written down" (`serve.js`).** Pacing and an as-run log both need answers
  recorded. A tally used to pace, never shown as delivery, keeps principle 1 intact.
- **The frequency fact.** "N times in a 30-minute view" describes a view only **2.4% of live
  viewers** reach; the average is 2.48 min. Either say it against the median view or drop it.

## 4. Cut or defer for phase 1

- **FAST as an overlay surface.** FAST lives mostly on CTV and aggregator apps, and Slike saw 2,247
  CTV sessions in the month. Confirm how much FAST plays in our own players before selling it.
- **AMP as an overlay surface.** It is 1.7% of live sessions, in a restricted iframe.
- **Report-builder flexibility and saved reports** for two metrics. Agencies want a fixed client
  statement and the as-run log.
- **Sequential rotation and left-to-right crawl.**
- **Planning sales on the fit card at launch.** Capacity comes from what booked campaigns delivered,
  so every zone reads "no history" on day one. That is honest, but it is not a sales tool until
  opportunities are counted (Slike, ask G10).

## 5. Order I would run it in

1. **Now, console only (all S):** the cancel fix, the stop switch, language in serve, partner split out
   of overlay facts, make-good via Duplicate, the clearance field.
2. **With pre-roll go-live:** rate and delivered value, pacing in serve, competitive separation, the
   as-run log.
3. **With overlays:** sold by time and exclusivity first. From the player team: typed ticker, the
   legibility minimum, and the real L-band geometry per platform before anything is sold.
4. **Then:** named events, moments fired from the production desk (end of over, wicket), and mid-roll
   on live. Slike already sees 16.5 lakh live mid-roll requests a month, and over-break spots are
   what cricket sponsors buy.
