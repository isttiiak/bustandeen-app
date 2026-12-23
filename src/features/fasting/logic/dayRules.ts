import type { FastCautionId, FastingDay, RecommendedFastId } from '@bustandeen/core';

import type { FastingCategory, FastingStatus } from '../types';

// What the Fasting page asks before it logs (web `pages/FastingTracker.tsx` `requestLog`). The day's own rules come
// from core's `fastingDay`; nothing is decided here about what is allowed.

/** Days with their own virtue: fasting them is not singling out a Friday or Saturday. */
const OWN_VIRTUE: readonly RecommendedFastId[] = ['arafah', 'ashura', 'ayyam_bid'];

const fasts = (s: FastingStatus | undefined) => s === 'completed' || s === 'intended';

/**
 * The cautions to confirm before this fast is logged. Only a voluntary fast is asked about. The day of doubt is
 * always asked; a lone Friday or Saturday is not when the day before or after is fasted too, or when the day has its
 * own virtue.
 */
export function cautionsToConfirm(
  day: Pick<FastingDay, 'cautions' | 'recommended'>,
  category: FastingCategory,
  before: FastingStatus | undefined,
  after: FastingStatus | undefined
): FastCautionId[] {
  if (category !== 'voluntary') return [];
  const joined = fasts(before) || fasts(after);
  const ownVirtue = day.recommended.some((r) => OWN_VIRTUE.includes(r));
  return day.cautions.filter((c) => c === 'day_of_doubt' || (!joined && !ownVirtue));
}

/** Website text with its link markers (`<1>Bukhārī 2017</1>`) removed: the app lists the sources under the text,
 *  each with its own 48 dp tap area. */
export const plainText = (s: string): string => s.replace(/<\/?\w+>/g, '');

/** Website text without its bracketed citations ("(<1>Muslim 335</1>)"): the cards stay calm and the sources are
 *  listed once, in the page's "Sources and notes" (owner, 2026-12-23). */
export const calmText = (s: string): string => plainText(s.replace(/\s*\([^()]*<\d>[^()]*\)/g, ''));

/** The Ramadan day that worship counts for at this moment: from Maghrib the next day's (the Hijri day), so the first
 *  night counts and the evening after the last fast does not. `fast` is the civil day's fast, 0 on the eve; null
 *  outside Ramadan. */
export function ramadanWorshipDay(
  fast: number,
  afterMaghrib: boolean,
  total: number
): number | null {
  const n = afterMaghrib ? fast + 1 : fast;
  return n >= 1 && n <= total ? n : null;
}
