import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react-native';
import type { ConfigContext } from 'expo/config';
import { StyleSheet, type TextStyle } from 'react-native';

import { ArabicText } from '@/features/quran/components/ArabicText';
import { VERSES } from '@/features/home/verses';
import { fonts } from '@/theme/fonts';
import { isArabic, Text } from '@/ui/Text';
import appConfig from '../../app.config';

// One font for all Arabic. It is built into the native app, so a wrong name or path shows only on a phone, as the phone's own
// font, which draws a small meem after 6,643 tanwin of the Quran that a printed mushaf does not have.
const root = join(__dirname, '../..');
const FILE = './assets/fonts/BustandeenNaskh-Regular.ttf';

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

const styleOf = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as TextStyle) as TextStyle;

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : sources(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });

describe('Arabic font', () => {
  it('is the website’s corrected file, unpacked, on Android and iOS', () => {
    const android = plugin.android.fonts.find((f) => f.fontFamily === fonts.arabic);
    expect(android?.fontDefinitions).toEqual([{ path: FILE, weight: 400 }]);
    expect(plugin.ios.fonts).toContain(FILE);
    // The checksum in SOURCES.md: every āyah was shaped with this very file.
    const sum = createHash('sha256')
      .update(readFileSync(join(root, FILE)))
      .digest('hex');
    expect(sum).toBe('e8a36eedafe7be0403689f79a7479ad21b33c48c3911b4c4a43b091546498206');
    expect(readFileSync(join(root, 'assets/fonts/LICENSES/SOURCES.md'), 'utf8')).toContain(sum);
  });

  it('sets the Quran’s words', async () => {
    await render(<ArabicText size={30}>ا ب</ArabicText>);
    expect(styleOf(screen.getByText('ا ب'))).toMatchObject({
      fontFamily: 'Bustandeen Naskh',
      fontWeight: '400',
      lineHeight: 63,
    });
  });

  it('gives the highest marks room to be drawn, without moving anything', async () => {
    await render(<ArabicText size={30}>ا ب</ArabicText>);
    expect(styleOf(screen.getByText('ا ب'))).toMatchObject({
      paddingVertical: 9,
      marginVertical: -9,
    });
    await render(
      <ArabicText size={30} line={2.25}>
        ت ث
      </ArabicText>
    );
    expect(styleOf(screen.getByText('ت ث'))).toMatchObject({ paddingVertical: 0 });
  });

  it('sets a verse, a heading and a label, never in faked bold', async () => {
    const verse = VERSES[0]!.arabic;
    await render(
      <>
        <Text variant="h2" style={{ fontSize: 30 }}>
          {verse}
        </Text>
        <Text variant="caption" weight="bold" display tight>
          صلاة الإشراق / صلاة الضحى
        </Text>
      </>
    );
    expect(styleOf(screen.getByText(verse))).toMatchObject({
      fontFamily: fonts.arabic,
      fontWeight: '400',
      lineHeight: 57,
    });
    expect(styleOf(screen.getByText('صلاة الإشراق / صلاة الضحى'))).toMatchObject({
      fontFamily: fonts.arabic,
      fontWeight: '400',
      lineHeight: 18,
    });
  });

  it.each([
    ['The Prophet ﷺ said', 'ﷺ', fonts.body],
    ['নবী ﷺ বলেছেন', 'ﷺ', fonts.bangla],
    ['[১] (عَلَى حُبِّهِ) দ্বারা', 'عَلَى حُبِّهِ', fonts.bangla],
  ])('sets only the Arabic words of %s', async (line, arabic, own) => {
    await render(
      <Text testID="line" weight="bold" className="italic">
        {line}
      </Text>
    );
    expect(styleOf(screen.getByTestId('line')).fontFamily).toBe(own);
    expect(screen.getByTestId('line')).toHaveTextContent(line, { exact: false });
    expect(styleOf(screen.getByText(arabic))).toEqual({
      fontFamily: fonts.arabic,
      fontWeight: '400',
      fontStyle: 'normal',
    });
  });

  it('knows Arabic from a mixed line', () => {
    expect(isArabic('أَسْتَغْفِرُ اللَّهَ…')).toBe(true);
    expect(isArabic(['رَجَب', ' '])).toBe(true);
    expect(isArabic('رجب ১')).toBe(false);
    expect(isArabic('Rajab')).toBe(false);
    expect(isArabic(undefined)).toBe(false);
  });

  it('leaves no text to a component that does not choose the font', () => {
    // The labels of charts and the compass (react-native-svg) hold no Arabic.
    const raw = sources(join(root, 'src')).filter((p) => {
      const s = readFileSync(p, 'utf8');
      const names = s.match(/import (?:type )?\{[^}]*\} from 'react-native'/g)?.join() ?? '';
      return /(?<!type )\bText\b/.test(names) || /<(?:Animated|Reanimated)\.Text\b/.test(s);
    });
    expect(raw.map((p) => p.split('/').pop()).sort()).toEqual(['ArabicText.tsx', 'Text.tsx']);
  });

  it('no code names the font it replaced', () => {
    const named = [...sources(join(root, 'src')), join(root, 'app.config.ts')].filter((p) =>
      /scheherazade|amiri/i.test(readFileSync(p, 'utf8'))
    );
    expect(named).toEqual([]);
    expect(readdirSync(join(root, 'assets/fonts')).filter((f) => /scheher/i.test(f))).toEqual([]);
  });
});
