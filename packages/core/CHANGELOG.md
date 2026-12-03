# @bustandeen/core changelog

Core has its own version. A change in a rule's result is at least a minor version and is listed under
"Rule changes" with its source.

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
