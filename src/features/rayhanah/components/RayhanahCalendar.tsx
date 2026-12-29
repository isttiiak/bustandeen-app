import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil, weekdayName } from '@/features/events/logic/text';
import { monthCells, shiftMonth } from '@/features/salat/logic/calendar';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { calendarMarks, cycleDay, monthRange, type DayMark } from '../logic/calendar';
import { dayText } from '../logic/dayText';
import { expectedPeriod } from '../logic/expected';
import type { CycleRecord } from '../types';
import { SwitchCard } from './SwitchCard';

/** Shape and colour both tell the marks apart: a filled ring, a dashed ring, a plain tint. */
const MARK: Record<DayMark, string> = {
  hayd: 'border-2 border-pink bg-pink/35',
  nifas: 'border-2 border-warm bg-warm/35',
  expected: 'border-2 border-dashed border-pink',
  ovulation: 'border-2 border-info bg-info/25',
  fertile: 'border-2 border-transparent bg-info/25',
};
const PLAIN = 'border-2 border-transparent';

/** Her month (web `CycleCalendar`, owner's picture of 2026-12-29): noted days, expected ones, and fertile days if she wants
 *  them. A tap on a day says what it is. */
export function RayhanahCalendar({
  record,
  today,
  fertile,
  onFertile,
}: {
  record: CycleRecord;
  today: string;
  fertile: boolean;
  onFertile: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const expected = useMemo(() => expectedPeriod(record, today), [record, today]);
  const marks = useMemo(
    () => calendarMarks(record, expected, fertile, today),
    [record, expected, fertile, today]
  );
  const range = monthRange(record, marks, today);
  const num = (n: number) => digits(n, lang);
  const long = (d: string) =>
    civil(d, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const says = (d: string): string => {
    const mark = marks.get(d);
    const n = cycleDay(record, d, today);
    if (mark === 'hayd' || mark === 'nifas')
      return t(`app.herCalendar.${mark}Day`, { n: num(n ?? 1) });
    return [
      ...(mark ? [t(`app.herCalendar.${mark}Day`)] : []),
      ...(n !== null ? [t('app.herCalendar.cycleDay', { n: num(n) })] : []),
    ].join(' ');
  };
  const kinds = new Set(marks.values());
  const next = expected && expected.inDays >= 0 ? expected.start : null;
  const key = (cls: string, label: string) => (
    <View className="flex-row items-center gap-1.5">
      <View className={`h-4 w-4 rounded-full ${cls}`} />
      <Text variant="small" tone="muted">
        {label}
      </Text>
    </View>
  );
  return (
    <>
      <Card className="gap-2 p-4" testID="her-calendar">
        <View className="flex-row items-center justify-between">
          <IconButton
            icon="chevron-start"
            label={t('salatTracker.prevMonth')}
            disabled={month <= range.first}
            onPress={() => setMonth(shiftMonth(month, -1))}
            testID="her-calendar-prev"
          />
          <Text
            variant="lead"
            display
            weight="bold"
            className="flex-1 text-center"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {civil(`${month}-01`, lang, { month: 'long', year: 'numeric' })}
          </Text>
          <IconButton
            icon="chevron-end"
            label={t('salatTracker.nextMonth')}
            disabled={month >= range.last}
            onPress={() => setMonth(shiftMonth(month, 1))}
            testID="her-calendar-next"
          />
        </View>
        <View
          className="flex-row"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {[0, 1, 2, 3, 4, 5, 6].map((w) => (
            <Text
              key={w}
              variant="caption"
              tone="muted"
              tight
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              className="flex-1 text-center"
            >
              {weekdayName(w, lang, 'short')}
            </Text>
          ))}
        </View>
        <View className="flex-row flex-wrap">
          {monthCells(month).map((d, i) => {
            if (!d) return <View key={`b${i}`} className="w-[14.28%]" />;
            const mark = marks.get(d);
            return (
              <PressableScale
                key={d}
                haptic="select"
                onPress={() => setDay(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: d === day }}
                accessibilityLabel={[
                  ...(d === today ? [t('common.today')] : []),
                  long(d),
                  ...(says(d) ? [says(d)] : []),
                ].join(', ')}
                testID={`her-day-${d}`}
                containerClassName="w-[14.28%]"
                className="min-h-tap items-center justify-center"
              >
                <View
                  className={`h-10 w-10 items-center justify-center rounded-full ${mark ? MARK[mark] : PLAIN}`}
                >
                  <Text variant="small" weight="bold" tight tabular maxFontSizeMultiplier={1.3}>
                    {num(Number(d.slice(8)))}
                  </Text>
                </View>
                {/* Today and the chosen day are lines below, so they never hide a mark. */}
                <View
                  className={`h-[3px] w-5 rounded-full ${d === day ? 'bg-emerald' : d === today ? 'bg-ink/60' : ''}`}
                />
              </PressableScale>
            );
          })}
        </View>
        <View className="flex-row flex-wrap gap-x-4 gap-y-1.5" testID="her-calendar-key">
          {key(MARK.hayd, t('app.herCalendar.hayd'))}
          {kinds.has('nifas') ? key(MARK.nifas, t('app.herCalendar.nifas')) : null}
          {kinds.has('expected') ? key(MARK.expected, t('app.herCalendar.expected')) : null}
          {kinds.has('fertile') ? key(MARK.fertile, t('app.herCalendar.fertile')) : null}
        </View>
        <View
          className="gap-0.5 rounded-control border border-border bg-surface/50 p-3"
          accessibilityLiveRegion="polite"
          testID="her-day-note"
        >
          <Text weight="bold">{long(day)}</Text>
          <Text variant="small" tone="muted" fullWidth>
            {says(day) || t('app.herCalendar.nothing')}
          </Text>
          {day === today && next ? (
            <Text variant="small" tone="muted" fullWidth>
              {t('app.herCalendar.next', { date: dayText(next, lang) })}
            </Text>
          ) : null}
        </View>
      </Card>
      {record.pregnancy ? null : (
        <SwitchCard
          title={t('app.herCalendar.fertileTitle')}
          note={t('app.herCalendar.fertileNote')}
          value={fertile}
          onChange={onFertile}
          testID="setting-fertile"
        >
          {fertile && !kinds.has('fertile') ? (
            <Text variant="small" tone="gold" fullWidth>
              {t('app.herCalendar.fertileWaits')}
            </Text>
          ) : null}
        </SwitchCard>
      )}
    </>
  );
}
