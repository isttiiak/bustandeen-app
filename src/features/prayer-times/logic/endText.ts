import type { AsrPhase, IshaPhase } from '@bustandeen/core';
import type { TFunction } from 'i18next';

// When ʿAṣr and ʿIshāʾ end, in the website's words (`asrText.ts`, `ishaText.ts`), on Home and on the Prayer Times
// clock. ʿIshāʾ never says "best": its sources call the time before the middle of the night permitted, and the best
// earlier (core CHANGELOG 0.20.0).

/** Both ends while ʿAṣr's best time runs, then sunset. */
export function asrEndText(asr: AsrPhase, t: TFunction, clock: (d: Date) => string): string {
  return asr.best
    ? t('home.asrBestUntil', { best: clock(asr.bestEnd), sunset: clock(asr.end) })
    : t('home.ishaLate', { time: clock(asr.end) });
}

/** Better before the middle of the night, then until Fajr. Far north in summer ʿIshāʾ can begin after the middle: then
 *  only its end is said. */
export function ishaEndText(isha: IshaPhase, t: TFunction, clock: (d: Date) => string): string {
  const time = clock(isha.end);
  if (isha.best) return t('home.ishaBetterBefore', { time });
  return isha.middle ? t('home.ishaBetterEarlier', { time }) : `${t('prayerTimes.endsAt')} ${time}`;
}
