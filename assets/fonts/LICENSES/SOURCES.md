# Font sources

All fonts are bundled into the app at build time by the `expo-font` config plugin
(`app.config.ts`).

All but Noto Sans Bengali (below) were downloaded on 2026-11-19 from the official Google Fonts repository,
https://github.com/google/fonts, commit `cc5661d43cd4f9aad5567033a8e15ca28dc35c86`. Every font is licensed under the
SIL Open Font License 1.1; each family's licence text is in this folder and must ship with the app.

| File in `assets/fonts/`        | Source path in google/fonts                                            | Licence                   |
| ------------------------------ | ---------------------------------------------------------------------- | ------------------------- |
| `PlusJakartaSans-Variable.ttf` | `ofl/plusjakartasans/PlusJakartaSans[wght].ttf` (renamed: no brackets) | `PlusJakartaSans-OFL.txt` |
| `ElMessiri-Variable.ttf`       | `ofl/elmessiri/ElMessiri[wght].ttf` (renamed: no brackets)             | `ElMessiri-OFL.txt`       |
| `ScheherazadeNew-Regular.ttf`  | `ofl/scheherazadenew/ScheherazadeNew-Regular.ttf`                      | `ScheherazadeNew-OFL.txt` |

The files are unmodified; only the two variable fonts were renamed. Renaming a file is not a
modification under the OFL, and the fonts' internal names are unchanged.

Scheherazade New (Quran text, Phase 6) was downloaded on 2026-12-25 from the same commit. Amiri is not bundled: on Android it
draws the pause marks so high that they seem to belong to the line above (owner, 2026-12-25).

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
