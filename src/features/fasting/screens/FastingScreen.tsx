import { fastingDay, type FastCautionId } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { civil } from '@/features/events/logic/text';
import { formatHijri } from '@/features/hijri/logic/format';
import { shiftMonth } from '@/features/salat/logic/calendar';
import { useLang } from '@/features/settings/langStore';
import { addDays, noonOf } from '@/lib/days';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { useEntering } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { FastingMonth, FastingWeekStrip } from '../components/FastingDays';
import { haramTitle } from '../components/FastingHomeCard';
import {
  CautionSheet,
  FastTypeSheet,
  sameType,
  type DebtOption,
  type FastType,
} from '../components/FastSheets';
import {
  ExcusedFast,
  GuestCard,
  HeroLink,
  Medallion,
  ProgressLine,
  sampleClock,
  SourceLine,
  SourcesNote,
  StatTile,
} from '../components/parts';
import { FastingSettingsSheet } from '../components/FastingSettingsSheet';
import { FastProtoSheet } from '../components/ProtoSheet';
import { QadaNotice } from '../components/QadaNotice';
import { HARAM_REFS, RAMADAN_REFS, VOLUNTARY_REFS } from '../content/refs';
import { cautionsToConfirm } from '../logic/dayRules';
import {
  FASTING_SAMPLES,
  FASTING_SCENES,
  fastingScene,
  ramadanSoon,
  SAMPLE_DEBTS,
  SAMPLE_TIMES,
  sampleHijri,
  setFastProto,
  useFastProto,
  type FastingScene as Scene,
} from '../proto';
import type { FastingStatus } from '../types';
import { useFastProtoLink } from './RamadanScreen';

function Block({ index, children }: { index: number; children: ReactNode }) {
  return <Animated.View entering={useEntering(index)}>{children}</Animated.View>;
}

/** The website's special-day page of a sunnah fast, where there is one. */
const SPECIAL_DAY = {
  mon_thu: 'fast_mon_thu',
  ayyam_bid: 'ayyam_al_bid',
  arafah: 'arafah',
  ashura: 'ashura',
  dhul_hijjah: 'dhul_hijjah_first10',
} as const;

const STATUS_MARK = {
  completed: { icon: 'check', tone: 'good' },
  intended: { icon: 'sun', tone: 'info' },
  broken: { icon: 'close', tone: 'danger' },
} as const;

/** The Fasting page (task P7-05): prototype on sample data. */
export function FastingScreen() {
  useFastProtoLink((s) => {
    if ((FASTING_SCENES as readonly string[]).includes(s)) setFastProto(fastingScene(s as Scene));
  });
  // One body per scene: an open sheet or a picked type never carries over to another scene.
  const scene = useFastProto().fasting;
  return <FastingPage key={scene} />;
}

function FastingPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const lang = useLang();
  const p = useFastProto();
  const [sheet, setSheet] = useState(false);
  const [settings, setSettings] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ day: string; type: FastType } | null>(null);
  const [ask, setAsk] = useState<{ cautions: FastCautionId[]; status: FastingStatus } | null>(null);

  const num = (n: number | string) => digits(n, lang);
  const sample = FASTING_SAMPLES[p.fasting];
  const { today } = sample;
  const shift = p.hijri ?? 0;
  const soon = ramadanSoon(today, shift);
  const qada = { done: SAMPLE_DEBTS.qada.done, target: p.qadaOwed };
  const qadaLeft = qada.target - qada.done;
  const tomorrow = addDays(today, 1);
  const { selected } = p;
  const signedIn = !p.guest;
  const logs = signedIn ? p.logs : {};
  const log = logs[selected];
  const hijri = sampleHijri(selected, shift);
  const rule = fastingDay(hijri, noonOf(selected).getDay());
  const excused =
    signedIn && !!sample.excusedFrom && selected >= sample.excusedFrom && selected <= today;
  const future = selected > today;

  const dayName = (d: string) =>
    d === today
      ? t('common.today')
      : d === addDays(today, -1)
        ? t('common.yesterday')
        : d === tomorrow
          ? t('common.tomorrow')
          : civil(d, lang, { weekday: 'short', day: 'numeric', month: 'short' });

  const debtsOn = signedIn && p.debts;
  const capsules = debtsOn
    ? ([
        { category: 'qada', label: t('fasting.qada'), ...qada, dot: 'bg-gold' },
        {
          category: 'kaffarah',
          label: t('fasting.kaffarah'),
          ...SAMPLE_DEBTS.kaffarah,
          dot: 'bg-warm',
        },
        {
          category: 'nadhr',
          label: SAMPLE_DEBTS.vow.title[lang],
          done: SAMPLE_DEBTS.vow.done,
          target: SAMPLE_DEBTS.vow.target,
          dot: 'bg-info',
        },
      ] as const)
    : [];
  const left = (c: { done: number; target: number }) =>
    t('fasting.nLeft', { count: num(c.target - c.done) as never });
  const debtOptions: DebtOption[] = [
    {
      category: 'qada',
      label: t('fasting.qadaMakeupDay'),
      detail: [t('fasting.qadaMakeupDesc'), ...(debtsOn ? [left(qada)] : [])].join(' · '),
    },
    ...(debtsOn
      ? ([
          {
            category: 'kaffarah',
            label: t('fasting.kaffarahExpiationDay'),
            detail: left(SAMPLE_DEBTS.kaffarah),
          },
          {
            category: 'nadhr',
            label: t('fasting.vowLabel', { title: SAMPLE_DEBTS.vow.title[lang] }),
            detail: left(SAMPLE_DEBTS.vow),
          },
        ] as const)
      : []),
  ];

  const suggested: FastType = { category: 'voluntary', kind: rule.recommended[0] ?? 'general' };
  const type = picked?.day === selected ? picked.type : suggested;
  const typeName = (x: FastType) =>
    x.category === 'voluntary'
      ? t(`fastingRules.voluntary.${x.kind}`)
      : x.category === 'nadhr'
        ? SAMPLE_DEBTS.vow.title[lang]
        : t(`fasting.${x.category}`);
  const logName = !log
    ? ''
    : log.category === 'voluntary'
      ? t(`fastingRules.voluntary.${log.kind ?? 'general'}`)
      : log.category === 'nadhr'
        ? SAMPLE_DEBTS.vow.title[lang]
        : t(`fasting.${log.category}`);

  const save = (status: FastingStatus) => {
    setAsk(null);
    if (status === 'completed') haptic('success');
    setFastProto({
      logs: {
        ...p.logs,
        [selected]: log
          ? { ...log, status }
          : {
              status,
              category: type.category,
              ...(type.category === 'voluntary' ? { kind: type.kind } : {}),
            },
      },
    });
  };
  const request = (status: FastingStatus) => {
    if (!signedIn) return toast.show(t('fasting.guestTap'));
    const cautions = cautionsToConfirm(
      rule,
      type.category,
      logs[addDays(selected, -1)]?.status,
      logs[tomorrowOf(selected)]?.status
    );
    if (cautions.length) return setAsk({ cautions, status });
    save(status);
  };
  const remove = () => {
    const rest = { ...p.logs };
    delete rest[selected];
    setFastProto({ logs: rest });
  };
  const pick = (day: string) => {
    setFastProto({ selected: day });
    setMonth(null);
  };
  const choose = (x: FastType) => {
    if (log) return toast.show(t('fasting.alreadyLogged'));
    setPicked({ day: selected, type: x });
    setTypeOpen(false);
  };

  const thisMonth = Object.entries(logs).filter(
    ([d, l]) => l.status === 'completed' && d.slice(0, 7) === today.slice(0, 7)
  ).length;
  const all = Object.values(logs).filter((l) => l.status === 'completed').length;
  const hijriLine = formatHijri(hijri, lang);

  return (
    <Screen scroll>
      <View className="flex-row items-center gap-2">
        <IconButton
          icon="chevron-start"
          label={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('home.quick.fasting')}
        </Text>
        <IconButton
          icon="calendar"
          label={t('fasting.openCalendarAriaLabel')}
          onPress={() => setMonth(month ? null : selected.slice(0, 7))}
          testID="fasting-calendar"
        />
        <IconButton
          icon="sliders"
          label={t('fasting.settingsTitle')}
          onPress={() => setSettings(true)}
          testID="fasting-settings-open"
        />
        {__DEV__ ? (
          <IconButton
            icon="dots"
            label={t('proto.fastOpen')}
            onPress={() => setSheet(true)}
            testID="fast-proto"
          />
        ) : null}
      </View>

      {soon && debtsOn && qadaLeft > 0 ? <QadaNotice days={soon} count={qadaLeft} /> : null}

      {month ? (
        <FastingMonth
          month={month}
          logs={logs}
          selected={selected}
          today={today}
          tomorrow={tomorrow}
          dayName={dayName}
          onMonth={(d) => setMonth(shiftMonth(month, d))}
          onPick={pick}
          lang={lang}
        />
      ) : null}

      <FastingWeekStrip
        days={[-6, -5, -4, -3, -2, -1, 0, 1].map((n) => addDays(today, n))}
        logs={logs}
        selected={selected}
        today={today}
        dayName={dayName}
        onPick={pick}
        lang={lang}
      />

      {signedIn ? null : <GuestCard onSignIn={() => router.push('/sign-in')} />}

      {excused && !p.discreet ? (
        <ExcusedFast />
      ) : (
        <Block index={0}>
          <ArchHero testID="fasting-arch">
            <View className="gap-4">
              <View accessible accessibilityRole="header">
                <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
                  {dayName(selected)}
                </Text>
                <Text
                  variant="small"
                  tone="hero"
                  fullWidth
                  className="self-stretch text-center opacity-90"
                >
                  {civil(selected, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                </Text>
                {hijriLine ? (
                  <Text
                    variant="small"
                    tone="heroGold"
                    fullWidth
                    className="self-stretch text-center"
                  >
                    {hijriLine}
                  </Text>
                ) : null}
              </View>

              {capsules.length && rule.level === 'normal' && !excused ? (
                <View className="flex-row flex-wrap justify-center gap-2">
                  {capsules.map((c) => {
                    const x: FastType = { category: c.category };
                    const on = !log && sameType(type, x);
                    const text = `${num(c.done)}/${num(c.target)} · ${left(c)}`;
                    return (
                      <PressableScale
                        key={c.category}
                        haptic="select"
                        onPress={() => {
                          choose(x);
                          if (!log) toast.show(t('fasting.typeSet', { label: c.label }));
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${c.label}, ${text}`}
                        className={`min-h-tap flex-row items-center gap-2 rounded-full border bg-deep px-3 py-1 ${on ? 'border-2 border-emerald' : 'border-border'}`}
                        testID={`fast-debt-${c.category}`}
                      >
                        <View className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                        <Text variant="caption" weight="bold" className="shrink">
                          {c.label}
                        </Text>
                        <Text variant="caption" tone="muted" tabular tight>
                          {text}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              ) : null}

              {excused ? null : rule.level === 'haram' && rule.haram ? (
                <View className="gap-2" testID="fast-haram">
                  <Medallion icon="ban" tone="danger" />
                  <Text
                    variant="lead"
                    weight="bold"
                    tone="hero"
                    fullWidth
                    className="self-stretch text-center"
                  >
                    {selected === today
                      ? haramTitle(t, rule.haram, hijri.day, lang)
                      : t(`fastingRules.prohibited.${rule.haram}`)}
                  </Text>
                  <Text tone="hero" fullWidth className="self-stretch text-center">
                    {t(`fastingRules.prohibitedDetail.${rule.haram}`)}
                  </Text>
                  <SourceLine r={HARAM_REFS[rule.haram]} onHero />
                  {selected === today ? (
                    <Text
                      variant="small"
                      tone="hero"
                      fullWidth
                      className="self-stretch text-center opacity-90"
                    >
                      {t('fasting.enjoyBlessing')}
                    </Text>
                  ) : null}
                </View>
              ) : rule.level === 'ramadan' ? (
                <View className="gap-2" testID="fast-ramadan">
                  <Medallion icon="moon" tone="gold" />
                  <Text
                    variant="title"
                    weight="bold"
                    tone="heroGold"
                    fullWidth
                    className="self-stretch text-center"
                  >
                    {t('fasting.ramadanMubarak')}
                  </Text>
                  <Text tone="hero" fullWidth className="self-stretch text-center">
                    {t('fasting.ramadanHomeDesc')}
                  </Text>
                  <Button
                    label={t('fasting.openRamadanTracker')}
                    icon="moon"
                    onPress={() => router.push('/ramadan')}
                    fill
                    testID="open-ramadan"
                  />
                </View>
              ) : log ? (
                <View className="gap-1" testID="fast-logged">
                  <Medallion {...STATUS_MARK[log.status]} />
                  <Text
                    variant="title"
                    weight="bold"
                    tone="hero"
                    fullWidth
                    className="mt-1 self-stretch text-center"
                  >
                    {t(`fasting.${log.status}`)}
                  </Text>
                  <Text
                    variant="small"
                    tone="heroGold"
                    weight="semibold"
                    fullWidth
                    className="self-stretch text-center"
                  >
                    {logName}
                  </Text>
                  {log.status === 'completed' ? (
                    <Text tone="hero" fullWidth className="self-stretch text-center">
                      {t('fasting.mayAllahAccept')}
                    </Text>
                  ) : null}
                  {log.status === 'intended' && selected < today ? (
                    <Button
                      label={t('fasting.completedIt')}
                      icon="check"
                      onPress={() => save('completed')}
                      fill
                    />
                  ) : null}
                  <View className="mt-2 flex-row flex-wrap items-center justify-center gap-2">
                    {!future && log.status !== 'broken' ? (
                      <HeroLink label={t('fasting.brokeFast')} onPress={() => save('broken')} />
                    ) : null}
                    <PressableScale
                      onPress={remove}
                      accessibilityRole="button"
                      accessibilityLabel={t('fasting.removeLogAriaLabel')}
                      className="h-tap w-tap items-center justify-center"
                      testID="fast-remove"
                    >
                      <Icon name="trash" size={20} color="hero-ink" />
                    </PressableScale>
                  </View>
                </View>
              ) : (
                <View className="gap-3" testID="fast-open">
                  <PressableScale
                    onPress={() => setTypeOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('fasting.whatKindOfFast')} ${typeName(type)}`}
                    className="min-h-tap flex-row items-center gap-2 self-center rounded-full border border-border bg-deep px-4"
                    testID="fast-type"
                  >
                    <Icon name="moon" size={16} color="emerald" />
                    <Text variant="small" weight="semibold" className="shrink" tight>
                      {typeName(type)}
                    </Text>
                    <Icon name="chevron-down" size={14} />
                  </PressableScale>
                  {future ? (
                    <Button
                      label={t('fasting.intendTomorrow')}
                      icon="sun"
                      onPress={() => request('intended')}
                      fill
                      testID="fast-intend"
                    />
                  ) : (
                    <Button
                      label={t('fasting.iFasted', {
                        day: lang === 'en' ? lower(dayName(selected)) : dayName(selected),
                      })}
                      icon="check"
                      onPress={() => request('completed')}
                      fill
                      testID="fast-log"
                    />
                  )}
                  {selected === today ? (
                    <HeroLink
                      label={t('fasting.fastingToday')}
                      icon="sun"
                      onPress={() => request('intended')}
                      testID="fast-intend"
                    />
                  ) : null}
                </View>
              )}

              {!p.noPlace && rule.level !== 'haram' ? (
                <View className="flex-row flex-wrap justify-center gap-x-6 gap-y-1 border-t border-hero-ink/15 pt-3">
                  <TimeText
                    label={t('fasting.suhoorEnds')}
                    time={sampleClock(SAMPLE_TIMES.suhoor, lang)}
                  />
                  <TimeText
                    label={t('fasting.iftar')}
                    time={sampleClock(SAMPLE_TIMES.iftar, lang)}
                  />
                </View>
              ) : null}
            </View>
          </ArchHero>
        </Block>
      )}

      {rule.level === 'normal' && !excused
        ? rule.recommended.map((r, i) => {
            const special = r in SPECIAL_DAY ? SPECIAL_DAY[r as keyof typeof SPECIAL_DAY] : null;
            return (
              <Block key={r} index={i + 1}>
                <Card className="gap-1.5 p-4" testID={`recommended-${r}`}>
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text weight="bold">{t(`fastingRules.voluntary.${r}`)}</Text>
                    <View className="rounded-full bg-emerald/10 px-2 py-0.5">
                      <Text variant="caption" tone="emerald" weight="bold" tight>
                        {t('fasting.sunnahFast')}
                      </Text>
                    </View>
                  </View>
                  <Text variant="small">{t(`fastingRules.voluntaryVirtue.${r}`)}</Text>
                  <View className="flex-row flex-wrap items-center gap-x-5">
                    {special ? (
                      <PressableScale
                        onPress={() =>
                          router.push({ pathname: '/special-day/[id]', params: { id: special } })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${t('fasting.learnMore')}, ${t(`fastingRules.voluntary.${r}`)}`}
                        className="min-h-tap flex-row items-center gap-1"
                      >
                        <Text variant="caption" tone="emerald" weight="bold" tight>
                          {t('fasting.learnMore')}
                        </Text>
                        <Icon name="chevron-end" size={12} color="emerald" mirrorInRtl />
                      </PressableScale>
                    ) : null}
                  </View>
                </Card>
              </Block>
            );
          })
        : null}

      {rule.level === 'normal' && rule.cautions.length && !log && !excused ? (
        <View className="flex-row items-start gap-2 px-1" accessible testID="fast-caution-line">
          <Icon name="warning" size={18} color="gold" />
          <Text variant="small" tone="gold" className="flex-1">
            {`${rule.cautions.map((c) => t(`fastingRules.disliked.${c}`)).join(' · ')}. ${t('fasting.remindBeforeLogging')}`}
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-2">
        <StatTile value={num(thisMonth)} label={t('fasting.thisMonth')} tone="emerald" />
        {debtsOn ? (
          <StatTile value={num(qadaLeft)} label={t('fasting.qadaLeft')} tone="gold" />
        ) : (
          <StatTile
            value={num(
              Object.entries(logs).filter(
                ([d, l]) => l.status === 'completed' && d > addDays(today, -30)
              ).length
            )}
            label={t('fasting.last30d')}
            tone="info"
          />
        )}
        {debtsOn ? (
          <StatTile
            value={num(SAMPLE_DEBTS.kaffarah.done)}
            label={t('fasting.kaffarahRun')}
            tone="warm"
          />
        ) : (
          <StatTile value={num(all)} label={t('fasting.allTime')} tone="info" />
        )}
      </View>

      {debtsOn ? (
        <Card className="gap-2 p-4">
          <View
            className="flex-row justify-between gap-3"
            accessible
            accessibilityLabel={`${t('fasting.vowLabel', { title: SAMPLE_DEBTS.vow.title[lang] })}, ${num(SAMPLE_DEBTS.vow.done)}/${num(SAMPLE_DEBTS.vow.target)}`}
          >
            <Text variant="small" weight="semibold" className="flex-1">
              {SAMPLE_DEBTS.vow.title[lang]}
            </Text>
            <Text variant="small" tone="muted" tabular>
              {`${num(SAMPLE_DEBTS.vow.done)}/${num(SAMPLE_DEBTS.vow.target)}`}
            </Text>
          </View>
          <ProgressLine value={SAMPLE_DEBTS.vow.done} max={SAMPLE_DEBTS.vow.target} />
        </Card>
      ) : null}

      <SourcesNote
        refs={
          rule.level === 'ramadan'
            ? [RAMADAN_REFS.prescribed]
            : rule.level === 'normal'
              ? rule.recommended.map((r) => VOLUNTARY_REFS[r])
              : rule.haram
                ? [HARAM_REFS[rule.haram]]
                : []
        }
      />

      <FastingSettingsSheet visible={settings} onClose={() => setSettings(false)} today={today} />
      <FastTypeSheet
        visible={typeOpen}
        onClose={() => setTypeOpen(false)}
        recommended={rule.recommended}
        type={type}
        debts={debtOptions}
        onPick={choose}
      />
      <CautionSheet
        cautions={ask?.cautions ?? []}
        onClose={() => setAsk(null)}
        onLog={() => ask && save(ask.status)}
      />
      <FastProtoSheet page="fasting" visible={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
}

const tomorrowOf = (d: string) => addDays(d, 1);
/** "I fasted today", but "I fasted Mon, 14 Dec" keeps its capitals. */
const lower = (s: string) => (/\d/.test(s) ? s : s.toLowerCase());

function TimeText({ label, time }: { label: string; time: string }) {
  return (
    <View className="flex-row items-center gap-1.5" accessible>
      <Text variant="small" tone="hero" className="opacity-90">
        {label}
      </Text>
      <Text variant="small" tone="heroGold" weight="bold" tabular>
        {time}
      </Text>
    </View>
  );
}
