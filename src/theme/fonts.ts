// Font family names embedded by the expo-font config plugin (app.config.ts, decision D12).
// The same names work on Android (set by the plugin) and iOS (read from the font files).
export const fonts = {
  /** Headings and hero numbers. */
  display: 'El Messiri',
  /** Latin UI text. */
  body: 'Plus Jakarta Sans',
  /** Bangla text. */
  bangla: 'Noto Sans Bengali',
  /** All Arabic: the Quran, duas, names and single words. Noto Naskh Arabic with the website's correction of how a tanwin before a
   *  small meem is drawn (assets/fonts/LICENSES/SOURCES.md). One weight: bold would be faked. */
  arabic: 'Bustandeen Naskh',
} as const;

/**
 * The font for text that does not go through `Text` (text boxes, SVG labels), which would otherwise use
 * the phone's own Bangla font. English keeps the system font there.
 */
export const banglaFont = (lang: string) => (lang === 'bn' ? { fontFamily: fonts.bangla } : null);
