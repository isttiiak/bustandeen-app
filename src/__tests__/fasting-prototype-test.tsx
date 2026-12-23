import { fastingDay } from '@bustandeen/core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { QadaNotice } from '@/features/fasting/components/QadaNotice';
import { GivingCard, monthCell } from '@/features/fasting/components/RamadanCards';
import { calmText, plainText } from '@/features/fasting/logic/dayRules';
import { RamadanDayAfter, RamadanDayOffer } from '@/features/fasting/components/RamadanDayCards';
import { FASTING_SAMPLES, sampleHijri } from '@/features/fasting/proto';
import { setLang } from '@/features/settings/langStore';
import { noonOf } from '@/lib/days';
import bn from '@/locales/bn/common.json';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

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

beforeEach(() => setLang('en'));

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

describe('approved cards that wait for the server', () => {
  it('giving is a yes per kind, with no amounts', async () => {
    const onToggle = jest.fn();
    await render(
      <GivingCard chosen={['helpedSomeone']} days={3} counts="" onToggle={onToggle} lang="en" />
    );
    await fireEvent.press(screen.getByTestId('giving-gaveCharity'));
    expect(onToggle).toHaveBeenCalledWith('gaveCharity');
    expect(screen.getByTestId('giving-helpedSomeone').props.accessibilityState).toMatchObject({
      checked: true,
    });
  });
  it('the Hijri day is offered, never switched (D41)', async () => {
    const onAnswer = jest.fn();
    await render(<RamadanDayOffer onAnswer={onAnswer} />);
    expect(onAnswer).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('ramadan-day-no'));
    await fireEvent.press(screen.getByTestId('ramadan-day-yes'));
    expect(onAnswer.mock.calls).toEqual([[false], [true]]);
  });
  it('after Ramadan the earlier choice is already selected', async () => {
    const onSave = jest.fn();
    await render(<RamadanDayAfter before="midnight" onSave={onSave} />);
    await fireEvent.press(screen.getByTestId('ramadan-after-save'));
    await fireEvent.press(screen.getByTestId('ramadan-after-maghrib'));
    await fireEvent.press(screen.getByTestId('ramadan-after-save'));
    expect(onSave.mock.calls).toEqual([['midnight'], ['maghrib']]);
  });
  it.each(['en', 'bn'] as const)('have their words (%s)', async (lang) => {
    setLang(lang);
    await render(
      <>
        <GivingCard chosen={[]} days={0} counts="" onToggle={jest.fn()} lang={lang} />
        <RamadanDayOffer onAnswer={jest.fn()} />
        <RamadanDayAfter before="fajr" onSave={jest.fn()} />
      </>
    );
    const all = texts();
    expect(all.length).toBeGreaterThan(15);
    expect(all.filter((x) => KEY.test(x) || /undefined|\{\{/.test(x))).toEqual([]);
  });
});

describe('the approved wording (owner, 2026-12-23)', () => {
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
