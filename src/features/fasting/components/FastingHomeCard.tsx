import { fastingDay } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { useLang } from '@/features/settings/langStore';
import { addDays, noonOf } from '@/lib/days';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import {
  FASTING_SAMPLES,
  ramadanSoon,
  SAMPLE_DEBTS,
  SAMPLE_TIMES,
  sampleHijri,
  setFastProto,
  useFastProto,
} from '../proto';
import { sampleClock } from './parts';
import { QadaNotice } from './QadaNotice';

const ruleOf = (d: string, shift: number) => fastingDay(sampleHijri(d, shift), noonOf(d).getDay());

/** The next day with a sunnah fast of its own. */
function nextSunnah(today: string, shift: number) {
  for (let i = 1; i <= 40; i += 1) {
    const d = addDays(today, i);
    const r = ruleOf(d, shift).recommended[0];
    if (r) return { d, r };
  }
  return null;
}

/** Home's fasting card (web `FastingQuickCard`), on the prototype's Fasting state. */
export function FastingHomeCard() {
  return useFastProto().homeCard ? <HomeCard /> : null;
}

function HomeCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const lang = useLang();
  const p = useFastProto();
  const sample = FASTING_SAMPLES[p.fasting];
  const { today } = sample;
  const shift = p.hijri ?? 0;
  const soon = ramadanSoon(today, shift);
  const qadaLeft = p.qadaOwed - SAMPLE_DEBTS.qada.done;
  const rule = ruleOf(today, shift);
  const log = p.logs[today];
  const excused = !!sample.excusedFrom;
  const fasting = log?.status === 'intended' || log?.status === 'completed';
  const kind = log?.kind ?? rule.recommended[0] ?? 'general';
  const month = Object.entries(p.logs).filter(
    ([d, l]) => d.slice(0, 7) === today.slice(0, 7) && l.status === 'completed'
  ).length;

  const next = nextSunnah(today, shift);

  const yes = () => {
    const logs = { ...p.logs };
    if (log) delete logs[today];
    else logs[today] = { status: 'intended', category: 'voluntary', kind };
    setFastProto({ logs });
  };

  return (
    <View className="gap-4">
      {soon && p.debts && qadaLeft > 0 ? (
        <QadaNotice days={soon} count={qadaLeft} onPress={() => router.push('/fasting')} />
      ) : null}
      <Card className="gap-3 p-4" testID="home-fasting">
        <PressableScale
          onPress={() => router.push('/fasting')}
          accessibilityRole="button"
          accessibilityLabel={t('app.openCard', { name: t('home.quick.fasting') })}
          className="min-h-tap flex-row items-center gap-2"
        >
          <Icon name="moon" size={18} color="gold" />
          <View className="flex-1">
            <Text variant="small" tone="muted" weight="semibold">
              {t('home.quick.fasting')}
            </Text>
            <Text variant="caption" tone="muted">
              {excused && !p.discreet
                ? t('home.excused')
                : t('home.quick.fastsThisMonth', { n: digits(month, lang) })}
            </Text>
          </View>
          <Icon name="chevron-end" size={14} color="gold-dim" mirrorInRtl />
        </PressableScale>
        {excused ? null : rule.level === 'haram' && rule.haram ? (
          <Text variant="small" tone="danger" weight="semibold">
            {haramTitle(t, rule.haram, sampleHijri(today, shift).day, lang)}
          </Text>
        ) : rule.level === 'ramadan' ? (
          <Button
            label={t('home.quick.openRamadan')}
            variant="secondary"
            onPress={() => router.push('/ramadan')}
            fill
          />
        ) : (
          <View className="flex-row flex-wrap items-center gap-2">
            <PressableScale
              onPress={() => router.push('/fasting')}
              accessibilityRole="button"
              accessibilityLabel={`${t('home.quick.fastingToday')} ${t(`fastingRules.voluntary.${kind}`)}, ${t('home.quick.change')}`}
              containerClassName="min-w-[140px] flex-1"
              className="min-h-tap justify-center"
            >
              <Text weight="semibold">{t('home.quick.fastingToday')}</Text>
              <Text variant="caption" tone="muted">
                {`${t(`fastingRules.voluntary.${kind}`)} · `}
                <Text variant="caption" tone="gold" className="underline">
                  {t('home.quick.change')}
                </Text>
              </Text>
            </PressableScale>
            <PressableScale
              haptic="select"
              onPress={yes}
              accessibilityRole="button"
              accessibilityState={{ selected: fasting }}
              accessibilityLabel={`${t('home.quick.fastingToday')} ${t(log?.status === 'broken' ? 'home.quick.broken' : 'home.quick.yes')}`}
              className={`min-h-tap min-w-tap items-center justify-center rounded-control border px-4 ${fasting ? 'border-emerald-dim bg-emerald-dim' : 'border-border bg-surface/50'}`}
              testID="home-fasting-yes"
            >
              <Text variant="small" weight="bold" tone={fasting ? 'onColor' : 'ink'} tight>
                {t(log?.status === 'broken' ? 'home.quick.broken' : 'home.quick.yes')}
              </Text>
            </PressableScale>
            {log?.status === 'intended' ? (
              <PressableScale
                haptic="select"
                onPress={() =>
                  setFastProto({ logs: { ...p.logs, [today]: { ...log, status: 'broken' } } })
                }
                accessibilityRole="button"
                accessibilityLabel={t('home.quick.broke')}
                className="min-h-tap min-w-tap items-center justify-center rounded-control border border-warm/50 px-4"
              >
                <Text variant="small" weight="bold" tone="warm" tight>
                  {t('home.quick.broke')}
                </Text>
              </PressableScale>
            ) : null}
          </View>
        )}
        {next && (!excused || p.discreet) ? (
          <Text variant="caption" tone="muted">
            {[
              next.r === 'mon_thu'
                ? t('home.quick.nextSunnahDay', { day: civil(next.d, lang, { weekday: 'long' }) })
                : t('home.quick.nextSunnah', {
                    day: civil(next.d, lang, { weekday: 'long' }),
                    kind: t(`fastingRules.voluntary.${next.r}`),
                  }),
              ...(p.noPlace
                ? []
                : [
                    t('home.quick.suhoorIftar', {
                      fajr: sampleClock(SAMPLE_TIMES.suhoor, lang),
                      maghrib: sampleClock(SAMPLE_TIMES.iftar, lang),
                    }),
                  ]),
            ].join(' · ')}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}

const HARAM_TITLE = {
  eid_fitr: 'fastingRules.haram.eidFitrTitle',
  eid_adha: 'fastingRules.haram.eidAdhaTitle',
  tashriq: 'fastingRules.haram.tashriqTitle',
} as const;

export const haramTitle = (
  t: ReturnType<typeof useTranslation>['t'],
  id: keyof typeof HARAM_TITLE,
  day: number,
  lang: 'en' | 'bn'
): string => t(HARAM_TITLE[id], { day: digits(day, lang) });
