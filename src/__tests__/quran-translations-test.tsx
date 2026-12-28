import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as plainRender, screen } from '@testing-library/react-native';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';

import { SURAHS } from '@/content/quran/text';
import { EDITIONS, loadTranslation, type EditionKey } from '@/content/quran/translations';
import { LearnSheet } from '@/features/hifz/components/LearnSheet';
import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { selectedEditions, withFirst, withSecond } from '@/features/quran/logic/editions';
import { getMeaningSize, setEditions, setMeaningSize, setReaderView } from '@/features/quran/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient } from '@/lib/query';

// P6-12: the translations. Their words are always read from the files, never typed here.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useIsFocused: () => true,
}));
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: jest.fn() }));
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => null,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => null,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    flush: async () => undefined,
  }),
}));

const EN = 'english_saheeh';
const BN = 'bengali_rwwad';
const DIR = join(__dirname, '../../assets/quran/translations');
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const every = (key: EditionKey) =>
  SURAHS.flatMap((s) =>
    Array.from({ length: s.ayahs }, (_, i) => ({
      at: `${s.number}:${i + 1}`,
      ...loadTranslation(key, s.number, i + 1),
    }))
  );
const render = (ui: ReactElement) =>
  plainRender(<QueryClientProvider client={queryClient()}>{ui}</QueryClientProvider>);
const language = (l: 'en' | 'bn') => act(async () => setLang(l));

beforeEach(async () => {
  for (const k of [
    'quranEditions',
    'quranMeaningSize',
    'quranView',
    'quranPos',
    'quranLast',
  ] as const)
    prefStore.remove(PREF_KEYS[k]);
  await language('en');
});

describe('the files', () => {
  const source = JSON.parse(readFileSync(join(DIR, 'SOURCE.json'), 'utf8')) as {
    editions: { key: EditionKey; version: string; sha256: Record<string, string> }[];
  };

  it.each(source.editions)('$key is as it came from QuranEnc', ({ key, version, sha256 }) => {
    expect(readdirSync(join(DIR, key))).toHaveLength(114);
    for (const { number } of SURAHS) {
      const bytes = readFileSync(join(DIR, key, `${number}.json`));
      expect(sha(bytes)).toBe(sha256[number]);
      expect(bytes.toString('utf8')).toContain(`version ${version}, QuranEnc.com`);
    }
    expect(EDITIONS.find((e) => e.key === key)?.version).toBe(version);
  });

  // The digests of version 1.1.2 and 1.1.4, fetched twice by two scripts on 2026-12-25. They change only with a new version
  // from QuranEnc: never update one to make this test pass.
  it.each([
    [EN, '9f2fbe2aefea3cc4d91115a9c4f69ffd2bfc006416d74fc81b9e4f2b4dea670b'],
    [BN, 'e170fd7788af2f8a12f2469cea5464a8bc2b361daae512bb76720de9f9641440'],
  ] as const)('%s: all 6,236 āyāt have a meaning, and every mark its footnote', (key, digest) => {
    const all = every(key);
    expect(all).toHaveLength(6236);
    expect(all.filter((a) => !a.text.trim())).toEqual([]);
    const marks = (s: string, at: RegExp) => [...s.matchAll(at)].map((m) => m[1]);
    for (const a of all)
      expect([a.at, marks(a.text, /\[(\d+)\]/g)]).toEqual([
        a.at,
        marks(a.notes ?? '', /^\[(\d+)\]/gm),
      ]);
    // Letters lost on the way, as in the Bangla files the website mends.
    expect(all.filter((a) => /\?\d{3,4};|&#|\ufffd/.test(a.text + (a.notes ?? '')))).toEqual([]);
    expect(sha(all.map((a) => `${a.text}\n${a.notes ?? ''}\n`).join(''))).toBe(digest);
  });
});

// The rules of the website's `quranTranslations.test.ts`, with the app's editions.
describe('which translations', () => {
  it('follow the app language when nothing was chosen, without storing anything', async () => {
    expect(selectedEditions(undefined, 'en')).toEqual([EN]);
    expect(selectedEditions(undefined, 'bn')).toEqual([BN]);
    await render(<ReaderScreen spot={{ surah: 112, ayah: 1 }} onBack={jest.fn()} />);
    expect(prefStore.getString(PREF_KEYS.quranEditions)).toBeUndefined();
  });

  it('stay as chosen whatever the language', () => {
    expect(selectedEditions(JSON.stringify([EN]), 'bn')).toEqual([EN]);
    expect(selectedEditions(JSON.stringify([BN, EN]), 'en')).toEqual([BN, EN]);
  });

  it('ignore a corrupt or unknown value, and never show one twice', () => {
    for (const bad of ['not json', '["xx.nope"]', '{}', 'null', '["bn.bengali"]'])
      expect(selectedEditions(bad, 'bn')).toEqual([BN]);
    expect(selectedEditions(JSON.stringify([EN, EN]), 'bn')).toEqual([EN]);
  });

  it('the first and the second are never the same, and there is always a first', () => {
    expect(withFirst([EN], BN)).toEqual([BN]);
    expect(withFirst([EN, BN], BN)).toEqual([BN]);
    expect(withSecond([EN], BN)).toEqual([EN, BN]);
    expect(withSecond([EN, BN], null)).toEqual([EN]);
    expect(withSecond([EN], EN)).toEqual([EN]);
  });

  it('are kept on this phone, not in the setting the website reads', () => {
    setEditions([BN]);
    expect(prefStore.getString(PREF_KEYS.quranEditions)).toBe('["bengali_rwwad"]');
    expect(prefStore.getString('bustandeen_quran_translations')).toBeUndefined();
  });
});

describe('in the reader', () => {
  const open = (surah: number, ayah: number) =>
    render(<ReaderScreen spot={{ surah, ayah }} onBack={jest.fn()} />);
  const shown = (key: EditionKey, at: string) => screen.queryByTestId(`meaning-${key}-${at}`);

  it('One āyah shows the exact words, names the source, and follows the language', async () => {
    await open(112, 1);
    expect(shown(EN, '112:1')).toHaveTextContent(loadTranslation(EN, 112, 1).text, { exact: true });
    // The text stands alone; its source is in the reader's options (owner, 2026-12-28).
    expect(screen.queryByTestId(`credit-${EN}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('reader-options'));
    expect(screen.getByTestId(`credit-${EN}`)).toHaveTextContent(
      /Noor International Center.*1\.1\.2.*QuranEnc\.com/
    );
    await language('bn');
    expect(shown(EN, '112:1')).toBeNull();
    // No slack spaces in it: the translator's characters only.
    expect(shown(BN, '112:1')?.props.children).toBe(loadTranslation(BN, 112, 1).text);
  });

  it('opens and closes the footnotes, whole', async () => {
    const { notes } = loadTranslation(EN, 1, 1);
    await open(1, 1);
    const button = screen.getByTestId(`notes-${EN}-1:1`);
    expect(button).toHaveTextContent('Footnotes: 2');
    expect(screen.queryByTestId(`notes-text-${EN}-1:1`)).toBeNull();
    await fireEvent.press(button);
    // The salawat (U+FDFA) stands in it as a piece of its own, in the Arabic font.
    const pieces = [screen.getByTestId(`notes-text-${EN}-1:1`).props.children].flat() as (
      string | { props: { children: string } }
    )[];
    expect(pieces.map((p) => (typeof p === 'string' ? p : p.props.children)).join('')).toBe(notes);
    await fireEvent.press(button);
    expect(screen.queryByTestId(`notes-text-${EN}-1:1`)).toBeNull();
  });

  it('counts the Bangla footnotes too, whose marks have Bangla digits', async () => {
    setEditions([BN]);
    await open(67, 3);
    expect(screen.getByTestId(`notes-${BN}-67:3`)).toHaveTextContent('Footnotes: 1');
  });

  it('List shows two under every āyah, Page none', async () => {
    setEditions([BN, EN]);
    setReaderView('list');
    await open(112, 1);
    for (const n of [1, 2, 3, 4]) {
      expect(shown(BN, `112:${n}`)).toBeTruthy();
      expect(shown(EN, `112:${n}`)).toBeTruthy();
    }
    expect(screen.getByTestId(`credit-${BN}`)).toBeTruthy();
    await act(async () => setReaderView('page'));
    expect(screen.queryByTestId(/^meaning-/)).toBeNull();
    expect(screen.queryByTestId(/^credit-/)).toBeNull();
  });

  it('the choice and the size are set in the sheet', async () => {
    await open(112, 1);
    await fireEvent.press(screen.getByTestId('reader-options'));
    await fireEvent.press(screen.getByTestId(`second-${BN}`));
    expect(shown(BN, '112:1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`first-${BN}`));
    expect(shown(EN, '112:1')).toBeNull();
    await fireEvent.press(screen.getByTestId('meaning-larger'));
    expect(getMeaningSize()).toBe(16);
    expect(prefStore.getString('bustandeen_qfs_translation')).toBe('16');
    setMeaningSize(99);
    expect(getMeaningSize()).toBe(26);
  });
});

it('hifz: an āyah is read with its meaning, the source named beside it', async () => {
  await render(
    <LearnSheet next={{ surah: 2, ayah: 1 }} onClose={jest.fn()} onConfirm={jest.fn()} />
  );
  expect(screen.getByTestId(`meaning-${EN}-2:1`)).toBeTruthy();
  expect(screen.getByText(/Noor International Center · QuranEnc\.com 1\.1\.2/)).toBeTruthy();
});
