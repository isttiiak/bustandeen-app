# Bustandeen app

The native app of [Bustandeen](https://bustandeen.com), a calm, ad-free companion for the Muslim day: prayer times,
salat, zikr, Quran, fasting and more, in English and Bangla. Android comes first, then iOS. It is in development and
not released yet.

- **Private by design.** Prayer times and Qibla are worked out on the phone, and the exact location never leaves it.
- **Works offline.** What you log is kept in an encrypted database and sent when you are back online.
- **The same rules as the website.** Prayer, day and calendar rules come from the shared, tested `@bustandeen/core`.

Built with Expo, React Native and TypeScript. The server, the website and `@bustandeen/core` are in
[bustandeen-web-app](https://github.com/isttiiak/bustandeen-web-app).

## Run the checks

Node 24 and npm 11:

```bash
npm ci
npm test
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to run it on an emulator or phone. Expo Go is not supported.

## Contributing

Issues and pull requests are welcome. New here? After you fork:

1. Read [**CONTRIBUTING.md**](CONTRIBUTING.md). It starts with the first steps.
2. Run `npm ci` and `npm test`. No keys or phone needed.
3. Using an AI agent? Have it read [AGENTS.md](AGENTS.md) first, then [CONTRIBUTING.md](CONTRIBUTING.md), then
   the `README.md` of the folder it will change. CONTRIBUTING.md has a message to paste.
4. One task, one branch, one pull request. `main` is protected, and every change is reviewed.

Report security problems as described in [SECURITY.md](SECURITY.md).

## Licence

The code is [MIT](LICENSE) licensed. The name and logos are not, and the Quran texts, fonts and some other items carry
their own terms: see [NOTICE](NOTICE).
