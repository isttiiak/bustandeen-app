import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { AYAH_BUNDLES, QURAN_DUAS, SPECIAL_SURAHS } from '@/content/quran/special';
import { getSurah } from '@/content/quran/text';
import { SpecialScreen } from '@/features/quran/screens/SpecialScreen';
import { setLang } from '@/features/settings/langStore';

// Special surahs, āyah bundles and duas from the Quran: the website's texts and references (saving: quran-notes-test).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('@/features/quran/hooks/useSavedDuas', () => ({
  useSavedDuas: () => ({ isSaved: () => false, save: jest.fn() }),
}));
jest.mock('@/features/quran/hooks/useAyahMarks', () => ({ useDroppedNotice: () => undefined }));

const passages = [...AYAH_BUNDLES, ...QURAN_DUAS];

describe('the content', () => {
  it('names only āyāt that exist, each under one id', () => {
    for (const { surah, from, to } of passages) {
      expect(from).toBeGreaterThanOrEqual(1);
      expect(to).toBeGreaterThanOrEqual(from);
      expect(to).toBeLessThanOrEqual(getSurah(surah)!.ayahs);
    }
    expect(new Set(passages.map((p) => p.id)).size).toBe(passages.length);
    expect([SPECIAL_SURAHS.length, AYAH_BUNDLES.length, QURAN_DUAS.length]).toEqual([7, 4, 14]);
  });

  // Checked on sunnah.com 2026-12-26: number, grade and claim. A change here is checked there again (rule 3).
  it('claims a virtue only with these references', () => {
    const refs = [...SPECIAL_SURAHS, ...AYAH_BUNDLES].flatMap(({ ref }) =>
      ref ? [`${ref.text} | ${ref.url.replace('https://sunnah.com/', '')}`] : []
    );
    expect(refs).toEqual([
      'Tirmidhī 2891 (ḥasan) | tirmidhi:2891',
      'Muslim 809 | muslim:809',
      'Muslim 780 | muslim:780',
      'Tirmidhī 2892 (ṣaḥīḥ: al-Albānī; ḍaʿīf: Darussalam) | tirmidhi:2892',
      'Muslim 810 · Bukhārī 2311 | muslim:810',
      'Bukhārī 5009 | bukhari:5009',
      'Muslim 809 | muslim:809',
      'Tirmidhī 2922 (ḍaʿīf) | tirmidhi:2922',
    ]);
  });

  it('brings no emoji from the website', () => {
    expect(JSON.stringify([SPECIAL_SURAHS, passages])).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('the screen', () => {
  const go = { onBack: jest.fn(), onOpen: jest.fn() };

  it('a surah opens in the reader; its source is a link of its own', async () => {
    const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    setLang('en');
    await render(<SpecialScreen {...go} />);
    await fireEvent.press(screen.getByTestId('special-surah-67'));
    expect(go.onOpen.mock.calls).toEqual([[{ surah: 67 }]]);
    expect(opened).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Tirmidhī 2891 (ḥasan), sunnah.com/tirmidhi:2891'));
    expect(opened.mock.calls).toEqual([['https://sunnah.com/tirmidhi:2891']]);
    expect(go.onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('special-surah-36-source')).toBeNull();
  });

  it('a bundle opens at its first āyah; in Bangla the words, digits and source are Bangla', async () => {
    setLang('bn');
    await render(<SpecialScreen {...go} first="ayat" />);
    await fireEvent.press(screen.getByTestId('special-baqarah-end'));
    expect(go.onOpen).toHaveBeenLastCalledWith({ surah: 2, ayah: 285 });
    expect(screen.getByTestId('special-baqarah-end').props.accessibilityLabel).toContain(
      '২:২৮৫–২৮৬'
    );
    expect(screen.getByText('বুখারী ৫০০৯')).toBeTruthy();
    setLang('en');
  });
});
