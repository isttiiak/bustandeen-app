# @bustandeen/core changelog

Core has its own version. A change in a rule's result is at least a minor version and is listed under
"Rule changes" with its source.

## 0.20.0

### Rule changes

- The night is counted from sunset to the next Fajr, no longer from ʿIshāʾ, for its middle (ʿIshāʾ's earlier end) and
  its last third (Tahajjud) (owner, 2027-01-02). In Dhaka the middle is about 40 minutes earlier and the last third
  about 30: on 2 January 2027 23:22 (was 00:02) and 01:21 (was 01:48). ʿIshāʾ still begins when it did and lasts until
  Fajr.
  - Sources: Ustadh Tabraze Azam, Ḥanafī (islamqa.org, SeekersGuidance 107403): the night is Maghrib to Fajr, ʿIshāʾ
    permitted up to its half and disliked after it without an excuse; Ustadh Fadi Qutub Zada, Ḥanafī (islamqa.org,
    Qibla.com 43841): the same night for Tahajjud's last third; Dr Waleed Basyouni (AMJA 22706); Shaykh Faraz Rabbani,
    Ḥanafī (SeekersGuidance, "What the Night Means"): the night begins as the sun's disc disappears, and night prayer is
    between ʿIshāʾ and Fajr. Sahih Muslim 612a: ʿIshāʾ up to the middle of the night. The books these answers quote were
    not opened.
  - From the sun's own sunset, not a Maghrib shown minutes later as a precaution (Bangladesh: 3).
  - Far north in summer ʿIshāʾ can begin after the middle. Then `getPrayerEndTime('isha')` and the timeline's ʿIshāʾ
    `endTime` are Fajr, `getIshaPhase` is never `best`, and Tahajjud does not open before ʿIshāʾ.
  - In the polar night (no sunset, though ʿIshāʾ and Fajr exist) the night is still counted from ʿIshāʾ.

Changed: `getNight` (`middle`, `lastThirdStart`), `getPrayerEndTime('isha')`, `getIshaPhase`, `getCurrentNaflWindow`,
`getMandatoryWidget` and `dayTimeline`, with and without a place. Unchanged: every other time, `getNight().start` (ʿIshāʾ)
and `end`. A client should not call the time before the middle ʿIshāʾ's "best": these sources call it permitted, and the
best earlier.

### Added

- `getNight().sunset`: the sunset that opened the night.
- `getIshaPhase().middle`: the middle of the night, or null when ʿIshāʾ begins after it; `getMandatoryWidget().isha`:
  that phase while ʿIshāʾ is the current prayer.

## 0.19.0

### New

- ʿAṣr until sunset (owner, 2027-01-02): best before the sun turns pale (Sahih Muslim 612d), on time until sunset
  (Sahih al-Bukhari 579), not to be delayed so late without a need (Sahih Muslim 622 blames waiting for it). The 17
  minutes before sunset stay our estimate of that moment.
  - `getPrayerFinalEndTime(prayer, times, place)`: ʿAṣr at sunset, ʿIshāʾ at the next Fajr, the others as
    `getPrayerEndTime`.
  - `getAsrPhase(times, now)`: `{ best, bestEnd, end }` from ʿAṣr until sunset, else null.
  - `getMandatoryWidget().asr`: that phase.
  - `getCurrentAndNextPrayer().currentEnded`: true from sunset until Maghrib begins.

No recorded answer changes: `getPrayerEndTime('asr')`, `currentMandatory`, `inForbiddenGap` and `dayTimeline` answer as
in 0.18.0. A client that calls ʿAṣr over when `currentMandatory` is null, or when `inForbiddenGap` is true, should use
`asr` and `currentEnded` instead.

## 0.18.0

### Rule changes

- Within 500 m of the border of Bangladesh, on both sides and on any phone, the default method and ʿAṣr school
  (`regionPrayerDefaults`, and so `getCalcMethod` and `getAsrMadhab` with nothing saved) are Bangladesh's: Karachi and
  Ḥanafī (owner, 2026-12-28). At the Myanmar border they were the worldwide default on a phone that is not on
  Bangladesh's zone, and since the minutes of 0.17.0 only go with Karachi, suhoor ended 3 minutes later than on a
  phone from Bangladesh. Who had the worldwide default there now gets: suhoor 3 minutes earlier, Fajr and iftar
  the same, Dhuhr 4 minutes earlier, ʿIshāʾ 0 to 10 minutes later, ʿAṣr 45 to 81 minutes later (all of 2027, at two
  points). A saved choice always wins. Nothing changes at the Indian border, where both are the same already, or further
  away. `regionCountry` and `countryAt`, and so the Hijri date, are unchanged.

A client that starts a setup screen from `getCalcMethod()` or `getAsrMadhab()` must read them after the place is saved,
not when the screen opens, or it saves the phone's country's default as the person's choice.

## 0.17.0

### Rule changes

- The zone of a place near the border of Bangladesh (`placeZone`, and so its clock, day, country, calculation defaults
  and suhoor and iftar minutes) comes from an outline of Bangladesh when the host's map answers `Asia/Dhaka`,
  `Asia/Kolkata` or `Asia/Yangon` there. The map was wrong up to 59 km inside Bangladesh, and up to 27 km outside. Within
  500 m of the line the phone's own zone decides, when it is one of the two countries' (owner, 2026-12-27). The minutes
  themselves are unchanged. Source of the border: OpenStreetMap (ODbL 1.0, `bangladeshBorder.generated.ts`).
- Within the same 500 m, on both sides and on any phone, Bangladesh's minutes for suhoor and iftar apply (owner,
  2026-12-27): the side is not certain there, and they are the careful answer for a fast. New: `timetableCountryAt(lat,
lng)`, the country to give `countryTimeAdjustments`. A client that called it with `countryAt` must switch, or its notes
  and timetables differ from the prayer times.
- A saved zone (`bustandeen_place_zone`) is corrected in the same way when it is read. Nothing has to be cleared.

A client that ships this version must credit OpenStreetMap, with a link to https://www.openstreetmap.org/copyright.

## 0.16.0

### Added

- `announcedHaramDays(inputs)`: the dates of Eid and Tashrīq that the country's announcements fix, from its own
  records, for leaving a fast logged there before the announcement out of the counts (owner, 2026-12-24). Same rule
  as `haramFast` on a `certain` day. No existing answer changes.

## 0.15.0

### Added

- `CalendarDay.certain`, the value `resolveHijriDay` already gives (since 0.12.0): false for a forecast day. An
  announced month's own record also covers its 30th before the next month is announced, so `record` alone could not
  tell that the month may still end on the 29th. No date changes, and the golden vectors are the same.

## 0.14.0

### Moved, rule unchanged

- `calendarMonth.ts`: `calendarDays` (a day with its weekday and its Gregorian, Hijri and Bengali dates), `monthDays`,
  `stepMonth`, `weekdayOrder`, `leadingBlanks`, `calendarWindow`, `monthInWindow` (the website's `calendarMonth.ts`).
- `bengaliCalendar.ts`: `bengaliDate`, `bengaliMonthLength`, the Bangladesh national calendar as Bangla Academy revised
  it in 2019 (1 Boishakh is 14 April). Month names and Bangla digits stay with each client.
- `calendarEvents.ts`: `dayEvents` and `upcomingEvents`. A country's holiday lists and national days are now passed in
  (`CountryDays`, or null); the website's `calendarEvents.ts` passes its curated ones. Content stays with each client.

### Golden vectors

- `fixtures/calendar.json`, recorded from the website v5.210.0 before the move: Bengali dates (January 2026 to April
  2028, plus the century leap-year cases) and month lengths; every day from October 2026 to April 2027 and every Hijri
  month from January 2026 to February 2028 in five Hijri settings; Gregorian and Bengali months; the grid helpers;
  the events of 2026 and 2027 under eight filters.

## 0.13.0

### Rule changes

- `clampOffset`, and so the person's own offset in `resolveHijriDay`, keeps -2 to +2 (was -1 to +1; 2 read as 0). Why:
  a country can announce a month two days from Umm al-Qura, which its records could already express but the person's
  own choice could not (owner, 2026-12-23, D42). Every answer for -1, 0, +1 and Automatic is unchanged. A client on an
  older core shows a stored 2 as plain Umm al-Qura until it updates.

### Golden vectors

- `fixtures/hijri.json`: new cases "user -2" and "user +2"; "user offset out of range" now holds 3 (was 2).

## 0.12.0

### Rule changes

- None in any existing answer. `HijriDaySource` gains `certain` (new field): true for the person's own offset and
  for a day the country's announced records fix (inside an announced month, or the days an announced record moves
  before it); false for Umm al-Qura alone and for a shift carried forward from an older record. Why: with Ramaḍān
  1448 announced a day late in Bangladesh and no Shawwāl record yet, 10 March 2027 resolves to 1 Shawwāl by forecast
  (Umm al-Qura's Ramaḍān has 29 days) though it may be the 30th fast. A fast is refused as ḥarām only on a certain
  day (owner, 2026-12-15).

### Moved, rule unchanged

- `fasting.ts`: `fastingDay(hijri, weekday)` (level, ḥarām id, recommended ids, caution ids: the decision behind the
  website's `getDayRuling`), `haramFast` and `ramadanWindow(fastDate, hijriOf)` (the website's `getRamadanWindow`
  without its `?preview=live` dev flag). Ids only; titles, details and references stay with each client. Sources:
  Bukhari 1991 (the two Eids), Muslim 1141 (Tashrīq), Bukhari 1985 (Friday alone), Tirmidhi 744 (Saturday alone),
  Tirmidhi 686 (day of doubt).
- `specialDays.ts`: `specialDayIds`, `SpecialDayId`, `RECURRING_SPECIAL_DAYS`, `NIGHT_SPECIAL_DAYS` (the website's
  `specialDayRules.ts`), whose "no fast on this day" now reads `haramFast`.
- Golden vectors in `fixtures/fasting.json`, recorded from the website v5.208.0 before the move: the fasting day and
  the special days for every Hijri month and day on every weekday (and with no Hijri date), and the Ramadan window
  every day from 15 Dec 2026 to 15 Apr 2027 for five Hijri settings; plus `certain` for 1 Feb to 15 Mar 2027.

## 0.11.0

### Rule changes

- `countryCodeFromName` (and so `autoHijriCountry`, the country whose moon-sighting records apply on Automatic) maps a
  profile country name from a static table, `PROFILE_COUNTRY_CODES` (the website's 59-country profile list, now
  exported from core and used by the website's Country select and flags), plus the browser's spelling of three of them
  ("Bosnia & Herzegovina", "Palestinian Territories", "Türkiye") that a pre-filled profile can hold. It no longer reads
  `Intl.DisplayNames`. Cause: on Hermes (the native app) there is no `Intl.DisplayNames`, so no name mapped and every
  profile country fell back to the zone (5 of the 11 recorded `country` answers were BD); on Node the reserved code
  `UK` named "United Kingdom" over `GB`, while the zone fallback (`Europe/London`) gave `GB`.
- "United Kingdom" is now `GB` (was `UK` on Node), the ISO 3166-1 code moon-sighting records use (the admin form asks
  for "ISO, e.g. BD"; the zone fallback already gave `GB`). A UK committee's records must be stored as `GB`.
- "Bosnia and Herzegovina", "Palestine" and "Turkey", names from the profile list that Node's ICU spells otherwise,
  now map to BA, PS and TR (before: no match, so the zone's country).
- A name outside the table (only possible for an account pre-filled from a saved place in another country) no longer
  maps through Intl: it falls back to the saved place's zone, which is where the name came from.
- `fixtures/hijri.json`: the `country` part is rerecorded (website v5.202.3) with seven more names; only "United
  Kingdom" changed. Every `resolve` and `today` answer is identical. A test replays the names with
  `Intl.DisplayNames` removed and gets the same answers.

## 0.10.0

- The Hijri date moved from the website, rule unchanged: `hijriOffset.ts` (`MoonSightingRecord`, `HijriYmd`,
  `HijriDaySource`, `HijriInputs`, `clampOffset`, `addDays`, `daysBetween`, `ummAlQura` with its one formatter and
  per-day cache, `recordShift`, `nextHijriMonth`, `resolveHijriDay` and the steps before a late or early record) and
  `hijriCountry.ts` (`autoHijriCountry`, `countryCodeFromName`). The order is unchanged: the user's own offset, then
  the country's moon-sighting records, then Umm al-Qura.
- `resolveHijriToday(inputs, now?)`: the Hijri date of the Islamic day (from Maghrib at the saved place, through
  `getIslamicDay`), from explicit inputs. It reads no Hijri setting: the host passes the user's choice, the country and
  the records. The website's `getHijriToday` gives the same date at every recorded moment.
- Golden vectors in `fixtures/hijri.json` (the first file in `fixtures/`, copied to the app by its sync): inputs and
  answers recorded from the website v5.202.1 on Node in Asia/Dhaka, replayed by `tests/hijri.test.ts`.

## 0.9.0

- `getNight(times, place?, now?)` (`prayerTimes.ts`): the night, from the ʿIshāʾ that opens it to the Fajr that closes
  it, with its middle (the Islamic midnight) and the start of its last third (Tahajjud). No rule changed: the night is
  still ʿIshāʾ to Fajr. Before 0.9.0 four copies of this math took last night's ʿIshāʾ as today's - 24 h and
  tomorrow's Fajr as today's + 24 h; with a place, `getNight` reads them from the place's real yesterday and
  tomorrow (`calcPrayerTimesForDay`).
- `getCurrentNaflWindow`, `getPrayerEndTime`, `getIshaPhase`, `getMandatoryWidget` and `getCurrentAndNextPrayer` take
  an optional trailing `place` and use `getNight`; `dayTimeline` uses it too. Without a place every answer is exactly
  as in 0.8.0 (released apps call without one). With a place, Home's Tahajjud window and Islamic midnight now always
  equal the Prayer Times timeline's: in 0.8.0 they differed before Fajr, since the timeline already used the real
  yesterday, by up to 40 s (Tahajjud) and 60 s (midnight) in Dhaka and London, and at the equinox 100 s and 150 s in
  Reykjavik and 200 s (Tahajjud) in Tromso.
- Measured size of the dropped shortcut (real day minus ±24 h), recorded in `tests/night.recorded.json` and
  `tests/dayTimeline.recorded.json`: up to 1 min in Dhaka in summer and winter and 2 min at the March equinox; London
  1 min in June and December, 2 to 3 min in late March and October; Reykjavik 1 min at the solstices, 5 min at the
  equinox; Tromso 1 min in December, 9 to 11 min at the equinox (no ʿIshāʾ or Fajr at all in June). The Islamic
  midnight moves by half of it, the start of the last third by a third (before Fajr) or two thirds (after Fajr), the
  end of the night by all of it. Every changed answer is listed in `tests/night.test.ts`.
- `getForbiddenWindows`'s comment now says what the code does: the third window is the 17 minutes before sunset, not
  ʿAṣr to Maghrib (comment only).

## 0.8.0

- `dayTimeline(times, place, now)` (`dayTimeline.ts`): the Prayer Times page's day timeline, moved from the website's
  `frontend/src/components/prayerTimes/timeline.ts`. No rule change. It gives the five prayers (with ʿIshāʾ's best end,
  the Islamic midnight, and before Fajr its final end), the three forbidden windows, sunset, and the Ishrāq/Ḍuḥā,
  Awwābīn and Tahajjud windows as dated entries with a stable `id` and `kind`, sorted by time, and no display strings:
  each host keeps its own words, keyed by id. Before Fajr the night that is ending is used, with ʿIshāʾ from yesterday's
  place day. The forbidden windows are taken from `getForbiddenWindows`, so Home and the timeline cannot differ (they
  already agreed to the millisecond). Every answer is recorded in `tests/dayTimeline.recorded.json`.

## 0.7.0

- The five days and the tracking day moved from the website, rules unchanged: `dayModel.ts` (prayer date, open
  prayer date, fast date, night, counter day and its range) with `getIslamicDay` from its `islamicCalendar.ts`, and
  `trackingDay.ts` (the day-start mode, the tracking day and its midday). The mode is read through the host's storage
  under `bustandeen_day_start_mode`. Every answer is recorded in `tests/dayModel.recorded.json`.

## 0.6.0

- Prayer times moved from the website's `frontend/src/utils/prayerTimes.ts`, rules unchanged: the place's day and
  times with its country calibration, ʿAṣr by school, the forbidden and nafl windows, ʿIshāʾ's preferred time, the
  current and next prayer, and `formatTime`. `adhan` stays a peer dependency (the host's copy). `formatTime` reads the
  language from the host (`CoreEnv.language`). Every answer is recorded in `tests/prayerTimes.recorded.json`.

## 0.5.0

- The prayer method and ʿAṣr school settings moved from the website's `frontend/src/utils/salatPrefs.ts` into
  `prayerSettings.ts`, rules unchanged: the saved choice, else the country's convention (saved place first, then the
  device), the one-time migration for people who had the old worldwide default, and the suggestion card's offer.
  Storage comes from the host (`kv`) under the web's key names. The tasbīḥ and guide switches stay on the website.
  Every answer is recorded in `tests/salatPrefs.recorded.json`.

## 0.4.0

- The place clock (`placeClock.ts`) and `getUserTimezoneOffset` (`timezone.ts`) moved from the website's
  `frontend/src/utils`: the zone and day of the saved place, the device's own day, and plain date arithmetic. The rules
  are unchanged. Two things now come from the host instead of the browser: storage (`kv`, for the saved place, its
  cached zone and a dismissed zone notice) and the zone map (`loadZoneLookup`; the website loads
  `@photostructure/tz-lookup` as before). Every answer is recorded in `tests/placeClock.recorded.json`.
- `resetZoneLookupForTests` is public so a host's own tests can start without the zone map.

## 0.3.0

- The country defaults moved from the website's `frontend/src/utils/countryDefaults.ts`, code unchanged: method and Asr
  school, national calibration, time zone to country. Every answer is recorded in `tests/countryDefaults.recorded.json`.
- `countryName` needs `Intl.DisplayNames`. A host without it gets the code back and must bring its own names.

## 0.2.0

- `calcQiblaBearing` moved from the website's `frontend/src/utils/qibla.ts`, code unchanged. Its first tests record the
  outputs from before the move.

## 0.1.0

- The package, its environment (`configureCore`) and its build. No rule has moved here yet.
