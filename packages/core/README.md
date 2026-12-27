# @bustandeen/core

Bustandeen's prayer-time, day and fiqh rules, shared by the website and the native app. Being extracted from
`frontend/src/utils`, one file per pull request, with no change in behaviour.

- **No browser, no React, no phone API.** The host gives storage, translation, language, the clock and the zone
  map through `configureCore()` (`src/env.ts`).
- **The website reads `src/`** through an alias (`frontend/coreAlias.ts`). Nothing is installed or built for it on Vercel.
- **The native app uses `dist/`**, built by `npm run build` and copied by its sync script.
- **`adhan` is a peer dependency.** The website's copy is the only one in its builds; a test keeps the versions equal.
- **`src/bangladeshBorder.generated.ts` is not under the MIT licence**: it comes from OpenStreetMap (ODbL 1.0). A client
  must credit "OpenStreetMap contributors" with a link to https://www.openstreetmap.org/copyright.
- **Golden vectors in `fixtures/`** (inputs with answers, recorded on Node in Asia/Dhaka) are copied to the native
  app by its sync, which replays them on Hermes. `tests/` replays them here.
- A change to a rule needs its source and a test for the exact case, and a "Rule changes" entry in the changelog.

```bash
npm ci
npm run typecheck && npm test && npm run build
```
