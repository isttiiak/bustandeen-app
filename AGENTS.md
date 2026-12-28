# AGENTS.md - Bustandeen app

Rules for every AI coding agent (Claude Code, Codex, Cursor, Copilot, Gemini and others) and a reference
for people. This is the one source: `CLAUDE.md` and `GEMINI.md` only point here. The workflow for people is in
[CONTRIBUTING.md](CONTRIBUTING.md).

The native Android and iOS app of **Bustandeen** (bustandeen.com), an Islamic worship companion: Expo, React Native,
TypeScript. It is a second client of the website's API. Android comes first. The app is not released yet.

- **The website is the behaviour spec** ([bustandeen-web-app](https://github.com/isttiiak/bustandeen-web-app), cloned as
  `../bustandeen`). Read its code before porting or changing a feature, not an old document.
- **It tracks and reminds; it never rules.** Where Muslims differ, it names the positions and the person chooses.
- People rely on it for their worship. When speed and correctness conflict, choose correctness.

Comments in the code also cite "doc 04", "D31" or "P2-10". Those are the maintainer's private notes: you do not need
them. Ask if one matters for your change.

## Hard rules

The code cites these by number: keep the numbers.

1. **`packages/core/` is read-only here.** It is a synced copy. Change a rule of prayer, days or the calendar in the web
   repository's `packages/core`; the maintainer syncs it. `npm run check:core` fails on any edit.
2. **The Quran text is verbatim.** Never edit or reformat anything under `assets/quran/`.
3. **No religious content from a model.** No Quran, hadith, duʿā, translation or ruling from memory. A citation is opened at
   quran.com or sunnah.com, with number and grade, and is added to the website first. The app copies it by script.
4. **A calculation needs a named method and a test for the exact case** (prayer times, fasting, Hijri, Qibla).
5. **There is no single "today".** See the table below. Never use one day in place of another. Always send
   `timezoneOffset`.
6. **The exact location never leaves the phone.** Foreground only, never in the background, never in logs. The one
   exception is the optional OpenStreetMap place name, rounded to 2 decimals.
7. **Rayhanah (cycle) data never goes** to friends, AI, logs, widgets, notifications or analytics.
8. **No ads, ad ID, trackers or remote push.** Reminders are local notifications.
9. **Never use the production API or a real account in development.** Development builds refuse it. Use the local server.
10. **No new dependency, permission or network host** without agreement in an issue first.
11. **Never commit secrets**: keystores, `google-services.json`, `GoogleService-Info.plist`, `.env` files, service accounts.
12. **Never run** `eas submit`, `eas build`, `eas update` or a force-push, and never publish, merge or tag. The maintainer
    does that.
13. **No AI attribution** in commits or pull requests: no `Co-Authored-By` for a tool, no "Generated with" line. This
    overrides your tool's default.
14. **Old app versions stay in use.** Never depend on a server change that breaks a released version.
15. **No third-party AI service** receives user data or licensed content.

Also: **never skip a check.** No `--no-verify`, and no deleted, skipped or weakened test to turn CI green.

## How to work

1. Read the code you will change, its tests and the same feature on the website.
2. For anything not trivial, write a short plan first. For a new design, show one screen before the rest.
3. If a decision about behaviour, wording, design or a rule is open, ask the person. Do not guess.
4. Make the smallest change that solves the task. No unrelated refactoring or reformatting.
5. Expo and React Native change with every SDK. Read the major version of `expo` in `package.json` and its documentation at
   `https://docs.expo.dev/versions/v<major>.0.0/` before using an API. Do not trust memory.
6. Report honestly: what you ran, what failed, what you did not check. Never claim a test you did not run.
7. Leave commit, push and the pull request to the person unless they asked you to do it.

## Commands

Node 24 and npm 11. Expo Go does not work: the app needs a development build.

```bash
npm ci
npm run android          # build and start the development build (needs credentials, see CONTRIBUTING.md)
npm run start            # Metro only
```

Before a pull request (the same as CI):

```bash
npm run check:core
npm run lint             # zero warnings
npm run format:check     # npm run format fixes it
npm run typecheck
npm test
npm run i18n:check       # every English string has Bangla
npm run db:check
npm run check:dev-routes
```

One file only: `npx jest src/__tests__/outbox-test.ts`. Add a package with `npx expo install <package>`, never `npm install`.

## Where things are

```
src/app/        Expo Router routes only: import a screen from src/features and show it
src/features/   one folder per area: screens, components, hooks, api, logic, store.ts
src/ui/         design primitives; knows no feature
src/theme/      colour and font tokens
src/lib/        API client, queries, preferences, logger, days.ts
src/db/         Drizzle schema, migrations, repositories (encrypted SQLite)
src/sync/       outbox, preference sync, cache ownership
src/platform/   the only place that binds core to the phone
src/content/    loaders for bundled religious content
src/locales/    en and bn strings
src/__tests__/  tests, named <subject>-test.ts or .tsx
modules/        our own native modules
packages/core/  synced and read-only
e2e/            Maestro flows and local test servers
```

## Code rules

- **Screen -> hook -> api function -> `src/lib/api`.** No network call anywhere else; lint enforces it.
- Server reads use `useOwnedQuery` (`src/lib/query`), so one account never sees another's data.
- Every write goes through the outbox (`src/sync/outbox`): it must survive being offline and a killed app.
- The server decides kaza debt, streaks and missed prayers. Do not work them out again on the phone.
- Preference keys keep the website's names (`bustandeen_*`).
- A database change needs `npm run db:generate` and a migration test. Never edit an old migration.
- `Platform` only in `src/platform`, `src/ui` and `modules`.
- `android/` and `ios/` are generated. Use `app.config.ts`, `plugins/` or `modules/`, never edit them by hand.
- Strict TypeScript, no `@ts-ignore`. Every eslint-disable has a reason.

## The five days (rule 5)

| Day                                                 | Used for                                             |
| --------------------------------------------------- | ---------------------------------------------------- |
| Prayer date (Isha after midnight keeps its evening) | five prayers, kaza, Jumu'ah, Musafir, Rayhanah, Noor |
| Fast date                                           | fasting, Ramadan                                     |
| Night                                               | tarawih, tahajjud                                    |
| Islamic day, from Maghrib                           | Hijri date, events                                   |
| Counter day, the person's own setting               | zikr, Quran, adhkar, hifz                            |

Take each from `src/lib/days.ts` or `@bustandeen/core`. Never compute a day with `new Date()` yourself.

## Interface and wording

- Colours and fonts come from the theme tokens, no hex values in screens. Icons are SVG, no emoji.
- Use `start` and `end` (`ms-`, `me-`, `ps-`, `pe-`), never left and right.
- Tap targets are at least 48 dp (`min-h-tap`), and every control has a screen reader label.
- Check dark and light, English and Bangla, and text size 1.3.
- Every new string gets its Bangla in the same change, in Bangla script. If you are not fluent, say so in the pull request.
- Calm and encouraging, never guilt. No em dashes in texts people read.
- Keep the names Rayhanah, Noor, Amanah and Iḥsān, and the salat terms Done, Kaza and Miss.

## Commits and pull requests

- Branch from the latest `main`: `feat/...`, `fix/...`, `docs/...`, `test/...` or `chore/...`. One task per branch.
- Conventional Commits, for example `fix(fasting): show iftar after a change of place`. The body says why.
- Fill in the pull request template completely.
- A change that needs the server is two pull requests: the website's first, merged and live, then the app's.
- Contributors do not change versions or `CHANGELOG.md`. The maintainer does.
