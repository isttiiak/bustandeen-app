import { getDayStartMode, setDayStartModeLocal, type DayStartMode } from '@bustandeen/core';
import { useSyncExternalStore } from 'react';

import '@/platform/coreEnv';
import { salatToday } from '@/features/salat/logic/salatDay';
import { prefStore } from '@/lib/prefs';
import { appOutbox, beforeSending, queueAccount } from '@/sync/appOutbox';

// When the counter day starts: zikr, Quran, adhkar, hifz (web `SettingsDayStartSection`, P2-14 part A). Not one of the
// synced settings: it is `dayStartMode` on the account, read at sign-in and saved with `PATCH /user/me`. The five
// prayers, the fasts and the nights never follow it (CLAUDE.md rule 5).

export const DAY_START_MODES = ['fajr', 'midnight', 'maghrib'] as const;

/** The outbox domain of the choice: the latest replaces any unsent. */
export const DAY_START_DOMAIN = 'profile.dayStart';

const listeners = new Set<() => void>();

/** Called when the day start changed, here or on another device. Returns the unsubscribe. */
export function subscribeDayStart(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function apply(mode: DayStartMode): void {
  if (getDayStartMode() === mode) return;
  setDayStartModeLocal(mode);
  listeners.forEach((l) => l());
}

/** Core's key. */
const KEY = 'bustandeen_day_start_mode';

/** The choice leaves the phone with a deleted account: core's default again. */
export function forgetDayStart(): void {
  if (prefStore.getString(KEY) === undefined) return;
  prefStore.remove(KEY);
  listeners.forEach((l) => l());
}

/** The current choice, redrawn when it changes. */
export const useDayStart = (): DayStartMode =>
  useSyncExternalStore(subscribeDayStart, getDayStartMode);

/** `prayerDatesFrom` says that this app stores prayers by prayer date (web `useUpdateProfile`). */
const bodyOf = (mode: DayStartMode) => ({ dayStartMode: mode, prayerDatesFrom: salatToday() });

/** The person's choice: on this phone at once; signed in, also on the account, for the website. */
export function chooseDayStart(mode: DayStartMode): void {
  // The option already chosen is sent again too, as on the website: the account may have missed it.
  apply(mode);
  const uid = queueAccount();
  if (!uid) return;
  void appOutbox()
    .then((outbox) => {
      outbox.replace({
        ownerUid: uid,
        domain: DAY_START_DOMAIN,
        method: 'PATCH',
        path: '/user/me',
        body: bodyOf(mode),
      });
      return outbox.flush();
    })
    .catch((e: unknown) =>
      console.error('Day start not queued', e instanceof Error ? e.name : 'unknown')
    );
}

/** The account's copy at sign-in (after `/auth/verify`). While a choice made here is still on its way, that one is
 *  the newer and stays. A value this version does not know changes nothing. `stillMe`: whether `uid` is still signed in;
 *  asked after the wait, right before the write. */
export async function syncDayStartFromServer(
  uid: string,
  user: unknown,
  stillMe: () => boolean
): Promise<void> {
  const sent = (user as { dayStartMode?: unknown } | null | undefined)?.dayStartMode;
  const mode = DAY_START_MODES.find((m) => m === sent);
  if (!mode) return;
  try {
    const outbox = await appOutbox();
    if (outbox.unsent(uid, DAY_START_DOMAIN) > 0) return;
  } catch {
    // No database: nothing can be waiting in it.
  }
  if (stillMe()) apply(mode);
}

// The server refuses a `prayerDatesFrom` more than about two days old, and the outbox answers that refusal by stopping
// every write behind it. So a choice that waited is sent with today's prayer date; its age and its place stay.
beforeSending((outbox, owner) => {
  for (const op of outbox.unsentOps(owner, DAY_START_DOMAIN)) {
    if (op.state !== 'pending') continue;
    const body = JSON.parse(op.body) as ReturnType<typeof bodyOf>;
    if (body.prayerDatesFrom !== salatToday()) outbox.rewrite(op.id, bodyOf(body.dayStartMode));
  }
});
