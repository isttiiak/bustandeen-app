import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { FastingStatus } from '../types';

import { civil } from '@/features/events/logic/text';
import { PrayerMark } from '@/features/salat/components/PrayerMark';
import type { RowKind } from '@/features/salat/logic/display';
import type { PrayerId } from '@/features/salat/types';
import type { RamadanDay } from '@bustandeen/core';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { ListItem } from '@/ui/Layout';
import { PressableScale } from '@/ui/PressableScale';
import { useTheme } from '@/theme/ThemeProvider';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import { calmText } from '../logic/dayRules';
import { GIVING, type Giving } from '../logic/ramadan';
import { CardTitle, Star, WillSync } from './parts';

// The Ramadan page's cards (web `components/ramadan/*`), in the website's order.

export interface WorshipTile {
  id: string;
  label: string;
  value: string;
  hint: string;
  onPress: () => void;
}

/** Today's worship as on the website: four numbers. Salat goes to its card on this page, the others to their own
 *  pages; reading the Quran is one tap. */
export function WorshipStrip({
  tiles,
  onRead,
}: {
  tiles: readonly WorshipTile[];
  onRead: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 p-4" testID="ramadan-worship">
      <CardTitle mark={<Icon name="clock" size={20} color="gold" />}>
        {t('ramadan.todaysWorship')}
      </CardTitle>
      <View className="-m-1 flex-row flex-wrap">
        {tiles.map((x) => (
          <View key={x.id} className="w-1/2 p-1">
            <PressableScale
              onPress={x.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${x.label}: ${x.value}, ${x.hint}`}
              className="min-h-[104px] rounded-control border border-border bg-surface/50 p-3"
              testID={`worship-${x.id}`}
            >
              <Text variant="caption" tone="muted" weight="semibold">
                {x.label}
              </Text>
              <Text variant="h2" tabular>
                {x.value}
              </Text>
              <Text variant="caption" tone="muted">
                {x.hint}
              </Text>
            </PressableScale>
          </View>
        ))}
      </View>
      <ListItem
        title={t('ramadan.readQuran')}
        leading={<Icon name="book" size={20} color="emerald" />}
        onPress={onRead}
        testID="ramadan-read-quran"
      />
    </Card>
  );
}

/** Giving and helping: a yes for the day, never an amount (owner, 2026-12-23). Not on the page yet: the server has
 *  nowhere to keep it. */
export function GivingCard({
  chosen,
  days,
  counts,
  onToggle,
  lang,
}: {
  chosen: readonly Giving[];
  days: number;
  counts: string;
  onToggle: (g: Giving) => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 p-4" testID="ramadan-giving">
      <CardTitle mark={<Icon name="heart" size={20} color="gold" />}>
        {t('ramadan.givingTitle')}
      </CardTitle>
      <View className="gap-2">
        {GIVING.map((g) => {
          const on = chosen.includes(g);
          return (
            <PressableScale
              key={g}
              haptic="select"
              onPress={() => onToggle(g)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(`ramadan.${g}`)}
              className={`min-h-tap flex-row items-center gap-3 rounded-control border px-3 ${on ? 'border-gold/50 bg-gold/15' : 'border-border bg-surface/50'}`}
              testID={`giving-${g}`}
            >
              <Text weight="semibold" className="flex-1 py-2">
                {t(`ramadan.${g}`)}
              </Text>
              <View
                className={`h-6 w-6 items-center justify-center rounded-full border ${on ? 'border-gold bg-gold/20' : 'border-ink/30'}`}
              >
                {on ? <Icon name="check" size={14} color="gold" /> : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
      <View>
        <Text variant="small" weight="semibold">
          {t('ramadan.givingDays', { count: digits(days, lang) as never })}
        </Text>
        <Text variant="caption" tone="muted">
          {counts}
        </Text>
        <Text variant="caption" tone="muted">
          {t('ramadan.givingNote')}
        </Text>
      </View>
    </Card>
  );
}

export interface SalatRow {
  id: PrayerId;
  name: string;
  kind: RowKind;
  /** Shown only: a tap changes nothing. */
  fixed?: boolean;
}

/** Today's five prayers with tarawih under Isha (web `RamadanSalatCard`). Details stay on the Salat tab. */
export function RamadanSalat({
  rows,
  done,
  excused,
  discreet,
  tarawih,
  tarawihWaiting,
  tahajjud,
  tahajjudNight,
  night,
  only30,
  onMark,
  onTarawih,
  onTahajjud,
  onOpen,
  lang,
}: {
  rows: readonly SalatRow[];
  done: number;
  excused: boolean;
  /** Discreet mode: every Done prayer is the same short row, as on the Salat tab, so an excused one does not stand out. */
  discreet: boolean;
  tarawih: boolean;
  tarawihWaiting: boolean;
  tahajjud: boolean;
  /** The night tahajjud is kept for, when it is not tarawih's (between Maghrib and Isha it is last night). */
  tahajjudNight: string | null;
  /** Null once Ramadan has ended: no tarawih. */
  night: number | null;
  /** The night comes only if Ramadan has 30 days. */
  only30: boolean;
  onMark: (id: PrayerId, status: 'done' | 'kaza') => void;
  onTarawih: () => void;
  onTahajjud: () => void;
  onOpen: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<PrayerId | null>(null);
  const nightLine =
    night == null
      ? null
      : [
          t('ramadanSalat.tarawihNight', { night: digits(night, lang) }),
          ...(only30 ? [t('ramadan.sheetPossible30')] : []),
        ].join(' · ');
  return (
    <Card className="gap-3 p-4" testID="ramadan-salat">
      <View className="flex-row items-center">
        <View className="flex-1">
          <CardTitle mark={<Icon name="mosque" size={20} color="emerald" />}>
            {t('ramadanSalat.todaysSalat')}
          </CardTitle>
        </View>
        {excused ? null : (
          <Text weight="bold" tabular>{`${digits(done, lang)}/${digits(5, lang)}`}</Text>
        )}
      </View>
      {excused ? (
        <Text tone="pink">{t('home.excused')}</Text>
      ) : (
        <View className="gap-2">
          {rows.map((r) =>
            discreet && r.kind === 'done' && (r.fixed || opened !== r.id) ? (
              <DoneRow
                key={r.id}
                name={r.name}
                note={!!r.fixed && opened === r.id}
                onPress={() => setOpened(opened === r.id ? null : r.id)}
                testID={`ramadan-prayer-${r.id}`}
              />
            ) : (
              <View
                key={r.id}
                className={`flex-row items-center gap-2 rounded-control border ps-3 ${r.kind === 'done' ? 'border-data-good/40 bg-data-good/10' : r.kind === 'kaza' ? 'border-gold/40 bg-gold/10' : 'border-border bg-surface/50'}`}
              >
                <PrayerMark kind={r.kind} size={22} onHero={false} />
                <Text weight="semibold" className="min-w-0 flex-1 py-3">
                  {r.name}
                </Text>
                {r.kind === 'excused' ? (
                  <Text variant="small" tone="pink" weight="semibold" className="py-3 pe-3">
                    {t('salatTracker.excusedPrayer')}
                  </Text>
                ) : r.kind === 'locked' ? null : (
                  <>
                    <Mark
                      label={t('salatTracker.done')}
                      name={r.name}
                      on={r.kind === 'done'}
                      tone="emerald"
                      onPress={() => onMark(r.id, 'done')}
                    />
                    <Mark
                      label={t('salatTracker.kaza')}
                      name={r.name}
                      on={r.kind === 'kaza'}
                      tone="gold"
                      onPress={() => onMark(r.id, 'kaza')}
                    />
                  </>
                )}
              </View>
            )
          )}
          {night == null ? null : (
            <NightRow
              name={t('ramadanSalat.tarawih')}
              line={nightLine}
              on={tarawih}
              onPress={onTarawih}
              waiting={tarawihWaiting}
              testID="ramadan-tarawih"
            />
          )}
          <NightRow
            name={t('salatNames.tahajjud')}
            line={tahajjudNight ?? nightLine}
            on={tahajjud}
            onPress={onTahajjud}
            testID="ramadan-tahajjud"
          />
          <PressableScale
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={t('home.timelineOpenSalat')}
            className="min-h-tap flex-row items-center justify-center gap-1"
          >
            <Text variant="small" tone="gold" weight="semibold" tight>
              {t('home.timelineOpenSalat')}
            </Text>
            <Icon name="chevron-end" size={14} color="gold" mirrorInRtl />
          </PressableScale>
        </View>
      )}
    </Card>
  );
}

/** Discreet mode: a Done prayer. A tap opens its buttons, or says that there is nothing to change (the Salat tab's
 *  words). */
function DoneRow({
  name,
  note,
  onPress,
  testID,
}: {
  name: string;
  note: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const label = `${name}, ${t('salatTracker.done')}`;
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: note }}
      accessibilityLabel={note ? `${label}, ${t('app.salat.nothingToChange')}` : label}
      className="min-h-tap rounded-control border border-data-good/40 bg-data-good/10 px-3"
      testID={testID}
    >
      <View className="min-h-tap flex-row items-center gap-2">
        <PrayerMark kind="done" size={22} onHero={false} />
        <Text weight="semibold" className="min-w-0 flex-1 py-3">
          {name}
        </Text>
        <Text variant="small" tone="emerald" weight="semibold">
          {t('salatTracker.done')}
        </Text>
      </View>
      {note ? (
        <Text variant="small" tone="muted" className="pb-3">
          {t('app.salat.nothingToChange')}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/** A prayer of the night, kept by its night. */
function NightRow({
  name,
  line,
  on,
  onPress,
  waiting = false,
  testID,
}: {
  name: string;
  line: string | null;
  on: boolean;
  onPress: () => void;
  /** Not on the server yet. */
  waiting?: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View
      className={`flex-row items-center gap-2 rounded-control border ps-3 ${on ? 'border-info/50 bg-info/10' : 'border-border bg-surface/50'}`}
    >
      <Icon name="moon" size={20} color="info" />
      <View className="min-w-0 flex-1 py-2">
        <Text weight="semibold">{name}</Text>
        {line ? (
          <Text variant="caption" tone="muted">
            {line}
          </Text>
        ) : null}
        {waiting ? <WillSync /> : null}
      </View>
      <Mark
        label={t('salatTracker.done')}
        name={line ? `${name}, ${line}` : name}
        on={on}
        tone="info"
        onPress={onPress}
        testID={testID}
      />
    </View>
  );
}

const MARK_ON = {
  emerald: 'border-data-good/60 bg-data-good/20',
  gold: 'border-gold/60 bg-gold/20',
  info: 'border-info/60 bg-info/20',
} as const;

function Mark({
  label,
  name,
  on,
  tone,
  onPress,
  testID,
}: {
  label: string;
  name: string;
  on: boolean;
  tone: keyof typeof MARK_ON;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${name}, ${label}`}
      testID={testID}
      className={`min-h-tap min-w-tap items-center justify-center rounded-control border px-3 ${on ? MARK_ON[tone] : 'border-border bg-deep'}`}
    >
      <Text variant="small" weight="bold" tone={on ? tone : 'muted'} tight>
        {label}
      </Text>
    </PressableScale>
  );
}

const LAST_TEN = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30] as const;

/** The last ten nights (web `RamadanLastTen`), all in one row: from the iftar of the 20th fast. */
export function LastTen({
  night,
  isNight,
  total,
  open30,
  tarawih,
  lang,
}: {
  night: number;
  /** Between Maghrib and Fajr. By day `night` is the one that has passed. */
  isNight: boolean;
  /** The nights this Ramadan has, or may have. */
  total: number;
  /** Whether there is a 30th night is not known yet. */
  open30: boolean;
  /** The nights tarawih was logged. */
  tarawih: ReadonlySet<number>;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shownTonight = isNight && night >= LAST_TEN[0] && night <= total;
  return (
    <Card className="gap-2 border-info/40 p-4" testID="ramadan-last-ten">
      <CardTitle mark={<Star size={20} color="info" />}>{t('ramadan.lastTenNights')}</CardTitle>
      {isNight && night % 2 === 1 ? (
        <Text variant="small" tone="info" weight="bold">
          {t('ramadan.tonightOddNight', { night: digits(night, lang) })}
        </Text>
      ) : null}
      <View className="my-1 flex-row flex-wrap justify-between gap-y-2">
        {LAST_TEN.filter((n) => n <= total).map((n) => {
          const prayed = tarawih.has(n);
          const tonight = isNight && n === night;
          const maybe = open30 && n === 30;
          return (
            <View
              key={n}
              className="w-[18%] items-center"
              accessible
              accessibilityLabel={[
                t('ramadanSalat.tarawihNight', { night: digits(n, lang) }),
                ...(tonight ? [t('app.ramadanDay.tonight')] : []),
                ...(prayed ? [`${t('ramadanSalat.tarawih')}: ${t('salatTracker.done')}`] : []),
                ...(maybe ? [t('ramadan.sheetPossible30')] : []),
              ].join(', ')}
              testID={`ramadan-night-${n}`}
            >
              <View
                className={`h-11 w-11 items-center justify-center rounded-full ${prayed ? 'bg-emerald' : 'bg-surface/50'}`}
                testID={prayed ? `ramadan-prayed-${n}` : undefined}
                style={{
                  borderWidth: n % 2 ? 2.5 : 1,
                  borderColor: theme.color(n % 2 ? 'gold' : 'border'),
                  borderStyle: maybe ? 'dashed' : 'solid',
                }}
              >
                <Text
                  weight="bold"
                  tone="ink"
                  tabular
                  tight
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                  style={prayed ? { color: theme.color('void') } : undefined}
                >
                  {digits(n, lang)}
                </Text>
              </View>
              {/* Tonight is a dot, never a fill: the fill says tarawih was prayed. Its room is kept for every night. */}
              <View className={`mt-1 h-1.5 w-1.5 rounded-full ${tonight ? 'bg-info' : ''}`} />
            </View>
          );
        })}
      </View>
      <Text variant="caption" tone="muted">
        {[
          t('app.ramadanDay.tenNights'),
          ...(shownTonight ? [t('app.ramadanDay.tonightDot')] : []),
          ...(open30 ? [t('app.ramadanDay.night30')] : []),
        ].join(' ')}
      </Text>
      <Text variant="small">{calmText(t('ramadan.laylatalQadrNote'))}</Text>
      <Text variant="small" tone="muted">
        {t('ramadan.nightBeginsNote')}
      </Text>
    </Card>
  );
}

type CellKind = FastingStatus | 'excused' | 'none' | 'ahead';

/** What a day of the month shows. An excused day never shows as fasted; in discreet mode it looks like any other
 *  unlogged day. */
export function monthCell(
  n: number,
  today: number,
  log: FastingStatus | undefined,
  excused: boolean,
  discreet: boolean
): CellKind {
  if (excused && n <= today) return discreet ? 'none' : 'excused';
  if (log) return log;
  return n < today ? 'none' : 'ahead';
}

const CELL: Record<CellKind, { fill: string; edge: string }> = {
  completed: { fill: 'bg-data-good/15', edge: 'border-data-good/50' },
  intended: { fill: 'bg-info/15', edge: 'border-info/40' },
  broken: { fill: 'bg-danger/10', edge: 'border-danger/40' },
  excused: { fill: 'bg-pink/15', edge: 'border-pink/40' },
  none: { fill: 'bg-shade/20', edge: 'border-border' },
  ahead: { fill: 'bg-surface/60', edge: 'border-border' },
};

const ASHRA = [
  { from: 1, to: 10, name: 'ramadan.ashraRahmah', sub: 'ramadan.ashraMercy' },
  { from: 11, to: 20, name: 'ramadan.ashraMaghfirah', sub: 'ramadan.ashraForgiveness' },
  { from: 21, to: 30, name: 'ramadan.ashraItq', sub: 'ramadan.ashraFreedom' },
] as const;

/** The month in its three tens (web `RamadanMonthGrid`). */
export function RamadanMonth({
  days,
  possible30,
  today,
  fasts,
  tarawih,
  excused,
  discreet,
  lang,
}: {
  days: readonly RamadanDay[];
  /** The date of the last day while it is only possible: dashed, and said so. */
  possible30: string | null;
  today: number;
  fasts: ReadonlyMap<number, FastingStatus>;
  tarawih: ReadonlySet<number>;
  excused: readonly number[];
  /** Hide her days (web `useDiscreet`). */
  discreet: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const num = (n: number) => digits(n, lang);
  const spoken: Record<CellKind, string | null> = {
    completed: t('ramadan.legendFasted'),
    intended: t('fasting.intended'),
    broken: t('ramadan.legendBroken'),
    excused: t('home.excused'),
    none: t('salatTracker.notLogged'),
    ahead: null,
  };
  return (
    <Card className="gap-4 p-4" testID="ramadan-month">
      <CardTitle mark={<Icon name="moon" size={20} color="gold" />}>
        {t('ramadan.yourMonth')}
      </CardTitle>
      {ASHRA.map((g) => (
        <View key={g.from} className="gap-2">
          <View className="flex-row flex-wrap items-center gap-x-2">
            <Text variant="small" weight="bold" tone="gold">
              {t(g.name)}
            </Text>
            <Text variant="caption" tone="muted">
              {`${t(g.sub)} · ${t('ramadan.daysRange', { from: num(g.from), to: num(Math.min(g.to, days.length)) })}`}
            </Text>
          </View>
          <View className="-m-1 flex-row flex-wrap">
            {days
              .filter((d) => d.dayNumber >= g.from && d.dayNumber <= g.to)
              .map((d) => {
                const n = d.dayNumber;
                const odd = d.isLastTen && d.isOdd;
                const kind = monthCell(n, today, fasts.get(n), excused.includes(n), discreet);
                // Its night came before the day, so it is shown on a day that became hers too, as it is counted above.
                const prayed = tarawih.has(n);
                const possible = d.date === possible30;
                return (
                  <View key={d.date} className="w-1/5 p-1">
                    <View
                      accessible
                      accessibilityLabel={[
                        t('ramadan.dayCellTitle', {
                          day: num(n),
                          date: civil(d.date, lang, {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                          }),
                          oddNightNote: odd ? t('ramadan.oddNightSuffix') : '',
                        }),
                        possible ? t('ramadan.sheetPossible30') : null,
                        n === today ? t('common.today') : null,
                        spoken[kind],
                        prayed ? t('ramadan.legendTarawih') : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      className={`min-h-[72px] items-center justify-center gap-0.5 rounded-control py-1.5 ${n === today ? 'border-2 border-gold' : `border ${CELL[kind].edge}`} ${CELL[kind].fill} ${possible ? 'border-dashed' : ''}`}
                    >
                      {odd ? (
                        <View className="absolute start-1 top-1">
                          <Star size={10} color="info" />
                        </View>
                      ) : null}
                      {prayed ? (
                        <View className="absolute end-1 top-1">
                          <Icon name="mosque" size={11} color="info" />
                        </View>
                      ) : null}
                      <View className="h-7 items-center justify-center">
                        {kind === 'completed' ? (
                          <Icon name="check" size={20} color="data-good" />
                        ) : kind === 'broken' ? (
                          <Icon name="close" size={20} color="danger" />
                        ) : kind === 'excused' ? (
                          <PrayerMark kind="excused" size={20} onHero={false} />
                        ) : (
                          <Text
                            weight="bold"
                            tone={kind === 'none' ? 'muted' : 'ink'}
                            tight
                            tabular
                            maxFontSizeMultiplier={1.3}
                          >
                            {num(n)}
                          </Text>
                        )}
                      </View>
                      <Text
                        variant="caption"
                        weight="semibold"
                        tight
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.1}
                      >
                        {civil(d.date, lang, { weekday: 'short' })}
                      </Text>
                      <Text
                        variant="caption"
                        tone="muted"
                        tight
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.1}
                      >
                        {civil(d.date, lang, { day: 'numeric', month: 'short' })}
                      </Text>
                    </View>
                  </View>
                );
              })}
          </View>
        </View>
      ))}

      {possible30 ? (
        <Text variant="caption" tone="muted" testID="ramadan-possible-30">
          {`${num(30)}: ${t('ramadan.sheetPossible30')}`}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
        <Legend mark={<Icon name="check" size={14} color="data-good" />} text="legendFasted" />
        <Legend mark={<Icon name="close" size={14} color="danger" />} text="legendBroken" />
        {!discreet && excused.length ? (
          <Legend
            mark={<PrayerMark kind="excused" size={14} onHero={false} />}
            label={t('home.excused')}
          />
        ) : null}
        <Legend mark={<Icon name="mosque" size={14} color="info" />} text="legendTarawih" />
        <Legend mark={<Star size={14} color="info" />} text="legendGlowing" />
      </View>
    </Card>
  );
}

function Legend({
  mark,
  text,
  label,
}: {
  mark: React.ReactNode;
  text?: 'legendFasted' | 'legendBroken' | 'legendTarawih' | 'legendGlowing';
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-1.5">
      {mark}
      <Text variant="caption" tone="muted">
        {text ? t(`ramadan.${text}`) : label}
      </Text>
    </View>
  );
}
