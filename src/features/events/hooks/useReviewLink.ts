import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { setLang } from '@/features/settings/langStore';
import { setThemeMode } from '@/theme/ThemeProvider';
import { themeModes, type ThemeMode } from '@/theme/resolve';

/** TODO(core): the user's country (profile, saved place, phone zone). Home's sample place is in Dhaka. */
const SAMPLE_COUNTRY = 'BD';

/**
 * The day in the link, and the country. In dev builds a link can also pretend it is another day or country
 * and set the theme and language: `bustandeen://events?now=2026-12-04&country=none&theme=sand&lang=bn`.
 */
export function useReviewLink(): {
  /** The day the link asks to show. */
  day: string | null;
  /** Dev only: the day to pretend it is. */
  now: string | null;
  country: string | null;
  /** Passed on to the next page, so a review keeps its pretend day and country. */
  carry: Record<string, string>;
} {
  const p = useLocalSearchParams<{
    d?: string;
    now?: string;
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
  const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const day = valid(p.d);
  if (!__DEV__) return { day, now: null, country: SAMPLE_COUNTRY, carry: {} };
  const now = valid(p.now);
  return {
    day,
    now,
    country: p.country === 'none' ? null : (p.country ?? SAMPLE_COUNTRY),
    carry: { ...(now ? { now } : null), ...(p.country ? { country: p.country } : null) },
  };
}
