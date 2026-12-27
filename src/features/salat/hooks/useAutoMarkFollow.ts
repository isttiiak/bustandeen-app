import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { syncZikrNow } from '@/features/zikr/sync';
import { ownedKey, useCacheOwner } from '@/lib/query';

import { autoMarkAt, closedPrayers, salatOpenDay, salatToday } from '../logic/salatDay';
import { savedTrip } from '../logic/trip';
import type { AutoMark, PrayerId } from '../types';
import { SALAT } from './useSalatReads';

/**
 * "Auto-mark prayers" while the Salat tab is open (web `AutoMarkGate`, `willMarkAt`): when a prayer's time ends the
 * server is asked again, so its mark appears, and the zikr it added is read. The marking itself is the server's.
 * Answers when an open prayer of today will be marked; null when it will not. Nothing for anyone not using the mode.
 */
export function useAutoMarkFollow(auto: AutoMark | undefined, now: Date) {
  const qc = useQueryClient();
  const owner = useCacheOwner();
  const on = !!owner && auto?.on === true;
  const trip = on ? savedTrip(owner) : null;

  const windows = on
    ? `${salatToday(now)}|${salatOpenDay(now)}|${closedPrayers(now, trip).join(',')}`
    : null;
  const shown = useRef(windows);
  useEffect(() => {
    const before = shown.current;
    shown.current = windows;
    if (!owner || !windows || !before || before === windows) return;
    void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT) });
  }, [windows, owner, qc]);

  // It marked something, or took it back (a mark made through another device too).
  const rev = on ? auto.rev : undefined;
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!owner || !rev || rev === seen.current) return;
    const first = seen.current === undefined;
    seen.current = rev;
    void syncZikrNow();
    if (first) return;
    for (const part of ['log', 'analytics', 'debt']) {
      void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT, part) });
    }
  }, [rev, owner, qc]);

  return (prayer: PrayerId): Date | null => {
    if (!on || auto.checkInDue) return null;
    if (auto.handled?.date === salatToday(now) && auto.handled.ids.includes(prayer)) return null;
    const at = autoMarkAt(prayer, now, trip);
    return at && at > now ? at : null;
  };
}
