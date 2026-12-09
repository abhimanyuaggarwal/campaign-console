/* The inventory catalogue — what we have to sell.
   Live only: a campaign buys a property's live viewing by KIND — FAST, Special Live, loop lives —
   never a named stream (1 Nov 2026: events enter the Slike catalogue minutes before they air).
   Screens are still MEASURED (the request tells us the device) but are not targetable — with a
   stitcher, what reaches us about a device is whatever the stitcher chooses to pass on. */

export const PROPERTIES = [
  { id: 'toi', name: 'Times of India', short: 'TOI', kind: 'News', colour: '#C8102E' },
  { id: 'et', name: 'Economic Times', short: 'ET', kind: 'Business', colour: '#8A5A00' },
  { id: 'nbt', name: 'Navbharat Times', short: 'NBT', kind: 'News · Hindi', colour: '#0B5C8A' },
  { id: 'mt', name: 'Maharashtra Times', short: 'MT', kind: 'News · Marathi', colour: '#5B3E8E' },
  { id: 'st', name: 'Speaking Tree', short: 'ST', kind: 'Wellbeing', colour: '#1F7A5A' },
  { id: 'cb', name: 'Cricbuzz', short: 'CB', kind: 'Sport', colour: '#0F6B3C' },
  { id: 'tn', name: 'Times Now', short: 'TN', kind: 'News TV', colour: '#A02020' },
  { id: 'gn', name: 'Gadgets Now', short: 'GN', kind: 'Tech', colour: '#1D4E89' },
  { id: 'mx', name: 'MensXP', short: 'MX', kind: 'Lifestyle', colour: '#3A3A3A' },
];

/* WHERE THE STREAM WAS WATCHED — the syndication endpoints a live channel is distributed to.
   Reporting only: the partner is whoever served the viewer, measured per impression, never sold.
   "On Platform" is our own apps and sites; the rest are distribution deals. */
export const PARTNERS = [
  { id: 'onplatform', name: 'On Platform', weight: 0.50 },
  { id: 'youtube', name: 'YouTube', weight: 0.18 },
  { id: 'jiotv', name: 'JioTV', weight: 0.12 },
  { id: 'samsungtv', name: 'Samsung TV Plus', weight: 0.08 },
  { id: 'airtelx', name: 'Airtel Xstream', weight: 0.07 },
  { id: 'facebook', name: 'Facebook', weight: 0.05 },
];

/* Reporting only. Nothing here is a targeting control. */
export const PLATFORMS = [
  { id: 'desktop', name: 'Desktop', screen: 'web' },
  { id: 'mweb', name: 'Mobile web', screen: 'web' },
  { id: 'amp', name: 'AMP', screen: 'web' },
  { id: 'android', name: 'Android app', screen: 'app' },
  { id: 'ios', name: 'iOS app', screen: 'app' },
  { id: 'ctv', name: 'Connected TV', screen: 'tv' },
];
/* The surfaces an overlay can be drawn on (1 Nov 2026, user call): web, mobile web, AMP, Android,
   iOS. Connected TV is measured but has no overlay renderer, so it is not a surface. */
export const OVERLAY_PLATFORMS = PLATFORMS.filter(p => p.screen !== 'tv').map(p => p.id);

export const CHANNELS = [
  { id: 'toi24', name: 'TOI Headlines 24×7', property: 'toi' },
  { id: 'etnow', name: 'ET Now Business', property: 'et' },
  { id: 'mtvc', name: 'MiniTV Comedy', property: 'toi' },
  { id: 'nbtlive', name: 'NBT Live', property: 'nbt' },
];

/* SPECIAL LIVE — a named one-off with dates. Comes from the Slike catalogue, created minutes before
   it airs; reporting and serving know it by name, a campaign only ever buys the kind. */
export const EVENTS = [
  { id: 'indaus', name: 'India–Australia series', property: 'cb',
    starts: '2026-08-06', ends: '2026-08-28', time: '2:30 pm', kind: 'Cricket · 5 ODIs' },
  { id: 'budget', name: 'Budget 2026', property: 'et',
    starts: '2026-08-12', ends: '2026-08-12', time: '11 am', kind: 'Live coverage' },
  { id: 'polls', name: 'Election results', property: 'toi',
    starts: '2026-09-04', ends: '2026-09-05', time: '8 am', kind: 'Counting day' },
  { id: 'awards', name: 'Times Awards', property: 'toi',
    starts: '2026-08-22', ends: '2026-08-22', time: '7 pm', kind: 'Red carpet + show' },
  /* A season's worth, not a demo's worth — the console has to hold a real calendar. */
  { id: 'asiacup', name: 'Asia Cup', property: 'cb',
    starts: '2026-09-09', ends: '2026-09-28', time: '7:30 pm', kind: 'Cricket · T20' },
  { id: 'indeng_t', name: 'India–England Tests', property: 'cb',
    starts: '2026-10-01', ends: '2026-10-29', time: '9:30 am', kind: 'Cricket · 3 Tests' },
  { id: 'wpl', name: 'WPL Auction', property: 'cb',
    starts: '2026-08-19', ends: '2026-08-19', time: '3 pm', kind: 'Cricket · Auction' },
  { id: 'ranji', name: 'Ranji Trophy final', property: 'cb',
    starts: '2026-09-19', ends: '2026-09-23', time: '9:30 am', kind: 'Cricket' },
  { id: 'isl', name: 'ISL opening week', property: 'toi',
    starts: '2026-09-12', ends: '2026-09-18', time: '7:30 pm', kind: 'Football' },
  { id: 'usopen', name: 'US Open finals', property: 'toi',
    starts: '2026-09-12', ends: '2026-09-13', time: '1:30 am', kind: 'Tennis' },
  { id: 'gst', name: 'GST Council meet', property: 'et',
    starts: '2026-08-21', ends: '2026-08-21', time: '11 am', kind: 'Live coverage' },
  { id: 'rbi', name: 'RBI policy announcement', property: 'et',
    starts: '2026-08-26', ends: '2026-08-26', time: '10 am', kind: 'Live coverage' },
  { id: 'q1', name: 'Q1 earnings week', property: 'et',
    starts: '2026-08-17', ends: '2026-08-21', time: '9 am', kind: 'Markets' },
  { id: 'etglobal', name: 'ET Global Business Summit', property: 'et',
    starts: '2026-09-25', ends: '2026-09-26', time: '10 am', kind: 'Summit' },
  { id: 'startup', name: 'ET Startup Awards', property: 'et',
    starts: '2026-10-09', ends: '2026-10-09', time: '7 pm', kind: 'Awards night' },
  { id: 'ganesh_v', name: 'Ganesh visarjan — live', property: 'mt',
    starts: '2026-09-17', ends: '2026-09-17', time: '8 am', kind: 'Festival' },
  { id: 'dahi', name: 'Dahi Handi — Mumbai', property: 'mt',
    starts: '2026-09-05', ends: '2026-09-05', time: '10 am', kind: 'Festival' },
  { id: 'chhath', name: 'Chhath Puja ghats — live', property: 'nbt',
    starts: '2026-11-15', ends: '2026-11-16', time: '5 am', kind: 'Festival' },
  { id: 'bihar', name: 'Bihar polls — counting', property: 'nbt',
    starts: '2026-11-10', ends: '2026-11-10', time: '8 am', kind: 'Counting day' },
  { id: 'navratri', name: 'Navratri Garba nights', property: 'toi',
    starts: '2026-10-11', ends: '2026-10-19', time: '9 pm', kind: 'Festival' },
  { id: 'techsum', name: 'Gadgets Now Tech Summit', property: 'gn',
    starts: '2026-09-08', ends: '2026-09-08', time: '11 am', kind: 'Launch event' },
  { id: 'aarti_sp', name: 'Ganga aarti special', property: 'st',
    starts: '2026-08-29', ends: '2026-08-29', time: '6 pm', kind: 'Devotional' },
];

/* THE COMMERCIAL VOCABULARY.
   What an insertion order is written in: who the money comes from, how it was priced, when it is
   paid. Fixed lists rather than free text, because these are the words reconciliation searches on. */
export const CATEGORIES = ['Auto', 'FMCG', 'BFSI', 'Telecom', 'Retail & e-commerce',
  'Travel', 'Media & entertainment', 'Education', 'Health', 'Real estate', 'Technology', 'Other'];

// the buying agencies a seller types most often — a suggestion list, never a closed set
export const AGENCIES = ['GroupM', 'Madison Media', 'Dentsu', 'Publicis', 'Omnicom Media Group',
  'Havas', 'Interactive Avenues', 'Direct — no agency'];

export const RATE_TYPES = [
  { id: 'cpm', name: 'CPM', what: 'Priced per thousand impressions' },
  { id: 'fixed', name: 'Fixed fee', what: 'One price for the whole run' },
  { id: 'sponsorship', name: 'Sponsorship', what: 'Priced for owning the property outright' },
];

export const PAYMENT_TERMS = ['Advance', 'Net 30', 'Net 45', 'Net 60', 'Net 90'];

/* LOOP LIVE — an always-on feed that runs on a loop. No schedule, no end date; it is simply on. */
export const LOOPS = [
  { id: 'toilive', name: 'TOI Live Bulletin', property: 'toi', kind: 'News · 24×7' },
  { id: 'etmkt', name: 'ET Markets Live', property: 'et', kind: 'Markets · 9 am – 4 pm' },
  { id: 'cbscore', name: 'Cricbuzz Live Scorecard', property: 'cb', kind: 'Sport · match days' },
  { id: 'staarti', name: 'Speaking Tree — Live Aarti', property: 'st', kind: 'Devotional · dawn & dusk' },
  { id: 'tnlive', name: 'Times Now Live', property: 'tn', kind: 'News · 24×7' },
];

/* The three kinds of viewing a campaign can buy — each at property level (1 Nov 2026, user call):
   nothing is bought by name, because the catalogue is written minutes before a stream airs. */
export const STREAMS = [
  { id: 'fast', name: 'FAST Streams', live: true, by: 'property' },
  { id: 'special', name: 'Special Live', live: true, by: 'property' },
  { id: 'loop', name: 'Live Streams', live: true, by: 'property', hint: 'loop lives' },
];

export const REGIONS = [
  { id: 'india', name: 'India', countries: ['India'] },
  { id: 'sasia', name: 'South Asia', countries: ['Sri Lanka', 'Bangladesh', 'Nepal', 'Bhutan', 'Maldives'] },
  { id: 'me', name: 'Middle East', countries: ['UAE', 'Saudi Arabia', 'Qatar', 'Kuwait', 'Oman', 'Bahrain'] },
  { id: 'apac', name: 'Asia Pacific', countries: ['Singapore', 'Malaysia', 'Indonesia', 'Thailand', 'Philippines',
    'Hong Kong', 'Japan', 'Australia', 'New Zealand'] },
  { id: 'eu', name: 'Europe', countries: ['UK', 'Ireland', 'Germany', 'France', 'Netherlands', 'Italy', 'Spain', 'Switzerland'] },
  { id: 'na', name: 'North America', countries: ['USA', 'Canada'] },
  { id: 'africa', name: 'Africa', countries: ['South Africa', 'Kenya', 'Nigeria', 'Tanzania'] },
];

/* Plain names, with the hours as a separate field so a chip can carry the name and whisper the time
   rather than making someone read "Prime · 6pm–11pm" as one word. */
/* Tentpoles advertisers plan around — a shortcut jumps the flight to the window each one is bought
   in. Dates are the 2026 calendar the seed universe lives in. */
export const MOMENTS = [
  { id: 'iday',     name: 'Independence Day', emoji: '\ud83c\uddee\ud83c\uddf3', starts: '2026-08-13', ends: '2026-08-16' },
  { id: 'ganesh',   name: 'Ganesh Chaturthi', emoji: '\ud83d\udc18', starts: '2026-09-12', ends: '2026-09-17' },
  { id: 'festive',  name: 'Festive Sale',      emoji: '\ud83d\udecd\ufe0f', starts: '2026-09-20', ends: '2026-10-06' },
  { id: 'dussehra', name: 'Dussehra',          emoji: '\ud83c\udff9', starts: '2026-10-18', ends: '2026-10-20' },
  { id: 'diwali',   name: 'Diwali',            emoji: '\ud83e\ude94', starts: '2026-11-06', ends: '2026-11-10' },
  { id: 'nye',      name: 'New Year',          emoji: '\ud83c\udf86', starts: '2026-12-29', ends: '2027-01-01' },
];

export const DAYPARTS = [
  { id: 'all', name: 'All day', hours: '' },
  { id: 'morning', name: 'Morning', hours: '6am – 12pm', from: 6, to: 12 },
  { id: 'afternoon', name: 'Afternoon', hours: '12pm – 6pm', from: 12, to: 18 },
  { id: 'prime', name: 'Evening', hours: '6pm – 11pm', from: 18, to: 23 },
  { id: 'night', name: 'Late night', hours: '11pm – 6am', from: 23, to: 6 },
];

/* A FAST channel runs to a break pattern we set once, per channel. Shown at booking so a seller
   knows what they are getting; never editable from a campaign, because it belongs to the channel. */
export const CHANNEL_SCHEDULE = {
  break_position: 'Rotates — every advertiser gets a turn',
  slots_per_break: 4,
  frequency: '1 per viewer per break',
  break_pattern: '120 seconds, every 12 minutes',
};

export const ALL = {
  properties: PROPERTIES, platforms: PLATFORMS,
  channels: CHANNELS, events: EVENTS, loops: LOOPS, streams: STREAMS, regions: REGIONS,
  categories: CATEGORIES, agencies: AGENCIES, rate_types: RATE_TYPES, payment_terms: PAYMENT_TERMS,
  partners: PARTNERS,
  dayparts: DAYPARTS, moments: MOMENTS, channel_schedule: CHANNEL_SCHEDULE,
};

/* Every named stream the catalogue knows, with the property that owns it — for reporting, and for
   serving when a content id names one. Never for buying. */
export const FEEDS = [
  ...EVENTS.map(e => ({ ...e, stream: 'special' })),
  ...LOOPS.map(l => ({ ...l, stream: 'loop' })),
  ...CHANNELS.map(c => ({ ...c, stream: 'fast' })),
];
export const feedsOf = (stream, propertyIds) => FEEDS
  .filter(f => f.stream === stream && (!propertyIds?.length || propertyIds.includes(f.property)));

export const countryList = () => REGIONS.flatMap(r => r.countries);
export const idsOf = list => list.map(x => x.id);
