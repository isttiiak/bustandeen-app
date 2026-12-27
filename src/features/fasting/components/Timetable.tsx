import { formatTime } from '@bustandeen/core';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { HIJRI_ERA } from '@/features/events/content/data';
import { civil, civilShort } from '@/features/events/logic/text';
import type { OpenRamadan } from '@/features/hijri/logic/openDay';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useStartMayChange } from '../hooks/useFastDayRule';
import { useMethodName, useSafetyMinutes, useTimetable } from '../hooks/useTimetable';
import type { RamadanBasis } from '../logic/ramadan';
import {
  datesKnown,
  timetableTens,
  type TimetableRow,
  type TimetableTen,
} from '../logic/timetable';
import { basisText, CardTitle } from './parts';

// The month timetable on the Ramadan page (R5 item B; layout B, the owner's choice of 2026-12-27).

/** How the row is laid out at the phone's text size: `short`: short weekdays, "Today" above the date; `stacked`: the two
 *  times under the date, each with its name, as they no longer fit beside it. */
function useRowLayout() {
  const { fontScale } = useWindowDimensions();
  const short = fontScale > 1.1;
  return { short, stacked: fontScale > 1.35, column: short ? WIDE : COLUMN };
}

const COLUMN = { fast: 'w-[12%]', date: 'min-w-0 flex-1', time: 'w-[26%]' } as const;
/** With larger text the short weekday leaves room for wider times. */
const WIDE = { ...COLUMN, fast: 'w-[14%]', time: 'w-[30%]' } as const;

const styles = StyleSheet.create({ end: { textAlign: 'end' } });

/** The columns' names. Decorative for a screen reader: every row says them itself. */
function TimetableHead() {
  const { t } = useTranslation();
  const { stacked, column } = useRowLayout();
  if (stacked) return null;
  const name = (text: string, className: string) => (
    <Text
      variant="caption"
      tone="muted"
      weight="semibold"
      tight
      fullWidth
      className={className}
      style={className === column.time ? styles.end : undefined}
    >
      {text}
    </Text>
  );
  return (
    <View
      className="flex-row items-center px-2 py-1.5"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {name(t('ramadan.timetableFast'), column.fast)}
      {name(t('ramadan.timetableDate'), column.date)}
      {name(t('ramadan.suhoorEndsFajr'), column.time)}
      {name(t('app.iftar'), column.time)}
    </View>
  );
}

const FRAME = {
  today: 'rounded-control border-2 border-gold bg-gold/10 px-1.5 py-2',
  possible: 'mt-2 gap-1 rounded-control border border-dashed border-gold px-[7px] py-2',
  plain: 'border-b border-border px-2 py-2',
  last: 'px-2 py-2',
} as const;

const TimetableDay = memo(function TimetableDay({
  row,
  last,
  lang,
}: {
  row: TimetableRow;
  /** The group's last row: its line is the group's. */
  last: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const { short, stacked, column } = useRowLayout();
  const isToday = row.when === 'today';
  // Muted, not faint: a day gone by can still be read.
  const tone = row.when === 'past' ? 'muted' : 'ink';
  const time = (d: Date | undefined) => (d ? digits(formatTime(d), lang) : '-');
  const suhoor = time(row.times?.sehri);
  const iftar = time(row.times?.maghrib);
  const note = row.mayBeEid ? t('ramadan.timetableMayBeEid') : null;
  const today = (
    <Text variant="caption" tone="gold" weight="bold" tight>
      {t('common.today')}
    </Text>
  );
  const cell = (text: string) => (
    <Text
      variant="small"
      tone={tone}
      weight="semibold"
      tabular
      tight
      fullWidth
      className={stacked ? '' : column.time}
      style={stacked ? undefined : styles.end}
    >
      {text}
    </Text>
  );
  const named = (name: string, value: string) => (
    <View className="flex-row flex-wrap items-center justify-between gap-x-2">
      <Text variant="caption" tone="muted" tight>
        {name}
      </Text>
      {cell(value)}
    </View>
  );
  return (
    <View
      accessible
      accessibilityLabel={[
        row.possible ? t('ramadan.sheetPossible30') : null,
        `${t('ramadan.timetableFast')} ${digits(row.fast, lang)}`,
        civil(row.date, lang, { weekday: 'long', day: 'numeric', month: 'long' }),
        isToday ? t('common.today') : null,
        row.times
          ? `${t('ramadan.suhoorEndsFajr')} ${suhoor}, ${t('app.iftar')} ${iftar}`
          : t('ramadan.timetableNoSun'),
        note,
      ]
        .filter(Boolean)
        .join(', ')}
      className={
        // A possible 30th stays dashed on its own day too: the date is today's, the fast is not certain.
        FRAME[row.mayBeEid ? 'possible' : isToday ? 'today' : last ? 'last' : 'plain']
      }
      testID={`timetable-${row.fast}`}
    >
      {row.possible ? (
        <Text variant="small" weight="bold">
          {t('ramadan.sheetPossible30')}
        </Text>
      ) : null}
      <View className="flex-row items-center">
        <Text
          weight="bold"
          tone={row.when === 'past' ? 'muted' : 'gold'}
          tabular
          tight
          className={column.fast}
        >
          {digits(row.fast, lang)}
        </Text>
        <View className={column.date}>
          {isToday && short ? today : null}
          <Text variant="small" weight="semibold" tone={tone} tight>
            {civilShort(row.date, lang)}
          </Text>
          <View className="flex-row flex-wrap items-center gap-x-1.5">
            <Text variant="caption" tone="muted" tight>
              {civil(row.date, lang, { weekday: short ? 'short' : 'long' })}
            </Text>
            {isToday && !short ? today : null}
          </View>
          {stacked ? (
            <>
              {named(t('ramadan.suhoorEndsFajr'), suhoor)}
              {named(t('app.iftar'), iftar)}
            </>
          ) : null}
        </View>
        {stacked ? null : (
          <>
            {cell(suhoor)}
            {cell(iftar)}
          </>
        )}
      </View>
      {note ? <Text variant="caption">{note}</Text> : null}
    </View>
  );
});

/** Said until the month is announced: the dates are expected, and what they rest on. */
function ExpectedDates({ basis }: { basis: string }) {
  const { t } = useTranslation();
  return (
    <View
      className="flex-row items-start gap-2.5 rounded-control border border-gold/50 p-2.5"
      accessible
      testID="timetable-expected"
    >
      <Icon name="moon" size={18} color="gold" />
      <View className="flex-1">
        <Text variant="small" weight="bold">
          {t('ramadan.timetableExpected')}
        </Text>
        <Text variant="caption" tone="muted">
          {basis}
        </Text>
      </View>
    </View>
  );
}

/** One ten: its name opens and closes it, and its times are worked out only while it is open. */
function Ten({
  ten,
  possible30,
  today,
  lang,
}: {
  ten: TimetableTen;
  possible30: string | null;
  today: string;
  lang: Lang;
}) {
  const { t } = useTranslation();
  // Until it is tapped it follows today, so the next ten opens by itself.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const open = tapped ?? ten.current;
  const name = t('ramadan.timetableTen', {
    from: digits(ten.from, lang),
    to: digits(ten.to, lang),
  });
  return (
    <View className="border-t border-border">
      <PressableScale
        onPress={() => setTapped(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={name}
        className="min-h-tap flex-row items-center gap-2"
        testID={`timetable-ten-${ten.from}`}
      >
        <Text variant="small" weight="bold" className="flex-1" tight>
          {name}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="ink" />
      </PressableScale>
      {open ? <TenRows ten={ten} possible30={possible30} today={today} lang={lang} /> : null}
    </View>
  );
}

function TenRows({
  ten,
  possible30,
  today,
  lang,
}: {
  ten: TimetableTen;
  possible30: string | null;
  today: string;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const rows = useTimetable(ten.days, possible30, today) ?? [];
  return (
    <View className="pb-3">
      <TimetableHead />
      {rows.map((r, i) => (
        <TimetableDay key={r.date} row={r} last={i === rows.length - 1} lang={lang} />
      ))}
      {rows.some((r) => !r.times) ? (
        <Text variant="caption" className="px-2 pt-2" testID="timetable-no-sun">
          {t('ramadan.timetableNoSun')}
        </Text>
      ) : null}
    </View>
  );
}

/** The Ramadan page's timetable: every fast's date, end of suhoor and iftar, in tens with today's open. */
export function RamadanTimetable({
  month,
  today,
  basis,
  place,
  onSetPlace,
  lang,
}: {
  month: OpenRamadan;
  /** Core `fastDate`. */
  today: string;
  basis: RamadanBasis;
  /** The saved place's name; null without one. */
  place: string | null;
  onSetPlace: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const method = useMethodName();
  const safety = useSafetyMinutes();
  const tens = useMemo(() => timetableTens(month, today), [month, today]);
  const restsOn = basisText(t, basis, lang, useStartMayChange(month, today));
  return (
    <Card className="gap-3 p-3" testID="ramadan-timetable">
      <CardTitle mark={<Icon name="clock" size={20} color="gold" />}>
        {t('ramadan.timetableTitle')}
      </CardTitle>
      {place ? (
        <>
          <Text variant="small" tone="gold" weight="semibold" testID="timetable-for">
            {`${t('ramadan.ramadanYear', { year: digits(month.hijriYear ?? '', lang) })} ${HIJRI_ERA[lang]} · ${place}`}
          </Text>
          {datesKnown(basis) ? (
            <Text variant="caption" tone="muted">
              {restsOn}
            </Text>
          ) : (
            <ExpectedDates basis={restsOn} />
          )}
          <View>
            {tens.map((ten) => (
              <Ten
                key={`${month.hijriYear}-${ten.from}`}
                ten={ten}
                possible30={month.possible30}
                today={today}
                lang={lang}
              />
            ))}
          </View>
          <Text variant="caption" tone="muted" testID="timetable-method">
            {t('ramadan.timetableMethod', { method })}
          </Text>
          {safety ? (
            <Text variant="caption" tone="muted" testID="timetable-safety">
              {t('ramadan.timetableSafetyBd', {
                suhoor: digits(safety.suhoor, lang),
                iftar: digits(safety.iftar, lang),
              })}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <Text variant="small">{t('ramadan.timetableNeedsPlace')}</Text>
          <Button
            label={t('prayerTimes.setLocation')}
            icon="location"
            variant="secondary"
            onPress={onSetPlace}
            fill
            testID="timetable-set-place"
          />
        </>
      )}
    </Card>
  );
}
