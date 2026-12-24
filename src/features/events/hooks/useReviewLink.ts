import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { setLang } from '@/features/settings/langStore';
import { setThemeMode } from '@/theme/ThemeProvider';
import { themeModes, type ThemeMode } from '@/theme/resolve';

import { addDays } from '../data/source';
import { useCalendarCountry } from './useCalendar';

export interface ReviewLink {
  /** The day the link asks to show. */
  day: string | null;
  /** Dev only: the day to pretend it is. */
  now: string | null;
  /** Dev only: the Islamic day to pretend it is, after Maghrib. */
  islamicNow: string | null;
  country: string | null;
  /** Passed on to the next page, so a review keeps its pretend day and country. */
  carry: Record<string, string>;
}

/**
 * The day in the link, and the country. In dev builds a link can also pretend it is another day or country
 * and set the theme and language: `bustandeen://events?now=2026-12-04&country=none&theme=sand&lang=bn`.
 * `evening=1` pretends it is after Maghrib on that day.
 */
export function useReviewLink(): ReviewLink {
  const own = useCalendarCountry();
  const p = useLocalSearchParams<{
    d?: string;
    now?: string;
    evening?: string;
    country?: string;
    theme?: string;
    lang?: string;
  }>();
  useEffect(() => {
    if (!__DEV__) return;
    if (p.theme && (themeModes as readonly string[]).includes(p.theme)) {
      setThemeMode(p.theme as ThemeMode);
    }
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
  }, [p.theme, p.lang]);
  const valid = (v?: string) =>
    // The arithmetic gives a real date back unchanged, and moves 31 February on.
    v && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v ? v : null;
  const day = valid(p.d);
  if (!__DEV__) return { day, now: null, islamicNow: null, country: own, carry: {} };
  const now = valid(p.now);
  const evening = now !== null && p.evening === '1';
  return {
    day,
    now,
    islamicNow: evening ? addDays(now, 1) : null,
    country: p.country === 'none' ? null : (p.country ?? own),
    carry: {
      ...(now ? { now } : null),
      ...(evening ? { evening: '1' } : null),
      ...(p.country ? { country: p.country } : null),
    },
  };
}
