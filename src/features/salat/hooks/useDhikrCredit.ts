import { useTranslation } from 'react-i18next';

import { zikrToday } from '@/features/zikr/logic/day';
import { zikrStore } from '@/features/zikr/store';
import { prefStore } from '@/lib/prefs';
import { useToast } from '@/ui/Overlays';

import {
  getAutoCountDhikr,
  getTasbihMode,
  planDhikrCredit,
  setDhikrCredited,
  wasDhikrCredited,
  type DhikrTick,
} from '../logic/dhikr';
import type { PrayerId, SalatLog } from '../types';

/** A tick's counts on the zikr counter (web `creditDhikr`): added on the counter day of this moment, only for
 *  today's prayer date, and taken back only where they were added. */
export function useDhikrCredit(log: SalatLog | undefined, date: string, today: string) {
  const { t } = useTranslation();
  const toast = useToast();
  return (id: PrayerId, type: DhikrTick, on: boolean) => {
    const counterDay = zikrToday();
    const mode = getTasbihMode(prefStore);
    const plan = planDhikrCredit({
      type,
      on,
      was: !!log?.prayers[id]?.[type],
      date,
      today,
      autoCount: getAutoCountDhikr(prefStore),
      credited: wasDhikrCredited(prefStore, today, id, type, counterDay),
      mode,
    });
    if (plan.kind === 'none') return;
    if (plan.kind === 'todayOnly') return toast.show(t('salatTracker.dhikrTodayOnly'));
    if (plan.kind === 'markedOnly') {
      toast.show(
        t(
          type === 'tasbeeh' ? 'salatTracker.dhikrMarkedOnly' : 'salatTracker.ayatulKursiMarkedOnly'
        ),
        'success'
      );
      return;
    }
    const label = t(`salatSettings.tasbihMode.${mode}.label`);
    void zikrStore()
      .addCounts(plan.deltas)
      .then((day) => {
        if (day || !on) setDhikrCredited(prefStore, today, id, type, on, day ?? undefined);
        if (!day && on) return;
        toast.show(
          type === 'tasbeeh'
            ? t(on ? 'salatTracker.dhikrAdded' : 'salatTracker.dhikrRemoved', { label })
            : t(on ? 'salatTracker.ayatulKursiCounted' : 'salatTracker.ayatulKursiRemoved'),
          'success'
        );
      });
  };
}
