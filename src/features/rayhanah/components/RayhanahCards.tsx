import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import type { Lang } from '@/lib/i18n';
import { digits } from '@/lib/format';
import { translateReference } from '@/lib/reference';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import { daysFrom, lastDayQuestion } from '../logic/record';
import type { CycleLog, CycleRecord } from '../types';
import { Flower } from './Flower';
import { LastDayForm } from './LastDayForm';

/** "15 – 21 Feb", "28 Jan – 3 Feb", and the years when they are not this one. */
export function spanText(start: string, end: string, today: string, lang: Lang): string {
  const year = today.slice(0, 4);
  if (start === end) return dayText(end, lang, !end.startsWith(year));
  if (start.slice(0, 7) === end.slice(0, 7) && start.startsWith(year))
    return `${digits(Number(start.slice(8)), lang)} – ${dayText(end, lang)}`;
  const one = (d: string) => (d.startsWith(year) ? dayText(d, lang) : dayText(d, lang, true));
  // The same past year is written once, at the end.
  if (start.slice(0, 4) === end.slice(0, 4)) {
    return start.slice(0, 7) === end.slice(0, 7)
      ? `${digits(Number(start.slice(8)), lang)} – ${one(end)}`
      : `${dayText(start, lang)} – ${one(end)}`;
  }
  return `${one(start)} – ${one(end)}`;
}

/** "Ended too early?": for three days after the end the period can be opened again. */
export function EndedLately({
  log,
  busy,
  onReopen,
}: {
  log: CycleLog;
  busy: boolean;
  onReopen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <Card className="gap-2.5 border-pink/40 p-4" testID="rayhanah-ended-lately">
      <Text weight="bold" tone="pink">
        {t('rayhanah.early.title')}
      </Text>
      <Text variant="small" tone="muted" fullWidth>
        {t('rayhanah.early.note', { date: dayText(log.endDate ?? '', lang) })}
      </Text>
      <Button
        label={t('rayhanah.early.reopen')}
        variant="secondary"
        fill
        loading={busy}
        onPress={onReopen}
        testID="rayhanah-reopen"
      />
    </Card>
  );
}

/** The last excused day of a period that has already ended past the longest days. */
export function LastDayCard({
  record,
  today,
  busy,
  onSave,
}: {
  record: CycleRecord;
  today: string;
  busy: boolean;
  onSave: (day: string, saved: () => void) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const [changing, setChanging] = useState(false);
  const question = lastDayQuestion(record, today);
  if (!question || question.log.endDate === null) return null;
  const saved = question.log.lastExcusedDay;
  return (
    <Card className="gap-3 border-pink/40 p-4" testID="last-day-card">
      {saved && !changing ? (
        <>
          <Text>{t('rayhanah.lastDay.yours', { date: dayText(saved, lang) })}</Text>
          <Button
            label={t('rayhanah.lastDay.change')}
            variant="secondary"
            fill
            onPress={() => setChanging(true)}
          />
        </>
      ) : (
        <LastDayForm
          question={question}
          school={record.school}
          today={today}
          busy={busy}
          onSave={(d) => onSave(d, () => setChanging(false))}
          onCancel={() => setChanging(false)}
        />
      )}
    </Card>
  );
}

/** The fasts still to be made up, as the page draws them. */
export interface FastsShown {
  left: number;
  entered: number;
  enteredLeft: number;
  years: readonly { year: number; dates: readonly { date: string; done: boolean }[] }[];
}

/** "Fasts to make up": the dates her periods took in Ramadan and the number she entered. Worked out from her periods, so
 *  nothing is asked (web `RayhanahFastingMakeup`). */
export function FastsCard({
  fasts,
  ramadanIn,
  onOpen,
}: {
  fasts: FastsShown;
  ramadanIn: number | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const num = (n: number) => digits(n, lang);
  const madeUp = fasts.entered - fasts.enteredLeft;
  return (
    <Card className="gap-2.5 p-4" testID="rayhanah-fasts">
      <View className="flex-row items-center gap-2">
        <Icon name="moon" size={20} color="gold" />
        <Text variant="lead" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('rayhanah.fasts.title')}
        </Text>
        <Text variant="small" weight="bold" tone="gold">
          {t('rayhanah.fasts.left', { n: num(fasts.left) })}
        </Text>
      </View>
      <Text variant="small" tone="muted" fullWidth>
        {t('rayhanah.fasts.after', { source: translateReference('Muslim 335', lang) })}
      </Text>
      {ramadanIn !== null && ramadanIn <= 30 ? (
        <Text variant="small" tone="gold" fullWidth testID="fasts-before-ramadan">
          {t('rayhanah.fasts.beforeRamadan', {
            count: ramadanIn,
            days: num(ramadanIn),
            n: num(fasts.left),
          })}
        </Text>
      ) : null}
      {fasts.years.map(({ year, dates }) => (
        <View key={year} className="gap-2.5">
          <Text variant="small" tone="muted" fullWidth>
            {t('rayhanah.fasts.year', { year: num(year) })}
          </Text>
          <View className="-m-1 flex-row flex-wrap">
            {dates.map((d) => (
              <View key={d.date} className="w-1/3 p-1">
                <View
                  accessible
                  accessibilityLabel={[dayText(d.date, lang), d.done ? t('rayhanah.madeUp') : '']
                    .filter(Boolean)
                    .join(', ')}
                  className={`min-h-10 items-center justify-center rounded-control border px-1 py-1.5 ${d.done ? 'border-emerald/60 bg-emerald/10' : 'border-border bg-surface/50'}`}
                >
                  <Text
                    variant="small"
                    weight="bold"
                    tight
                    fullWidth
                    className="self-stretch text-center"
                  >
                    {dayText(d.date, lang)}
                  </Text>
                  {d.done ? (
                    <Text variant="caption" tone="muted" className="text-center">
                      {t('rayhanah.madeUp')}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
      {fasts.enteredLeft > 0 ? (
        <View className="rounded-control border border-border bg-surface/50 p-3">
          <Text variant="small" weight="bold">
            {t('rayhanah.fasts.other')}
          </Text>
          <Text variant="small" tone="muted" fullWidth>
            {[
              t('rayhanah.fasts.entered', { n: num(fasts.entered) }),
              madeUp > 0 ? t('rayhanah.fasts.enteredMadeUp', { n: num(madeUp) }) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ) : null}
      {fasts.years.length ? (
        <Text variant="small" tone="muted" fullWidth>
          {t('rayhanah.fasts.follows')}
        </Text>
      ) : null}
      <PressableScale
        haptic={false}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t('rayhanah.openTracker')}
        testID="rayhanah-open-fasting"
        containerClassName="-mb-3 -mt-2 self-end"
        className="min-h-tap flex-row items-center justify-end gap-1"
      >
        <Text variant="small" weight="bold" tight>
          {t('rayhanah.openTracker')}
        </Text>
        <Icon name="chevron-end" size={16} mirrorInRtl />
      </PressableScale>
    </Card>
  );
}

/** Her periods, newest first. The running one is the arch, so it is not repeated here. */
export function HistoryCard({
  record,
  today,
  canEdit,
  onEdit,
  onPast,
}: {
  record: CycleRecord;
  today: string;
  /** Corrections need a connection. */
  canEdit: boolean;
  onEdit: (log: CycleLog) => void;
  onPast: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const ended = record.logs.filter((l) => l.endDate !== null);
  return (
    <Card className="gap-2.5 p-4" testID="rayhanah-history">
      <View className="flex-row items-center gap-2" accessibilityRole="header">
        <Flower size={22} />
        <Text variant="lead" display weight="bold" className="flex-1">
          {t('rayhanah.history.title')}
        </Text>
      </View>
      {ended.length === 0 ? (
        <Text variant="small" tone="muted" fullWidth>
          {t('rayhanah.history.empty')}
        </Text>
      ) : null}
      {ended.map((l) => {
        const end = l.endDate ?? l.startDate;
        const span = spanText(l.startDate, end, today, lang);
        const count = daysFrom(l.startDate, end) + 1;
        const days = t('rayhanah.history.days', { count, n: digits(count, lang) });
        return (
          <View
            key={l.startDate}
            className="flex-row items-center rounded-control border border-border bg-surface/50 ps-3"
          >
            <View
              className="flex-1 py-2"
              accessible
              accessibilityLabel={[
                span,
                days,
                l.type === 'nifas' ? t('rayhanah.nifas') : '',
                l.waiting ? t('salatTracker.willSync') : '',
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <Text weight="bold">{span}</Text>
              <Text variant="small" tone="muted" fullWidth>
                {l.type === 'nifas' ? `${days} · ${t('rayhanah.nifas')}` : days}
              </Text>
              {l.waiting ? (
                <Text variant="caption" tone="muted">
                  {t('salatTracker.willSync')}
                </Text>
              ) : null}
            </View>
            <IconButton
              icon="pencil"
              plain
              label={`${t('rayhanah.editEntry')}, ${span}`}
              disabled={!canEdit || l.id === null}
              onPress={() => onEdit(l)}
              testID={`rayhanah-edit-${l.startDate}`}
            />
          </View>
        );
      })}
      <Button
        label={t('rayhanah.history.past')}
        icon="plus"
        variant="secondary"
        fill
        onPress={onPast}
        testID="rayhanah-past"
      />
    </Card>
  );
}
