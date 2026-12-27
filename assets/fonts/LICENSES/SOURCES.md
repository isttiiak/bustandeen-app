# Font sources

All fonts are bundled into the app at build time by the `expo-font` config plugin
(`app.config.ts`).

All but Noto Sans Bengali and Bustandeen Naskh (below) were downloaded on 2026-11-19 from the official Google Fonts repository,
https://github.com/google/fonts, commit `cc5661d43cd4f9aad5567033a8e15ca28dc35c86`. Every font is licensed under the
SIL Open Font License 1.1; each family's licence text is in this folder and must ship with the app.

| File in `assets/fonts/`        | Source path in google/fonts                                            | Licence                   |
| ------------------------------ | ---------------------------------------------------------------------- | ------------------------- |
| `PlusJakartaSans-Variable.ttf` | `ofl/plusjakartasans/PlusJakartaSans[wght].ttf` (renamed: no brackets) | `PlusJakartaSans-OFL.txt` |
| `ElMessiri-Variable.ttf`       | `ofl/elmessiri/ElMessiri[wght].ttf` (renamed: no brackets)             | `ElMessiri-OFL.txt`       |

The files are unmodified; only the two variable fonts were renamed. Renaming a file is not a
modification under the OFL, and the fonts' internal names are unchanged.

## Noto Sans Bengali (all Bangla text)

Version 3.011, downloaded on 2026-12-27 from the Noto project's release
https://github.com/notofonts/bengali/releases/tag/NotoSansBengali-v3.011 (`NotoSansBengali-v3.011.zip`,
sha256 `2aca24bf71665e66c32e14862ee58857dd8b8b07b6321ec7c96f3121ad6683b1`). Unmodified. Licence:
`NotoSansBengali-OFL.txt`.

Taken from `NotoSansBengali/full/ttf/` in that zip: the hinted files that also hold Latin letters. One file per weight, not
the variable font, because Android 7 (our minimum) cannot apply a variable font's weights.

| File in `assets/fonts/`        | sha256                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| `NotoSansBengali-Regular.ttf`  | `67e3584988627749e701ef833e9cb1964cd17343867294cb833d3ffe2e23279f` |
| `NotoSansBengali-Medium.ttf`   | `3d19c6adbb9a56f4a51f832c752af845e686c81199245db4f382c64f9789f388` |
| `NotoSansBengali-SemiBold.ttf` | `d870e4b4b1d97523e6f29a4e5ca2142fd442758849640ed3c3f56906ba54629f` |
| `NotoSansBengali-Bold.ttf`     | `aa1868952d43e31eaeecb97cc5be33199d0c0abda387b3210516935c83ed631a` |

## Bustandeen Naskh (all Arabic: the Quran, duas, names)

A modified version of Noto Naskh Arabic 2.021, weight 400 (Copyright 2022 The Noto Project Authors,
https://github.com/notofonts/arabic), under the SIL Open Font License 1.1 (`BustandeenNaskh-OFL.txt`, which also names SIL Global
because the website ships one more font under the same file). The Noto project did not make or endorse it.

It is the website's own Quran font: `frontend/src/assets/fonts/bustandeen-naskh.woff2` in `isttiiak/bustandeen-web-app`, commit
`06fb2630e87edaabf26e9aa075441c37272efe59`, made there by `frontend/scripts/build-quran-fonts.py`. Android cannot load woff2, so on
2026-12-27 it was unpacked to a TTF with fontTools; nothing else was done to it. Glyphs, metrics and rules are the same.

| File                                             | sha256                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `bustandeen-naskh.woff2` (website)               | `432f3da078d6e1644bce7493280ec9c8f0e5d5e5093bd738d83c70ea2fe68fb3` |
| `assets/fonts/BustandeenNaskh-Regular.ttf` (app) | `e8a36eedafe7be0403689f79a7479ad21b33c48c3911b4c4a43b091546498206` |

What the website changed: Tanzil's text writes the sequential tanwin as a tanwin and a small meem, and ordinary fonts draw both. This
font draws the 6,643 of them as a sequential tanwin, without the meem, and the 339 iqlab ones as one stroke and the small meem. The
text is never changed. Checked with HarfBuzz on 2026-12-27: all 6,236 āyāt of `assets/quran/uthmani/` are drawn exactly as with the
website's file, with no missing glyph and no dotted circle; so is every Arabic text outside them. It has Arabic only: no Latin
letters, digits or full stop, so `src/ui/Text.tsx` gives it only the Arabic words of a mixed line.

Before it (until 2026-12-27) the Quran was set in Scheherazade New. Amiri was never bundled: on Android it draws the pause marks so
high that they seem to belong to the line above (owner, 2026-12-25).
