import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import {
  asksStillGoing,
  daysFrom,
  lastDayQuestion,
  pregnancyWeek,
  usualLength,
} from '../logic/record';
import { expectedPeriod } from '../logic/expected';
import type { CycleActive, CycleRecord } from '../types';
import { ExpectedNote } from './ExpectedCards';
import { DayFlowers, Flower } from './Flower';
import { LastDayForm } from './LastDayForm';

export interface ArchActions {
  onStart: () => void;
  onEnd: () => void;
  onStillGoing: () => void;
  onLastDay: (day: string, saved: () => void) => void;
  /** Correct the running period; null while it cannot be (offline, or not sent yet). */
  onEditActive: (() => void) | null;
}

const PINK_EDGE = 'border-pink/40';
const EMERALD_EDGE = 'border-emerald/40';

function Mark({ tone, children }: { tone: 'pink' | 'emerald'; children: ReactNode }) {
  return (
    <View
      className={`h-[68px] w-[68px] items-center justify-center self-center rounded-full border ${tone === 'pink' ? 'border-hero-pink/40 bg-hero-pink/10' : 'border-hero-good/50 bg-hero-good/10'}`}
    >
      {children}
    </View>
  );
}

const Line = ({ children, soft = true }: { children: string; soft?: boolean }) => (
  <Text
    variant="small"
    tone="hero"
    fullWidth
    className={`self-stretch text-center ${soft ? 'opacity-80' : ''}`}
  >
    {children}
  </Text>
);

/** Pink, for her days: the start. */
function PinkButton({
  label,
  flower,
  onPress,
  testID,
}: {
  label: string;
  flower?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      containerClassName="self-stretch"
      className="min-h-tap flex-row items-center justify-center gap-2 rounded-control border border-hero-pink bg-hero-pink/10 px-4 py-2"
    >
      {flower ? <Flower size={20} onHero /> : null}
      <Text tight weight="bold" tone="heroPink" className="shrink text-center">
        {label}
      </Text>
    </PressableScale>
  );
}

/** The page's one arch: days of purity, her days, a question about them, prayers open while the bleeding goes on, or
 *  expecting (web `RayhanahArch`, `RayhanahActiveArch`). */
export function RayhanahArch({
  record,
  today,
  name,
  busy,
  ...on
}: { record: CycleRecord; today: string; name: string | null; busy: boolean } & ArchActions) {
  const { t } = useTranslation();
  const lang = useLang();
  const { active, pregnancy } = record;
  if (active) return <Active record={record} active={active} today={today} busy={busy} {...on} />;

  if (pregnancy) {
    const week = pregnancyWeek(pregnancy.dueDate, today);
    return (
      <ArchHero edge={EMERALD_EDGE} testID="rayhanah-expecting">
        <View className="items-center gap-3">
          <Mark tone="emerald">
            <Icon name="heart" size={32} color="hero-good" />
          </Mark>
          <Text variant="small" weight="bold" tone="heroGood">
            {t('rayhanah.expecting')}
          </Text>
          {week === null ? null : (
            <Text variant="display" tone="hero" fullWidth className="self-stretch text-center">
              {t('rayhanah.week', { n: digits(week, lang) })}
            </Text>
          )}
          <Line>{t('rayhanah.pregnancyNote')}</Line>
          {pregnancy.dueDate ? (
            <Line>{t('rayhanah.dueDate', { date: dayText(pregnancy.dueDate, lang) })}</Line>
          ) : null}
        </View>
      </ArchHero>
    );
  }

  const expected = expectedPeriod(record, today);
  return (
    <ArchHero testID="rayhanah-purity">
      <View className="items-center gap-3">
        <Mark tone="emerald">
          <Icon name="leaf" size={34} color="hero-good" />
        </Mark>
        <Text variant="small" weight="bold" tone="heroGood">
          {t('rayhanah.purity')}
        </Text>
        <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
          {name ? t('rayhanah.greeting', { name }) : t('rayhanah.hello')}
        </Text>
        <PinkButton
          flower
          label={t('rayhanah.started')}
          onPress={on.onStart}
          testID="rayhanah-start"
        />
        {expected ? <ExpectedNote expected={expected} /> : null}
        {record.logs.length === 0 ? <Line>{t('rayhanah.expected.first')}</Line> : null}
      </View>
    </ArchHero>
  );
}

/** The website's phrases, one a day. Its hadith phrase is left out: it is shown there without its source. */
const PHRASES = 7;
const phraseOf = (today: string) => `p${daysFrom('2026-01-01', today) % PHRASES}` as 'p0';

function Active({
  record,
  active,
  today,
  busy,
  onEnd,
  onStillGoing,
  onLastDay,
  onEditActive,
}: { record: CycleRecord; active: CycleActive; today: string; busy: boolean } & Omit<
  ArchActions,
  'onStart'
>) {
  const { card } = useElevation();
  const { t } = useTranslation();
  const lang = useLang();
  const [changing, setChanging] = useState(false);
  const num = (n: number) => digits(n, lang);
  const day = (d: string) => dayText(d, lang);
  const question = lastDayQuestion(record, today);
  const chosen = active.lastExcusedDay;
  const asking = !!question && (chosen === null || changing);
  const stopped = (
    <Button
      label={t('rayhanah.lastDay.stopped')}
      variant={asking ? 'secondary' : 'primary'}
      fill
      onPress={onEnd}
      testID="rayhanah-stopped"
    />
  );
  const correct = (
    <PressableScale
      onPress={() => onEditActive?.()}
      disabled={!onEditActive}
      accessibilityRole="button"
      accessibilityLabel={t('rayhanah.edit.title')}
      testID="rayhanah-edit-active"
      className={`min-h-tap flex-row items-center justify-center gap-2 px-4 ${onEditActive ? '' : 'opacity-50'}`}
    >
      <Icon name="pencil" size={16} color="hero-ink" />
      <Text variant="small" weight="bold" tone="hero" tight>
        {t('rayhanah.edit.title')}
      </Text>
    </PressableScale>
  );
  const change = question ? (
    <Button
      label={t('rayhanah.lastDay.change')}
      variant="secondary"
      fill
      onPress={() => setChanging(true)}
      testID="last-day-change"
    />
  ) : null;

  // She chose her last excused day and it has passed: ordinary days, although the bleeding goes on.
  if (chosen !== null && chosen < today && !asking)
    return (
      <ArchHero edge={EMERALD_EDGE} testID="rayhanah-prayers-open">
        <View className="items-center gap-3">
          <Mark tone="emerald">
            <Flower size={38} onHero />
          </Mark>
          <Text variant="h1" tone="hero" fullWidth className="self-stretch text-center">
            {t('rayhanah.lastDay.open')}
          </Text>
          <Line>{t('rayhanah.since', { date: day(addDays(chosen, 1)) })}</Line>
          <Line>{t('rayhanah.lastDay.goOn', { n: num(active.dayCount), date: day(chosen) })}</Line>
          {stopped}
          {change}
          {correct}
        </View>
      </ArchHero>
    );

  const usual = usualLength(record);
  const still = asksStillGoing(record, today);
  return (
    <ArchHero edge={PINK_EDGE} testID="rayhanah-active">
      <View className="items-center gap-3">
        <Mark tone="pink">
          <Flower size={38} onHero />
        </Mark>
        <Text variant="small" weight="bold" tone="heroPink" className="text-center">
          {t(active.type === 'nifas' ? 'rayhanah.nifas' : 'rayhanah.hayd')}
        </Text>
        <View className="items-center">
          <Text variant="display" tone="hero" fullWidth className="self-stretch text-center">
            {t('rayhanah.dayN', { n: num(active.dayCount) })}
          </Text>
          <Line>{t('rayhanah.since', { date: day(active.startDate) })}</Line>
        </View>
        <DayFlowers days={active.dayCount} />
        {active.waiting ? (
          <View className="flex-row items-center gap-1.5 rounded-full border border-hero-gold/40 bg-hero-gold/10 px-3 py-1">
            <Icon name="clock" size={15} color="hero-gold" />
            <Text variant="small" weight="bold" tone="hero" tight>
              {t('salatTracker.willSync')}
            </Text>
          </View>
        ) : null}
        {asking && question ? (
          <>
            <LastDayForm
              question={question}
              school={record.school}
              today={today}
              busy={busy}
              onHero
              onSave={(d) => onLastDay(d, () => setChanging(false))}
              onCancel={() => setChanging(false)}
            />
            {changing ? null : stopped}
          </>
        ) : (
          <>
            {still ? null : (
              <Text tone="heroPink" fullWidth className="self-stretch text-center">
                {t(`rayhanah.phrases.${phraseOf(today)}`)}
              </Text>
            )}
            {chosen === null ? null : (
              <>
                <Line>{t('rayhanah.lastDay.yours', { date: day(chosen) })}</Line>
                {change}
              </>
            )}
            {still ? (
              <View
                className="gap-3 self-stretch rounded-card border border-border bg-deep p-4"
                style={card}
                testID="still-going"
              >
                <Text variant="lead" display weight="bold" fullWidth className="text-center">
                  {t('rayhanah.still.ask')}
                </Text>
                <Text variant="small" tone="muted" fullWidth className="text-center">
                  {[
                    usual === null
                      ? ''
                      : t('rayhanah.still.usual', { count: usual, n: num(usual) }),
                    t('rayhanah.still.today', { n: num(active.dayCount) }),
                  ]
                    .join(' ')
                    .trim()}
                </Text>
                <View className="flex-row gap-2">
                  <PressableScale
                    onPress={onStillGoing}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t('rayhanah.still.yes')}
                    accessibilityState={{ busy }}
                    testID="still-yes"
                    containerClassName="flex-1"
                    className="min-h-tap flex-1 items-center justify-center rounded-control border border-pink bg-pink/10 px-2 py-2"
                  >
                    <Text tight weight="bold" tone="pink" className="text-center">
                      {t('rayhanah.still.yes')}
                    </Text>
                  </PressableScale>
                  <View className="flex-1">
                    <Button label={t('rayhanah.still.no')} fill onPress={onEnd} testID="still-no" />
                  </View>
                </View>
                <Text variant="small" tone="muted" fullWidth className="text-center">
                  {t('rayhanah.still.again')}
                </Text>
              </View>
            ) : (
              <>
                <Button label={t('rayhanah.ended')} fill onPress={onEnd} testID="rayhanah-end" />
                <Line>{t('rayhanah.endedHelp')}</Line>
              </>
            )}
          </>
        )}
        {correct}
      </View>
    </ArchHero>
  );
}
