# Contributing to the Bustandeen app

Assalamu 'alaikum, and thank you for helping. This page takes you from a fork to a merged pull request. The
detailed project rules are in [AGENTS.md](AGENTS.md). They hold for you and for any AI tool you use.

The website, the server and the shared prayer rules are in
[bustandeen-web-app](https://github.com/isttiiak/bustandeen-web-app), which has its own guide.

## First steps after you fork

1. **Read this page once**, then skim the hard rules at the top of [AGENTS.md](AGENTS.md). About ten minutes.
2. **Set up** as below and run the tests, so you know your copy works.
3. **Pick one task**: an open [issue](https://github.com/isttiiak/bustandeen-app/issues), or your own idea. See "Before you start".
4. **Make a branch** for it. Never work on your fork's `main`.
5. **Start your AI agent**, if you use one, with the message below.

| Read                                        | What it gives you                              | Who                                  |
| ------------------------------------------- | ---------------------------------------------- | ------------------------------------ |
| 1. [AGENTS.md](AGENTS.md)                   | the rules, commands and code conventions       | your agent fully, you the hard rules |
| 2. [CONTRIBUTING.md](CONTRIBUTING.md)       | setup, branches, tests, commits, pull requests | both                                 |
| 3. The `README.md` in the folder you change | what belongs there                             | both                                 |
| 4. The same feature in the website's code   | the behaviour to match                         | both                                 |

Paste this as the first message to your agent, whichever tool it is:

```text
Before you change anything, read these files in this order: AGENTS.md, CONTRIBUTING.md, the README.md of the folder you will change.
Then read the code and tests of the area I name. Tell me in a few lines which rules apply to my
task and your plan, and wait for my OK. Do not commit, push or open a pull request unless I ask.

My task: <describe it, or paste the issue link>
```

## Before you start

- **Small fix** (typo, clear bug, missing test): open a pull request directly.
- **Anything larger**, a new feature, a design change, a new dependency or permission: open an issue first and wait for a
  yes, so your work is not wasted.
- **Anything religious** (a rule, a time, a verse, a hadith): always an issue first, with the source. Most of it is changed
  in the website's repository and copied here by script.
- **A security problem**: never a public issue. Follow [SECURITY.md](SECURITY.md).

## Set up

You need Git and Node 24 with npm 11. Fork the repository on GitHub, then clone both repositories next to each other:

```bash
git clone https://github.com/<your-username>/bustandeen-app.git
git clone https://github.com/isttiiak/bustandeen-web-app.git bustandeen
cd bustandeen-app
git remote add upstream https://github.com/isttiiak/bustandeen-app.git
npm ci
```

### Tests only

Lint, typecheck and all tests run without a phone, a server or any key. For logic and small fixes this is enough:

```bash
npm test
```

### The app on an Android emulator or phone

Expo Go does not work, because the app has its own native code. We never share our keys, so use **your own**:

1. Set up Android Studio as in the [Expo guide](https://docs.expo.dev/get-started/set-up-your-environment/) (development
   build, Android).
2. Make a free Firebase project with an Android app named `com.bustandeen.app`. Save its `google-services.json` as
   `credentials/google-services.json`. Git ignores that folder.
3. Install the website's packages once: `npm run sync-deps` in `../bustandeen`.
4. Start a local server with test accounts and a temporary database. The comment at the top of
   [e2e/local-auth.mjs](e2e/local-auth.mjs) names the addresses to put in an untracked `.env.local`:

   ```bash
   WEB_REPO=../bustandeen node e2e/local-auth.mjs
   ```

5. In a second terminal: `npm run android`.

A development build refuses the live website's API on purpose.

## Make your change

Never work on your fork's `main`. Start each task on its own branch:

```bash
git fetch upstream
git switch -c fix/short-name upstream/main
```

Use `feat/`, `fix/`, `docs/`, `test/` or `chore/`. Keep it small: one task, one branch, one pull request.

### Tests

Tests are in `src/__tests__`, named `<subject>-test.ts` or `.tsx`.

| You changed                          | Add or update                               |
| ------------------------------------ | ------------------------------------------- |
| A bug                                | a test that fails without your fix          |
| Logic                                | a test of the function, with the edge cases |
| A screen                             | a React Native Testing Library test         |
| Something that saves                 | a test for offline and for sending once     |
| The database                         | a migration test                            |
| Prayer times, fasting, days or Hijri | a test for the exact case, with the source  |

Never delete, skip or loosen a test to make it pass. If you believe a test is wrong, say why in the pull request.

### Commits

We use [Conventional Commits](https://www.conventionalcommits.org): `type(area): what changed`. Say **why** in the body
when it is not obvious.

```
fix(fasting): show iftar after a change of place

The card kept the old city's time until the app was restarted.
```

### Check it

There is no pre-commit hook here, so run what CI runs:

```bash
npm run check:core && npm run lint && npm run format:check && npm run typecheck
```

```bash
npm test && npm run i18n:check && npm run db:check && npm run check:dev-routes
```

For anything visible, look at it in dark and light, in English and Bangla, and with text size 1.3.

## Open the pull request

1. Push your branch to your fork and open a pull request to `main` here.
2. Fill in the template. Add screenshots if something looks different.
3. Do not change versions or `CHANGELOG.md`. The maintainer does that.
4. CI must pass. On a first contribution the maintainer has to start it, so it may wait a while.
5. If `main` has moved on, update your branch: `git fetch upstream`, then `git merge upstream/main`.
6. The maintainer reviews and merges. Questions are normal and not a "no".

## Using AI tools

You are welcome to use Claude Code, Codex, Cursor, Copilot, Gemini or any other. The same rules apply as for code
written by hand:

- **Your agent should read [AGENTS.md](AGENTS.md) first.** Most tools find it by themselves. Paste the
  message under "First steps after you fork" anyway.
- **You are responsible for every line.** Read the whole diff, and only submit what you can explain.
- **Never let a tool write religious content**: no verses, hadith, translations or rulings. Open the source yourself.
- **Run the tests yourself.** "The agent said it passes" is not a check.
- **Never paste secrets or people's data** into an AI tool.
- **Leave out AI credits**: no `Co-Authored-By` for a tool and no "Generated with" line. Many tools add them by default,
  so check before you push.

## Licence

By contributing, you agree that your contribution is published under the [MIT licence](LICENSE) of this project. The Quran
texts, fonts and some other items have their own terms: see [NOTICE](NOTICE). Only add images, audio, fonts or texts that
you may share, and name their source and licence.
