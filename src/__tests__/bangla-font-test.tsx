import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react-native';
import type { ConfigContext } from 'expo/config';
import { StyleSheet, Text as RNText, type TextStyle } from 'react-native';

import { AyahWords } from '@/features/quran/components/ArabicText';
import { i18n } from '@/lib/i18n';
import { banglaFont, fonts } from '@/theme/fonts';
import { Text, type TextWeight } from '@/ui/Text';
import appConfig from '../../app.config';

// Noto Sans Bengali is the one font for Bangla. Its files are built into the native app, so a wrong name,
// weight or path shows only on a phone, as the phone's own font.
const root = join(__dirname, '../..');
const WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 } as const;

interface FontPlugin {
  android: {
    fonts: { fontFamily: string; fontDefinitions: { path?: string; weight: number }[] }[];
  };
  ios: { fonts: string[] };
}
const plugin = (
  appConfig({ config: {} } as ConfigContext).plugins!.find(
    (p) => Array.isArray(p) && p[0] === 'expo-font'
  ) as unknown as [string, FontPlugin]
)[1];
const files = plugin.android.fonts.find((f) => f.fontFamily === fonts.bangla)!.fontDefinitions;

/** The weight a font file says it has (OS/2 table, usWeightClass). */
const weightOf = (path: string) => {
  const b = readFileSync(join(root, path));
  for (let i = 0, at = 12; i < b.readUInt16BE(4); i++, at += 16)
    if (b.toString('latin1', at, at + 4) === 'OS/2')
      return b.readUInt16BE(b.readUInt32BE(at + 8) + 4);
  return null;
};

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : sources(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });

describe('Bangla font', () => {
  it('has one real file for each weight, the same ones on Android and iOS', () => {
    expect(files.map((f) => f.weight)).toEqual(Object.values(WEIGHTS));
    expect(files.map((f) => weightOf(f.path!))).toEqual(Object.values(WEIGHTS));
    expect(plugin.ios.fonts.filter((f) => f.includes('Bengali'))).toEqual(files.map((f) => f.path));
    expect(plugin.ios.fonts.every((f) => existsSync(join(root, f)))).toBe(true);
  });

  it.each(Object.entries(WEIGHTS))('draws %s Bangla at weight %i', async (weight, value) => {
    await render(<Text weight={weight as TextWeight}>০১ টাকা ৳১০১।</Text>);
    const el = screen.getByText('০১ টাকা ৳১০১।', { exact: false });
    expect(StyleSheet.flatten(el.props.style as TextStyle)).toMatchObject({
      fontFamily: 'Noto Sans Bengali',
      fontWeight: String(value),
    });
  });

  it('uses it for a line that mixes Bangla and Latin', async () => {
    await render(<Text testID="mixed">Bustandeen ১০</Text>);
    const style = StyleSheet.flatten(screen.getByTestId('mixed').props.style as TextStyle);
    expect(style?.fontFamily).toBe(fonts.bangla);
  });

  it('sets text boxes and chart labels in Bangla only', () => {
    expect(banglaFont('bn')).toEqual({ fontFamily: fonts.bangla });
    expect(banglaFont('en')).toBeNull();
  });

  it('sets the number in the āyah ring, which is marked as Latin to stay without slack', async () => {
    const before = i18n.language;
    await i18n.changeLanguage('bn');
    await render(
      <RNText>
        <AyahWords text="ا ب" n={101} />
      </RNText>
    );
    const style = StyleSheet.flatten(screen.getByText('১০১').props.style as TextStyle);
    await i18n.changeLanguage(before);
    expect(style).toMatchObject({
      fontFamily: fonts.bangla,
      fontSize: 11,
    });
  });

  it('leaves no text box or SVG label to the phone font', () => {
    const own = sources(join(root, 'src')).filter((p) => {
      const s = readFileSync(p, 'utf8');
      const drawn = s.match(/<(TextInput|SvgText)\s/g)?.length ?? 0;
      return drawn > (s.match(/\.\.\.banglaFont\(|\? fonts\.bangla/g)?.length ?? 0);
    });
    // The compass letters are N, E, S and W in both languages.
    expect(own.map((p) => p.split('/').pop())).toEqual(['Dial.tsx']);
  });

  it('no code names the font it replaced', () => {
    const named = [...sources(join(root, 'src')), 'app.config.ts', 'tailwind.config.js']
      .map((p) => (p.startsWith('/') ? p : join(root, p)))
      .filter((p) => /hind\s?siliguri/i.test(readFileSync(p, 'utf8')));
    expect(named).toEqual([]);
    expect(readdirSync(join(root, 'assets/fonts')).filter((f) => /hind/i.test(f))).toEqual([]);
  });
});
