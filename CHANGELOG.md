# Changelog

Versions follow `v<semver>` tags (doc 12 section 5). During Phase 2 every group of merged tasks gets a
pre-release tag, `v1.0.0-alpha.N`, on the `main` commit that includes it. Store builds get
`v1.0.0-beta.N` and then `v1.0.0`. OTA updates are listed here with their update group id and get no
tag. Every entry names the `@bustandeen/core` version shipped.

The app is not released: these are development milestones, not builds for users.

## [Unreleased]

Core version shipped: 0.7.0 (web `d346e550`).

### Added

- The full Quran in the app: the Quran tab opens it, and Home has its Quran card again. The reader (one āyah, list or page), surah
  and juz lists, last place, daily goal, khatam, bookmarks, notes, hifz, two kinds of translation text from QuranEnc.com and
  listening to whole surahs with the screen off, and to one āyah or on from it with the text following. The text is Tanzil's, unchanged, and works offline. Download screens are a
  design only.
- `@bustandeen/core` 0.7.0 in the app, synced from the website by script and checked in CI. The Hijri date, the
  Today's tab and the zikr day now come from core's days; with no saved place they are still the phone's date (D29).
- A calm error screen when a screen crashes ("Something went wrong", Reload, Go to Home), on every screen so
  the rest of the app stays usable, in English and Bangla. Crash reports are prepared without any personal
  data (D21); release builds send them to the app's own server when one is configured.
- Today's tab prototype: the Hijri date with the days of its month, the English and Bengali dates, what is
  special today, what is coming and where the year is, in English and Bangla. Names and dates come from the
  website by script; every date is a labelled sample until the core package is synced (D23).
- Calendar month page, opened from the Today's tab: the month in the English or Hijri calendar with the other
  dates on each day, the chosen day, this month and the next three, with the week and weekend of the country.
  Sample dates, as above (D24).
- Calendar settings: which calendars to show and in what order, Islamic days, government holidays and national
  days, the weekend and the first day of the week. Saved on the phone under the website's keys (D25).
- Special-day page, opened from the Today's tab and the month page: the day's names and when it falls. Its meaning
  and references come later, each after it is verified (D28).
- API client: one typed client with a fresh token per request, fixed error types, a timeout and redacted
  development logs. It has no default server, never reaches production from a development build and never
  uses plain HTTP in a release build (P2-10).
- Outbox: writes made offline are kept in the encrypted database and sent once, oldest first, with the
  website's retry rules. One that waits 14 days is marked dead and kept, not dropped (P2-13, O19).
- Email sign-in (prototype), from the More tab, with the native Firebase SDK. The sign-in is kept through
  network and server errors and ends when the server refuses the account (D26).
- Zikr sync with the server, in development builds only until the core package gives the tracking day.
  Counts made before signing in are added to the account only after a yes (D27).

### Fixed

- Disabled buttons now look disabled everywhere.
- Laylat al-Bara'ah is marked on 15 Sha'ban only, as the website now has it.
- The Today's tab no longer takes its date from the zikr day, and the Hijri date and Islamic days
  have a day of their own, ready to change at Maghrib once a place is saved. Home's Hijri line follows
  the same day.
- Headings with transliteration letters use one font, and centred Bangla headings are centred.
- After an offline start, zikr kept on the phone is sent once the network is back, without leaving the app.

## [1.0.0-alpha.4] - 2026-11-26

Core version shipped: none yet.

### Added

- Settings on the More tab: theme, language, the daily zikr goal and grace days, a vibration switch and
  "Reduce animations" (Auto, On, Off), saved on the phone under the website's keys where it has them (D19).
- The zikr counter now has the website's full list of 11 zikr and its library of 21 adhkār in 6
  categories, copied from the website by script. Pick a zikr from "My zikr list", remove the ones you do
  not use (core zikr stay) and add more from the library (D20).

### Changed

- The zikr streak and the daily-goal moment follow the goal set in Settings instead of a fixed 100.
- The prototype review switches show in development builds only.

### Fixed

- The zikr counter's transliteration lost its last word on Android ("Allāhu Akbar" showed as "Allāhu").

## [1.0.0-alpha.3] - 2026-11-25

Core version shipped: none yet.

### Added

- Zikr counter, local and offline: the web's four starting zikr (text copied from the website), tap to
  count, undo, reset with a confirm, an optional target (33, 34, 99, 100 or custom) that counts down and
  marks a completed set, the daily goal moment at 100, haptics and motion for every action (reduce motion
  respected). Opens from the Home Zikr card, which now shows today's real count, else the streak, else
  the word (D18).
- Encrypted database migration `0001_zikr` (`zikr_day`, `zikr_unsent`), forward-only; outbox rows kept.

### Changed

- The vibration preference (`bustandeen_vibration`) is read at start.
- `ProgressRing` draws no dot when it is empty.

### Known gaps

- "Today" is the phone's calendar date until `@bustandeen/core` is synced; the streak is computed on the
  device until zikr sync exists. No sync, custom zikr, Log counts or zikr analytics yet.

## [1.0.0-alpha.2] - 2026-11-20

Core version shipped: none yet.

### Added

- i18n: English and Bangla through i18next, strings in `src/locales` (86 strings, 25 shared with the website's
  keys), live language switch, the phone language as the default, `npm run i18n:check` in CI (P2-06, D17).

## [1.0.0-alpha.1] - 2026-11-20

Core version shipped: none yet (`packages/core` is not synced; prayer data on Home is sample data).

### Added

- Expo SDK 58 app skeleton with Expo Router, a hello screen, CI (lint, format, typecheck, tests,
  dev-route check, Expo doctor) and a release manifest check (P0, P2-00).
- Folder structure and ESLint layer rules (P2-01).
- Theme system: web `dark` and `light` plus app-only `night` and `sand`, tokens, NativeWind styling
  (P2-02, decision D14).
- Text primitive with Bangla, English and Arabic handling (P2-03) and the UI primitives and dev gallery
  (P2-04).
- Home prototype: Layout B sky arc in the arch frame with sun and moon, forbidden times, current prayer,
  next prayer, iftar or suhoor, verse of the day, quick cards (prayer times, tracker, zikr, Quran,
  fasting), optional prayer row, plain-card option, Today's tab placeholder (P2-05).
- Encrypted local storage: SQLCipher database with Drizzle migration 0001, encrypted MMKV, key in the OS
  keystore, Android backup off, G7 passed (P2-07, D16).
- Theme and language are kept across restarts.

### Changed

- Night is the default theme for new users.

### Known gaps

- All prayer times, forbidden windows and progress numbers are sample data until Phase 3.
- No sign-in, sync or server calls yet.
