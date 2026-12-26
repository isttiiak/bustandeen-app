import { getUserTimezoneOffset } from '@bustandeen/core';

import { api } from '@/lib/api';

import type { QuranSummary } from '../types';

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

type Answer = Partial<Omit<QuranSummary, 'profile' | 'todayByTrack' | 'khatam'>> & {
  profile?: Partial<QuranSummary['profile']>;
  todayByTrack?: Partial<QuranSummary['todayByTrack']>;
  khatam?: Partial<QuranSummary['khatam']>;
};

/** Only what the app uses, with every field there: an older or shorter answer never breaks a screen. */
function summaryOf(res: Answer | undefined): QuranSummary {
  const p = res?.profile;
  return {
    profile: {
      dailyGoalAyat: count(p?.dailyGoalAyat),
      currentAyah: count(p?.currentAyah),
      khatmCount: count(p?.khatmCount),
      khatamStartedAt: p?.khatamStartedAt ?? null,
      readerPos: p?.readerPos ?? {},
      readerReach: p?.readerReach ?? {},
      sessionDetails: p?.sessionDetails ?? true,
      savedDuas: p?.savedDuas ?? [],
    },
    todayAyat: count(res?.todayAyat),
    todayByTrack: {
      khatam: count(res?.todayByTrack?.khatam),
      read: count(res?.todayByTrack?.read),
      listen: count(res?.todayByTrack?.listen),
    },
    khatam: {
      last30Ayat: count(res?.khatam?.last30Ayat),
      activeDays30: count(res?.khatam?.activeDays30),
      pace: res?.khatam?.pace ?? null,
    },
    goalMet: res?.goalMet ?? false,
    streak: count(res?.streak),
    bestStreak: count(res?.bestStreak),
    last7: (res?.last7 ?? []).map(({ date, units }) => ({ date, units })),
    estDaysToKhatm: res?.estDaysToKhatm ?? null,
    bookmarks: (res?.bookmarks ?? []).map(({ surah, ayah }) => ({ surah, ayah })),
  };
}

/** Goal, streak, khatam, places and bookmarks (`GET /api/quran/summary?today=`). `today` is the counter day. */
export async function fetchQuranSummary(uid: string, today: string): Promise<QuranSummary> {
  return summaryOf(
    await api.request<Answer>('/quran/summary', {
      query: { today, timezoneOffset: String(getUserTimezoneOffset()) },
      asUid: uid,
    })
  );
}

/** Forgets which surahs, āyāt, tafsir and notes the account's sessions held; their times stay. Online only, never queued. */
export async function clearSessionDetails(uid: string): Promise<void> {
  await api.request('/quran/session-details', { method: 'DELETE', asUid: uid });
}

/** Back to the first āyah, with no khatam started; the number completed stays. Online only, never queued. */
export async function resetKhatam(uid: string): Promise<void> {
  await api.request('/quran/khatam/reset', {
    method: 'POST',
    body: { timezoneOffset: getUserTimezoneOffset() },
    asUid: uid,
  });
}
