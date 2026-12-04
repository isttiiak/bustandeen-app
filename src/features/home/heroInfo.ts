import { formatTime, translateSalatName, type PrayerKey } from '@bustandeen/core';
import type { TFunction } from 'i18next';

import type { Lang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';

import {
  currentStart,
  fastingMark,
  forbiddenReason,
  formatCountdown,
  PRAYER_KEY,
  type HomeDay,
  type PrayerId,
} from './schedule';

// Everything the Home hero shows, worked out once so layout A and B stay identical in content and the
// hurried user always gets the same answer: what is now, when it ends, what is next, iftar or suhoor.
// The states are the website's (`HomePrayerHero.tsx`), from core's `getMandatoryWidget`: a forbidden time,
// else the current prayer (ʿIshāʾ: its best time to the middle of the night, then valid until Fajr), else a
// nafl window, else free time until the next prayer.
export interface HeroInfo {
  kind: 'prayer' | 'forbidden' | 'nafl' | 'between';
  /** Small line above the title: "Current prayer", "Forbidden time"... */
  label: string;
  /** The time now, minutes only, on the clock Home shows (the place's when the phone is on another zone). */
  clock: string;
  /** Prayer name, the forbidden-time reason, the nafl name, or "Next prayer coming up". */
  title: string;
  /** Start to end of the window, or ʿIshāʾ's best / late line, or the next prayer. */
  window: string;
  countLabel: string;
  countdown: string;
  /** A nafl window open beside the current prayer (Awwabin in Maghrib, Tahajjud in ʿIshāʾ), or null. */
  extra: string | null;
  /** 0 to 1 through the window; null when there is no window to show. */
  progress: number | null;
  currentId: PrayerId | null;
  next: { id: PrayerId; name: string; time: string };
  /** Iftar or suhoor row, only on a fasting day and only until Maghrib. */
  fast: { label: string; time: string; left: string } | null;
  /** One sentence for screen readers. */
  spoken: string;
}

const hm = (ms: number) => formatCountdown(ms).slice(0, 5);

export function heroInfo(
  day: HomeDay,
  now: Date,
  t: TFunction,
  lang: Lang,
  fasting: boolean
): HeroInfo {
  const n = (v: string | number) => digits(v, lang);
  const clock = (d: Date) => n(formatTime(d));
  const tr = (key: string, fallback: string) => t(key, { defaultValue: fallback });
  const prayerName = (id: PrayerKey) => t(PRAYER_KEY[id]);
  const w = day.widget;
  const left = (end: Date) => end.getTime() - now.getTime();

  const next = {
    id: w.nextMandatory,
    name: prayerName(w.nextMandatory),
    time: clock(w.nextMandatoryTime),
  };

  let kind: HeroInfo['kind'] = 'between';
  let label: string = t('home.freeTime');
  let title: string = t('home.nextPrayerComing');
  let window = `${t('home.next')}: ${next.name} ${next.time}`;
  let countLabel: string = t('app.startsIn');
  let msLeft = left(w.nextMandatoryTime);
  let progress: number | null = null;
  let currentId: PrayerId | null = null;
  let extra: string | null = null;
  const naflName = w.naflWindow ? translateSalatName(w.naflWindow.id, w.naflWindow.name, tr) : '';

  if (w.forbiddenWindow) {
    kind = 'forbidden';
    label = t('app.forbiddenTime');
    const reason = forbiddenReason(day.times, w.forbiddenWindow);
    title =
      reason === 'zenith'
        ? t('app.forbiddenZenith')
        : reason === 'sunset'
          ? t('app.forbiddenSunset')
          : reason === 'sunrise'
            ? t('salatNames.sunrise')
            : w.forbiddenWindow.label.replace('Forbidden — ', '');
    window = `${clock(w.forbiddenWindow.start)} - ${clock(w.forbiddenWindow.end)}`;
    countLabel = t('prayerTimes.endsIn');
    msLeft = left(w.forbiddenWindow.end);
  } else if (w.currentMandatory && w.currentMandatoryEnd) {
    kind = 'prayer';
    label = t('app.currentPrayer');
    currentId = w.currentMandatory;
    title = prayerName(w.currentMandatory);
    const end = w.currentMandatoryEnd;
    const start = currentStart(day, w.currentMandatory, now);
    if (w.ishaBest === true) {
      window = t('home.bestUntil', { time: clock(end) });
      countLabel = t('home.bestTimeLeftLabel');
    } else if (w.ishaBest === false) {
      window = t('home.ishaLate', { time: clock(end) });
      countLabel = t('prayerTimes.endsIn');
    } else {
      window = start ? `${clock(start)} - ${clock(end)}` : clock(end);
      countLabel = t('prayerTimes.endsIn');
    }
    msLeft = left(end);
    const span = start ? end.getTime() - start.getTime() : 0;
    progress =
      start && span > 0 ? Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / span)) : null;
    if (w.naflWindow) {
      extra = t('home.naflAlongside', { name: naflName, time: clock(w.naflWindow.end) });
    }
  } else if (w.naflWindow) {
    kind = 'nafl';
    label = t('home.naflTime');
    title = naflName;
    window = `${clock(w.naflWindow.start)} - ${clock(w.naflWindow.end)}`;
    countLabel = t('prayerTimes.endsIn');
    msLeft = left(w.naflWindow.end);
  }

  const mark = fasting ? fastingMark(day, now) : null;
  const fast = mark
    ? {
        label: mark.kind === 'suhoor' ? t('app.suhoorEnds') : t('app.iftar'),
        time: clock(mark.at),
        left: n(hm(mark.msLeft)),
      }
    : null;

  const countdown = n(formatCountdown(msLeft));
  const nowText = clock(now);
  const spoken = [
    `${t('home.timeNow')} ${nowText}`,
    `${label}: ${title}`,
    kind === 'between' ? '' : window,
    `${countLabel} ${countdown}`,
    extra ?? '',
    `${t('home.next')}: ${next.name} ${next.time}`,
    fast ? `${fast.label} ${fast.time}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  return {
    kind,
    label,
    clock: nowText,
    title,
    window,
    countLabel,
    countdown,
    extra,
    progress,
    currentId,
    next,
    fast,
    spoken,
  };
}
