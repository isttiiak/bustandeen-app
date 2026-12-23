import { fastingDay } from '@bustandeen/core';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { QadaNotice } from '@/features/fasting/components/QadaNotice';
import { monthCell } from '@/features/fasting/components/RamadanCards';
import {
  calmText,
  cautionsToConfirm,
  plainText,
  ramadanWorshipDay,
} from '@/features/fasting/logic/dayRules';
import {
  FASTING_SAMPLES,
  FASTING_SCENES,
  fastingScene,
  getFastProto,
  RAMADAN_SCENES,
  ramadanScene,
  sampleHijri,
  sampleWindow,
  setFastProto,
} from '@/features/fasting/proto';
import { FastingScreen } from '@/features/fasting/screens/FastingScreen';
import { RamadanScreen } from '@/features/fasting/screens/RamadanScreen';
import { setLang } from '@/features/settings/langStore';
import { noonOf } from '@/lib/days';
import bn from '@/locales/bn/common.json';
import { ToastProvider } from '@/ui/Overlays';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

const open = async (page: 'ramadan' | 'fasting') =>
  render(
    <ToastProvider>{page === 'ramadan' ? <RamadanScreen /> : <FastingScreen />}</ToastProvider>
  );

/** Every string on the page. A missing translation shows its key, e.g. "ramadan.title". */
const texts = (): string[] => {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === 'string') out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === 'object') {
      const node = n as { props?: { accessibilityLabel?: string }; children?: unknown };
      if (node.props?.accessibilityLabel) out.push(node.props.accessibilityLabel);
      walk(node.children);
    }
  };
  walk(screen.toJSON());
  return out;
};
const KEY =
  /\b(ramadan|fasting|fastingRules|ramadanDay|ramadanSalat|excusedCard|home|common|proto|salatTracker|prayerTimes)\.[a-zA-Z_]/;

beforeEach(() => {
  setLang('en');
  setFastProto({
    guest: false,
    noPlace: false,
    discreet: false,
    debts: true,
    hijri: null,
    qadaOwed: 6,
  });
});

describe('sample days are the days they claim to be (core rules)', () => {
  const rule = (s: keyof typeof FASTING_SAMPLES) => {
    const d = FASTING_SAMPLES[s].today;
    return fastingDay(sampleHijri(d), noonOf(d).getDay());
  };
  it('covers each kind of day', () => {
    expect(rule('normal')).toMatchObject({ level: 'normal', recommended: [], cautions: [] });
    expect(rule('monday').recommended).toEqual(['mon_thu']);
    expect(rule('arafah').recommended[0]).toBe('arafah');
    expect(rule('friday').cautions).toEqual(['friday_alone']);
    expect(rule('doubt').cautions).toContain('day_of_doubt');
    expect(rule('eid').haram).toBe('eid_fitr');
    expect(rule('tashriq').haram).toBe('tashriq');
    expect(rule('ramadan').level).toBe('ramadan');
  });
});

describe('cautions to confirm (web requestLog)', () => {
  const friday = { cautions: ['friday_alone' as const], recommended: [] };
  it('asks for a lone voluntary Friday only', () => {
    expect(cautionsToConfirm(friday, 'voluntary', undefined, undefined)).toEqual(['friday_alone']);
    expect(cautionsToConfirm(friday, 'voluntary', 'broken', undefined)).toEqual(['friday_alone']);
    expect(cautionsToConfirm(friday, 'voluntary', 'completed', undefined)).toEqual([]);
    expect(cautionsToConfirm(friday, 'voluntary', undefined, 'intended')).toEqual([]);
    expect(cautionsToConfirm(friday, 'qada', undefined, undefined)).toEqual([]);
  });
  it('a day with its own virtue waives it; Muharram alone does not', () => {
    const on = (r: 'arafah' | 'ashura' | 'ayyam_bid' | 'muharram') =>
      cautionsToConfirm({ ...friday, recommended: [r] }, 'voluntary', undefined, undefined);
    expect([on('arafah'), on('ashura'), on('ayyam_bid')]).toEqual([[], [], []]);
    expect(on('muharram')).toEqual(['friday_alone']);
  });
  it('always asks on the day of doubt, except for an owed fast', () => {
    const doubt = { cautions: ['day_of_doubt' as const], recommended: ['mon_thu' as const] };
    expect(cautionsToConfirm(doubt, 'voluntary', 'completed', 'completed')).toEqual([
      'day_of_doubt',
    ]);
    expect(cautionsToConfirm(doubt, 'kaffarah', undefined, undefined)).toEqual([]);
  });
});

describe('the month grid and her days', () => {
  it('an excused day never shows as fasted, and discreet mode shows it as any unlogged day', () => {
    expect(monthCell(12, 13, 'completed', true, false)).toBe('excused');
    expect(monthCell(12, 13, 'completed', true, true)).toBe('none');
    expect(monthCell(12, 13, 'completed', false, false)).toBe('completed');
    expect(monthCell(13, 13, undefined, false, false)).toBe('ahead');
    expect(monthCell(14, 13, undefined, true, false)).toBe('ahead');
  });
  it('strips the website link markers', () => {
    expect(plainText('a (<1>Bukhārī 2017</1>, <b>b</b>)')).toBe('a (Bukhārī 2017, b)');
    expect(calmText('Seek it (<1>Bukhārī 2017</1>). Then <b>b</b> (here).')).toBe(
      'Seek it. Then b (here).'
    );
  });
});

describe.each(['en', 'bn'] as const)('every state opens with its words (%s)', (lang) => {
  beforeEach(() => setLang(lang));
  it.each(RAMADAN_SCENES)('Ramadan: %s', async (s) => {
    setFastProto(ramadanScene(s));
    await open('ramadan');
    const all = texts();
    expect(all.length).toBeGreaterThan(15);
    expect(all.filter((x) => KEY.test(x) || /undefined|NaN|\{\{/.test(x))).toEqual([]);
    expect(all.filter((x) => x.includes('—'))).toEqual([]);
  });
  it.each(FASTING_SCENES)('Fasting: %s', async (s) => {
    setFastProto(fastingScene(s));
    await open('fasting');
    const all = texts();
    expect(all.length).toBeGreaterThan(15);
    expect(all.filter((x) => KEY.test(x) || /undefined|NaN|\{\{/.test(x))).toEqual([]);
    expect(all.filter((x) => x.includes('—'))).toEqual([]);
  });
});

describe('Ramadan page', () => {
  it('logs today and takes it back after a confirmation', async () => {
    setFastProto(ramadanScene('fasting'));
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('ramadan-log'));
    expect(screen.queryByTestId('ramadan-log')).toBeNull();
    await fireEvent.press(screen.getByTestId('ramadan-mistake'));
    await fireEvent.press(screen.getByText('Yes, remove it'));
    expect(screen.getByTestId('ramadan-log')).toBeTruthy();
  });
  it('an excused day offers no fast; discreet mode says nothing about it', async () => {
    setFastProto(ramadanScene('excused'));
    await open('ramadan');
    expect(screen.getByTestId('excused-fast')).toBeTruthy();
    expect(screen.queryByTestId('ramadan-log')).toBeNull();
    await screen.unmount();
    setFastProto({ discreet: true });
    await open('ramadan');
    expect(screen.queryByTestId('excused-fast')).toBeNull();
    expect(screen.queryByTestId('ramadan-log')).toBeNull();
    expect(texts().join(' ')).not.toMatch(/excused|Rayhanah|period/i);
  });
  it('counts tarawih for tonight after Maghrib, and shows the last ten from the 20th iftar', async () => {
    expect(sampleWindow('2027-02-20', 0).days[0]?.date).toBe('2027-02-08');
    setFastProto(ramadanScene('evening'));
    await open('ramadan');
    expect(screen.getAllByText('Night 14 of Ramadan').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('ramadan-last-ten')).toBeNull();
    await screen.unmount();
    setFastProto(ramadanScene('lastTen'));
    await open('ramadan');
    expect(screen.getByText(/Tonight is night 23/)).toBeTruthy();
  });
  it('a guest is told to sign in, and nothing is marked', async () => {
    setFastProto({ ...ramadanScene('fasting'), guest: true });
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('ramadan-log'));
    expect(screen.getByTestId('ramadan-log')).toBeTruthy();
    expect(screen.getByText('Sign in to save your fasts.')).toBeTruthy();
  });
});

describe('worship counts from Maghrib to Maghrib', () => {
  it('moves at Maghrib, starts on the eve and ends with the last iftar', () => {
    expect(ramadanWorshipDay(0, false, 29)).toBeNull();
    expect(ramadanWorshipDay(0, true, 29)).toBe(1);
    expect(ramadanWorshipDay(13, false, 29)).toBe(13);
    expect(ramadanWorshipDay(13, true, 29)).toBe(14);
    expect(ramadanWorshipDay(29, false, 29)).toBe(29);
    expect(ramadanWorshipDay(29, true, 29)).toBeNull();
    expect(ramadanWorshipDay(29, true, 30)).toBe(30);
  });
  it('nafl after Maghrib is kept on the next Ramadan day, not on the day that ended', async () => {
    setFastProto(ramadanScene('evening'));
    await open('ramadan');
    expect(screen.getAllByText('Counts for Ramadan 14, from Maghrib to Maghrib')).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('giving-gaveCharity'));
    await fireEvent.press(within(screen.getByTestId('ramadan-nafl')).getByText('Mark Done'));
    const kept = getFastProto();
    expect([...kept.nafl.keys()]).toEqual([14]);
    expect(kept.giving.get(14)).toEqual(['gaveCharity']);
    expect(kept.giving.has(13)).toBe(false);
  });
  it('the first night takes tarawih before any fast; the last evening takes none', async () => {
    setFastProto(ramadanScene('firstNight'));
    await open('ramadan');
    expect(screen.getAllByText('Night 1 of Ramadan').length).toBeGreaterThan(0);
    expect(screen.getByTestId('ramadan-tarawih')).toBeTruthy();
    expect(screen.queryByTestId('ramadan-log')).toBeNull();
    await screen.unmount();
    setFastProto(ramadanScene('lastEvening'));
    await open('ramadan');
    expect(screen.queryByTestId('ramadan-tarawih')).toBeNull();
    expect(screen.queryByTestId('ramadan-last-ten')).toBeNull();
    expect(screen.getAllByText(/Ramadan ended at Maghrib/)).toHaveLength(2);
  });
});

describe('the Hijri day for Ramadan (owner, 2026-12-23: offered, not switched)', () => {
  it('changes nothing until the person says yes, and remembers the day they had', async () => {
    setFastProto({ ...ramadanScene('firstNight'), dayMode: 'midnight' });
    await open('ramadan');
    expect(getFastProto().dayMode).toBe('midnight');
    await fireEvent.press(screen.getByTestId('ramadan-day-yes'));
    expect(getFastProto()).toMatchObject({ dayMode: 'maghrib', dayBefore: 'midnight' });
    expect(screen.queryByTestId('ramadan-day-offer')).toBeNull();
  });
  it('a no keeps the day and is not asked again', async () => {
    setFastProto(ramadanScene('firstNight'));
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('ramadan-day-no'));
    expect(getFastProto()).toMatchObject({ dayMode: 'fajr', dayBefore: null });
    expect(screen.queryByTestId('ramadan-day-offer')).toBeNull();
  });
  it('is not offered when already on it, without a place, or to a guest', async () => {
    for (const patch of [{ dayMode: 'maghrib' as const }, { noPlace: true }, { guest: true }]) {
      setFastProto({ noPlace: false, guest: false, ...ramadanScene('firstNight'), ...patch });
      await open('ramadan');
      expect(screen.queryByTestId('ramadan-day-offer')).toBeNull();
      await screen.unmount();
    }
  });
  it('after Ramadan the earlier choice is selected, and only for someone who said yes', async () => {
    setFastProto(ramadanScene('lastEvening'));
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('ramadan-after-save'));
    expect(getFastProto()).toMatchObject({ dayMode: 'fajr', dayBefore: null });
    expect(screen.queryByTestId('ramadan-day-after')).toBeNull();
    await screen.unmount();
    setFastProto(ramadanScene('lastEvening'));
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('ramadan-after-maghrib'));
    await fireEvent.press(screen.getByTestId('ramadan-after-save'));
    expect(getFastProto().dayMode).toBe('maghrib');
  });
});

describe('the approved changes (owner, 2026-12-23)', () => {
  it('sources wait in the closed section at the bottom, with the website for the rest', async () => {
    setFastProto(ramadanScene('fasting'));
    await open('ramadan');
    expect(texts().join(' ')).not.toMatch(/ḍaʿīf|Bukhārī|Tirmidhī|Muslim 335/i);
    await fireEvent.press(screen.getByTestId('sources-toggle'));
    expect(texts().join(' ')).toMatch(/ḍaʿīf/i);
    expect(screen.getByText('See all tagged references on the website')).toBeTruthy();
  });
  it('opens the Quran from the worship card', async () => {
    setFastProto(ramadanScene('fasting'));
    await open('ramadan');
    mockPush.mockClear();
    await fireEvent.press(screen.getByTestId('ramadan-read-quran'));
    expect(mockPush).toHaveBeenCalledWith('/quran');
  });
  it('an excused day offers giving but no nafl; discreet mode never says why', async () => {
    setFastProto(ramadanScene('excused'));
    await open('ramadan');
    expect(screen.queryByTestId('ramadan-nafl')).toBeNull();
    expect(screen.getByTestId('ramadan-giving')).toBeTruthy();
    await screen.unmount();
    setFastProto({ discreet: true });
    await open('ramadan');
    await fireEvent.press(screen.getByTestId('sources-toggle'));
    expect(texts().join(' ')).not.toMatch(/excused|Rayhanah|period|Muslim 335/i);
  });
  it('a Hijri adjustment moves the day number and keeps what was logged on its date', async () => {
    setFastProto({ ...ramadanScene('logged'), hijri: -1 });
    await open('ramadan');
    expect(screen.getByText('Day 12')).toBeTruthy();
    expect(screen.queryByTestId('ramadan-log')).toBeNull();
    await screen.unmount();
    setFastProto({ hijri: 1 });
    await open('ramadan');
    expect(screen.getByText('Day 14')).toBeTruthy();
  });
  it('settings set the Hijri date and never go below what is made up', async () => {
    setFastProto({ ...fastingScene('normal'), qadaOwed: 3 });
    await open('fasting');
    await fireEvent.press(screen.getByTestId('fasting-settings-open'));
    await fireEvent.press(screen.getByTestId('fast-hijri--1'));
    expect(getFastProto().hijri).toBe(-1);
    await fireEvent.press(screen.getByTestId('qada-fewer'));
    await fireEvent.press(screen.getByTestId('qada-fewer'));
    expect(getFastProto().qadaOwed).toBe(2);
  });
  it('one day before Ramadan reads as one day', async () => {
    await render(<QadaNotice days={1} count={4} />);
    expect(texts().join('')).toMatch(/Ramadan starts in 1 day,/);
  });
  it('Bangla uses রমজান and রোজা; রামাদান only in the greeting', () => {
    const all = JSON.stringify(bn);
    expect(all).not.toMatch(/রমযান|রোযা/);
    expect(all.match(/রামাদান[^"]{0,8}/g)).toEqual(['রামাদান মুবারক!']);
  });
});

describe('Fasting page', () => {
  it('a ḥarām day has no way to log', async () => {
    setFastProto(fastingScene('eid'));
    await open('fasting');
    expect(screen.getByTestId('fast-haram')).toBeTruthy();
    for (const id of ['fast-log', 'fast-intend', 'fast-type', 'fast-debt-qada']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });
  it('a lone Friday asks first; a make-up fast on it does not', async () => {
    setFastProto(fastingScene('friday'));
    await open('fasting');
    await fireEvent.press(screen.getByTestId('fast-log'));
    expect(screen.getByText('Log anyway')).toBeTruthy();
    expect(screen.queryByTestId('fast-logged')).toBeNull();
    await fireEvent.press(screen.getByText('Log anyway'));
    expect(screen.getByTestId('fast-logged')).toBeTruthy();
    await screen.unmount();
    setFastProto(fastingScene('friday'));
    await open('fasting');
    await fireEvent.press(screen.getByTestId('fast-debt-qada'));
    await fireEvent.press(screen.getByTestId('fast-log'));
    expect(screen.getByTestId('fast-logged')).toBeTruthy();
  });
  it('an excused day offers nothing to log, with or without discreet mode', async () => {
    setFastProto(fastingScene('excused'));
    await open('fasting');
    expect(screen.getByTestId('excused-fast')).toBeTruthy();
    await screen.unmount();
    setFastProto({ discreet: true });
    await open('fasting');
    expect(screen.queryByTestId('excused-fast')).toBeNull();
    expect(screen.queryByTestId('fast-log')).toBeNull();
  });
});
