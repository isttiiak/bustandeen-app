import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import { DAY_STEPS, type DayStep, type KhatamPace } from '../logic/ramadanDay';
import { CardTitle, ProgressLine } from './parts';

const STEP_NAME = {
  tarawih: 'ramadanSalat.tarawih',
  tahajjud: 'salatNames.tahajjud',
  suhoor: 'app.ramadanDay.suhoor',
  quran: 'app.ramadanDay.quran',
  iftar: 'app.ramadanDay.iftar',
} as const satisfies Record<DayStep, string>;

/** The day's five steps. Only what the person logged has a tick; a step that passed without one is not called missed. */
export function DaySteps({ now, done }: { now: DayStep; done: ReadonlySet<DayStep> }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row" testID="ramadan-steps">
      {DAY_STEPS.map((s, i) => {
        const is = s === now;
        const ticked = done.has(s);
        const state = ticked ? t('salatTracker.done') : is ? t('app.ramadanDay.now') : null;
        return (
          <View
            key={s}
            className="min-w-0 flex-1 items-center gap-1"
            accessible
            accessibilityLabel={[t(STEP_NAME[s]), state].filter(Boolean).join(', ')}
            testID={`ramadan-step-${s}`}
          >
            {i > 0 ? (
              <View
                className="absolute top-3 h-0.5 bg-border"
                // From the last circle's edge to this one's.
                style={{ start: '-50%', end: '50%', marginHorizontal: 13 }}
                pointerEvents="none"
              />
            ) : null}
            <View
              className={`h-[26px] w-[26px] items-center justify-center rounded-full border-2 ${ticked ? 'border-emerald bg-emerald' : is ? 'border-gold bg-deep' : 'border-border bg-void'}`}
            >
              {ticked ? (
                <Icon name="check" size={15} color="void" />
              ) : is ? (
                <View className="h-2.5 w-2.5 rounded-full bg-gold" />
              ) : null}
            </View>
            <Text
              variant="caption"
              tone={is ? 'ink' : 'muted'}
              weight={is ? 'bold' : 'regular'}
              numberOfLines={1}
              adjustsFontSizeToFit
              tight
              maxFontSizeMultiplier={LABEL_MAX_SCALE}
            >
              {t(STEP_NAME[s])}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function NowCard({
  icon,
  title,
  testID,
  children,
}: {
  icon: IconName;
  title: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3 border-2 border-gold p-4" testID={testID}>
      <CardTitle mark={<Icon name={icon} size={20} color="gold" />}>{title}</CardTitle>
      {children}
    </Card>
  );
}

function Row({
  icon,
  title,
  detail,
  on,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  detail: string;
  /** A tick to give, or null for a row that opens something. */
  on: boolean | null;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole={on === null ? 'button' : 'checkbox'}
      accessibilityState={on === null ? undefined : { checked: on }}
      accessibilityLabel={`${title}, ${detail}`}
      testID={testID}
    >
      <View className="min-h-tap flex-row items-center gap-3">
        <Icon name={icon} size={20} color="emerald" />
        <View className="min-w-0 flex-1">
          <Text weight="semibold">{title}</Text>
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        </View>
        {on === null ? (
          <Icon name="chevron-end" size={18} color="gold" mirrorInRtl />
        ) : (
          <View
            className={`h-7 w-7 items-center justify-center rounded-full border-2 ${on ? 'border-emerald bg-emerald' : 'border-border'}`}
          >
            {on ? <Icon name="check" size={16} color="void" /> : null}
          </View>
        )}
      </View>
    </PressableScale>
  );
}

/** Before Fajr: suhoor's virtue, tahajjud while there is time, and the reminder. */
export function SuhoorCard({
  tahajjud,
  onTahajjud,
  leads,
  onReminder,
  lang,
}: {
  /** Null when there is no salat to log. */
  tahajjud: boolean | null;
  onTahajjud: () => void;
  /** Minutes before suhoor ends; 0 is off. */
  /** Minutes before the end of suhoor; none: off. */
  leads: readonly number[];
  onReminder: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  return (
    <NowCard icon="moon" title={t('app.ramadanDay.suhoorTitle')} testID="ramadan-now-suhoor">
      <Text variant="small">{t('fastingRules.suhoorHadith')}</Text>
      {tahajjud === null ? null : (
        <Row
          icon="mosque"
          title={t('salatNames.tahajjud')}
          detail={t('app.ramadanDay.tahajjudTime')}
          on={tahajjud}
          onPress={onTahajjud}
          testID="ramadan-now-tahajjud"
        />
      )}
      <Row
        icon="bell"
        title={t('fasting.suhoorReminder')}
        detail={
          leads.length
            ? t('app.ramadanDay.reminderOn', { n: digits(leads.join(', '), lang) })
            : t('app.ramadanDay.off')
        }
        on={null}
        onPress={onReminder}
        testID="ramadan-now-reminder"
      />
    </NowCard>
  );
}

/** While fasting: the pages that finish the khatam by Eid, a few after each prayer. */
export function KhatamCard({
  pace,
  prayersLeft,
  onRead,
  onBegin,
  lang,
}: {
  /** Null when no khatam has begun: it stays the person's choice. */
  pace: KhatamPace | null;
  /** Today's prayers still to come or going on. */
  prayersLeft: number;
  onRead: () => void;
  onBegin: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const left = pace ? pace.target - pace.done : 0;
  const num = (n: number) => digits(n, lang);
  return (
    <NowCard icon="book" title={t('app.ramadanDay.khatamTitle')} testID="ramadan-now-khatam">
      {pace ? (
        <>
          <ProgressLine value={pace.done} max={pace.target} />
          <View>
            <Text weight="bold">
              {t('app.ramadanDay.pages', { done: num(pace.done), target: num(pace.target) })}
            </Text>
            <Text variant="small" tone="muted">
              {left <= 0
                ? t('app.ramadanDay.pagesDone')
                : prayersLeft > 1
                  ? t('app.ramadanDay.perPrayer', { n: num(Math.ceil(left / prayersLeft)) })
                  : t('app.ramadanDay.pagesLeft', { n: num(left) })}
            </Text>
          </View>
          <Button
            label={t('app.ramadanDay.read')}
            icon="book"
            onPress={onRead}
            fill
            testID="ramadan-now-read"
          />
        </>
      ) : (
        <>
          <Text variant="small">{t('app.ramadanDay.khatamInvite')}</Text>
          <Button
            label={t('app.ramadanDay.begin')}
            icon="book"
            onPress={onBegin}
            fill
            testID="ramadan-now-begin"
          />
        </>
      )}
    </NowCard>
  );
}

/** The last minutes before iftar: quiet. No duʿā text here, only a plain reminder to ask (rule 3). */
export function IftarCard() {
  const { t } = useTranslation();
  return (
    <NowCard icon="sun" title={t('app.ramadanDay.iftarTitle')} testID="ramadan-now-iftar">
      <Text>{t('app.ramadanDay.iftarQuiet')}</Text>
      <Text variant="small" tone="muted">
        {t('fastingRules.iftarHadith')}
      </Text>
    </NowCard>
  );
}

/** After iftar: tarawih and tahajjud of the night that has begun. */
export function NightCard({
  title,
  tarawih,
  onTarawih,
  tahajjud,
  onTahajjud,
}: {
  title: string;
  tarawih: boolean;
  onTarawih: () => void;
  /** Null until Isha: before it the tick would be last night's. */
  tahajjud: boolean | null;
  onTahajjud: () => void;
}) {
  const { t } = useTranslation();
  return (
    <NowCard icon="moon" title={title} testID="ramadan-now-night">
      <Row
        icon="mosque"
        title={t('ramadanSalat.tarawih')}
        detail={t(tarawih ? 'salatTracker.done' : 'app.ramadanDay.afterIsha')}
        on={tarawih}
        onPress={onTarawih}
        testID="ramadan-now-tarawih"
      />
      {tahajjud === null ? null : (
        <Row
          icon="moon"
          title={t('salatNames.tahajjud')}
          detail={t('app.ramadanDay.tahajjudTime')}
          on={tahajjud}
          onPress={onTahajjud}
          testID="ramadan-now-tahajjud"
        />
      )}
    </NowCard>
  );
}
