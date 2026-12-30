import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { pickedBox, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import { lastDayEffect } from '../logic/lastDayEffect';
import type { LastDayQuestion } from '../logic/record';
import type { School } from '../types';
import { Choice } from './Choice';

type Pick = 'usual' | 'longest' | 'other';

/** "Which was your last excused day?" Past the longest days scholars differ, and the app does not decide: it says what each
 *  choice means, has none chosen, and nothing counts as missed until she has saved one (web issue 431). */
export function LastDayForm({
  question: q,
  school,
  today,
  busy,
  onHero = false,
  onSave,
  onCancel,
}: {
  question: LastDayQuestion;
  school: School;
  today: string;
  busy: boolean;
  /** Inside the arch, which has its own ink. */
  onHero?: boolean;
  onSave: (lastExcusedDay: string) => void;
  onCancel: () => void;
}) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const lang = useLang();
  const num = (n: number) => digits(n, lang);
  const day = (d: string) => dayText(d, lang);
  const saved = q.log.lastExcusedDay;
  const usualDay = q.usual === null ? null : addDays(q.log.startDate, q.usual - 1);
  const longestDay = addDays(q.log.startDate, q.maxDays - 1);
  const [pick, setPick] = useState<Pick | null>(
    saved === null
      ? null
      : saved === usualDay
        ? 'usual'
        : saved === longestDay
          ? 'longest'
          : 'other'
  );
  const [other, setOther] = useState<string | null>(saved);
  const chosen =
    pick === 'usual' ? usualDay : pick === 'longest' ? longestDay : pick === 'other' ? other : null;

  const effect = (last: string): string => {
    const e = lastDayEffect(last, q, today);
    const means = {
      tomorrow: () => t('rayhanah.lastDay.countTomorrow'),
      today: () => t('rayhanah.lastDay.countToday'),
      from: () => ('from' in e ? t('rayhanah.lastDay.countFrom', { date: day(e.from) }) : ''),
      past: () =>
        e.kind === 'past'
          ? t('rayhanah.lastDay.countPast', { date: day(e.from), count: e.past, n: num(e.past) })
          : '',
    }[e.kind]();
    return `${t('rayhanah.lastDay.last', { date: day(last) })} ${means}`;
  };
  const longest =
    q.log.type === 'nifas'
      ? 'rayhanah.lastDay.longestNifas'
      : school === 'hanafi'
        ? 'rayhanah.lastDay.longestHanafi'
        : 'rayhanah.lastDay.longestMajority';
  const tone = onHero ? 'hero' : 'ink';
  const quiet = onHero ? 'opacity-80' : 'opacity-70';
  const days: string[] = [];
  for (let d = q.log.startDate; d <= q.latest; d = addDays(d, 1)) days.push(d);

  return (
    <View className="gap-3 self-stretch pt-2" testID="last-day-form">
      <Text variant="lead" display weight="bold" tone={tone} accessibilityRole="header">
        {t('rayhanah.lastDay.ask')}
      </Text>
      <Text variant="small" tone={tone} fullWidth className={quiet}>
        {[
          t(q.log.endDate === null ? 'rayhanah.lastDay.todayIs' : 'rayhanah.lastDay.lasted', {
            n: num(q.dayCount),
          }),
          t(longest, { n: num(q.maxDays) }),
          t('rayhanah.lastDay.differ'),
        ].join(' ')}
      </Text>
      <View
        className="gap-2"
        accessibilityRole="radiogroup"
        accessibilityLabel={t('rayhanah.lastDay.ask')}
      >
        {usualDay !== null && q.usual !== null ? (
          <Choice
            title={t('rayhanah.lastDay.usual', { count: q.usual, n: num(q.usual) })}
            detail={effect(usualDay)}
            on={pick === 'usual'}
            onPress={() => setPick('usual')}
            testID="last-day-usual"
          />
        ) : null}
        <Choice
          title={t('rayhanah.lastDay.longest', { n: num(q.maxDays) })}
          detail={effect(longestDay)}
          on={pick === 'longest'}
          onPress={() => setPick('longest')}
          testID="last-day-longest"
        />
        <Choice
          title={t('rayhanah.lastDay.other')}
          detail={pick === 'other' && other ? effect(other) : t('rayhanah.lastDay.otherNote')}
          on={pick === 'other'}
          onPress={() => setPick('other')}
          testID="last-day-other"
        />
      </View>
      {pick === 'other' ? (
        <View
          className="flex-row flex-wrap gap-2"
          accessibilityRole="radiogroup"
          accessibilityLabel={t('rayhanah.lastDay.other')}
        >
          {days.map((d) => (
            <PressableScale
              key={d}
              haptic="select"
              onPress={() => setOther(d)}
              accessibilityRole="radio"
              accessibilityState={{ selected: other === d, checked: other === d }}
              accessibilityLabel={day(d)}
              testID={`last-day-${d}`}
              className={`min-h-tap justify-center rounded-control px-3 ${pickedBox(other === d)}`}
              shadow={pickedShadow(other === d)}
            >
              <Text variant="small" weight="bold" tight>
                {day(d)}
              </Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      <Button
        label={t('rayhanah.lastDay.save')}
        fill
        disabled={chosen === null}
        loading={busy}
        onPress={() => {
          if (chosen) onSave(chosen);
        }}
        testID="last-day-save"
      />
      {saved === null ? (
        <Text variant="small" tone={tone} fullWidth className={`text-center ${quiet}`}>
          {t('rayhanah.lastDay.until')}
        </Text>
      ) : (
        <Button label={t('common.cancel')} variant="secondary" fill onPress={onCancel} />
      )}
    </View>
  );
}
