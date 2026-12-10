import { formatTime, ummAlQura } from '@bustandeen/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { civil } from '@/features/events/logic/text';
import { formatHijri } from '@/features/hijri/logic/format';
import { setLang, useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { OfflineNote } from '@/ui/Layout';
import { useEntering, useReduceMotion } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { setThemeMode } from '@/theme/ThemeProvider';
import { themeModes, type ThemeMode } from '@/theme/resolve';

import { KazaDebtCard } from '../components/KazaDebtCard';
import { PrayerCard } from '../components/PrayerCard';
import { SalatHero, type HeroMark } from '../components/SalatHero';
import { SalatProtoSheet } from '../components/SalatProtoSheet';
import { countsAsPrayed, rowKind, tapResult, type RowKind } from '../logic/display';
import {
  SAMPLE_DAYS,
  SAMPLE_DEBT,
  SAMPLES,
  sampleEntries,
  setSalatProto,
  useSalatProto,
  type SampleDay,
} from '../proto';
import { PRAYER_IDS, type PrayerEntry, type PrayerId } from '../types';

// The Salat tab (task P4-05, prototype on sample days): the day's arch with a leaf per prayer, a card per prayer
// with Done / Kaza / Miss, and the kaza debt summary. No server call; P4-06 builds the real screen on these parts.

/** No bottom edge: the tab bar below already keeps clear of the system bar. */
const EDGES = ['top', 'left', 'right'] as const;
/** The sample days in date order, for the previous / next buttons. */
const ORDER: SampleDay[] = ['friday', 'rayhanah', 'past', 'today'];

function Block({ index, children }: { index: number; children: ReactNode }) {
  const entering = useEntering(index);
  const reduce = useReduceMotion();
  return (
    <Animated.View entering={reduce ? undefined : entering} className="gap-3">
      {children}
    </Animated.View>
  );
}

/**
 * Dev builds: a link can open a sample state for review and screenshots, e.g.
 * `bustandeen://salat?day=past&counting=0&open=asr&debt=1&offline=1&guest=1&theme=sand&lang=bn`.
 */
function useReviewLink(): void {
  const p = useLocalSearchParams<Record<string, string | undefined>>();
  useEffect(() => {
    if (!__DEV__) return;
    if (p.theme && (themeModes as readonly string[]).includes(p.theme))
      setThemeMode(p.theme as ThemeMode);
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
    const flag = (v?: string) => (v === undefined ? undefined : v === '1');
    const patch = {
      ...(p.day && (SAMPLE_DAYS as readonly string[]).includes(p.day)
        ? { day: p.day as SampleDay }
        : null),
      ...(p.open !== undefined
        ? { open: (PRAYER_IDS as readonly string[]).includes(p.open) ? (p.open as PrayerId) : null }
        : null),
      ...(flag(p.counting) !== undefined ? { counting: flag(p.counting) } : null),
      ...(flag(p.offline) !== undefined ? { offline: flag(p.offline) } : null),
      ...(flag(p.guest) !== undefined ? { guest: flag(p.guest) } : null),
      ...(flag(p.debt) !== undefined ? { debtOpen: flag(p.debt) } : null),
    };
    setSalatProto(patch);
  }, [p.theme, p.lang, p.day, p.open, p.counting, p.offline, p.guest, p.debt]);
}

export function SalatScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const router = useRouter();
  useReviewLink();
  const proto = useSalatProto();
  const [sheet, setSheet] = useState(false);
  // The person's taps on the sample, per day, and which of them wait to sync (offline).
  const [edits, setEdits] = useState<
    Partial<Record<SampleDay, Partial<Record<PrayerId, PrayerEntry>>>>
  >({});
  const [waiting, setWaiting] = useState<Set<string>>(new Set());

  const sample = SAMPLES[proto.day];
  const entries = useMemo(
    () => ({ ...sampleEntries(sample, proto.counting), ...edits[proto.day] }),
    [sample, proto.counting, edits, proto.day]
  );
  const name = (id: PrayerId) => t(`prayerTimes.${id}`);
  const names = Object.fromEntries(PRAYER_IDS.map((id) => [id, name(id)])) as Record<
    PrayerId,
    string
  >;
  const clock = (hhmm: string) => digits(formatTime(new Date(`${sample.date}T${hhmm}:00`)), lang);

  const kinds = Object.fromEntries(
    PRAYER_IDS.map((id) => [
      id,
      rowKind(entries[id], {
        isToday: sample.isToday,
        isPastDay: !sample.isToday,
        counting: proto.counting,
        timing: sample.prayers[id].timing,
        excused: sample.excused.includes(id),
      }),
    ])
  ) as Record<PrayerId, RowKind>;

  const stateLabel = (k: RowKind): string =>
    ({
      excused: t('salatTracker.excusedPrayer'),
      locked: t('salatTracker.notYet'),
      done: t('salatTracker.done'),
      kaza: t('salatTracker.kaza'),
      miss: t('salatTracker.miss'),
      autoMiss: t('salatTracker.autoMissed'),
      owedUnlogged: t('salatTracker.notLogged'),
      notLogged: t('salatTracker.notLogged'),
      open: t('salatTracker.nowTag'),
    })[k];

  const marks: HeroMark[] = PRAYER_IDS.map((id) => ({
    id,
    name: sample.jumuah && id === 'dhuhr' ? t('salatNames.jumuah') : name(id),
    kind: kinds[id],
    state: stateLabel(kinds[id]),
  }));
  const prayed = PRAYER_IDS.filter((id) => countsAsPrayed(kinds[id])).length;

  const at = ORDER.indexOf(proto.day);
  const go = (d: number) => {
    const next = ORDER[at + d];
    if (next) setSalatProto({ day: next, open: null });
  };
  const title =
    proto.day === 'today'
      ? t('common.today')
      : proto.day === 'past'
        ? t('salatTracker.yesterday')
        : civil(sample.date, lang, { weekday: 'long' });
  const dateLine = civil(sample.date, lang, {
    ...(proto.day === 'today' || proto.day === 'past' ? { weekday: 'long' } : null),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const save = (id: PrayerId, next: PrayerEntry) => {
    setEdits((e) => ({ ...e, [proto.day]: { ...e[proto.day], [id]: next } }));
    if (proto.offline) setWaiting((w) => new Set(w).add(`${proto.day}:${id}`));
  };
  const mark = (id: PrayerId, s: 'completed' | 'kaza' | 'missed') => {
    if (proto.guest) {
      toast.show(t('salatTracker.guestTap'));
      return;
    }
    const next = tapResult(entries[id], s);
    save(id, next);
    // All five done: the success pattern (doc 06 section 7).
    const after = {
      ...kinds,
      [id]: rowKind(next, {
        isToday: sample.isToday,
        isPastDay: !sample.isToday,
        counting: proto.counting,
      }),
    };
    if (next.status === 'completed' && PRAYER_IDS.every((p) => countsAsPrayed(after[p])))
      haptic('success');
  };

  return (
    <Screen scroll edges={EDGES}>
      <View className="flex-row items-center gap-2">
        <Text variant="h1" className="flex-1">
          {t('app.tabSalat')}
        </Text>
        {__DEV__ ? (
          <IconButton
            icon="sliders"
            label={t('salatTracker.protoOpen')}
            onPress={() => setSheet(true)}
          />
        ) : null}
      </View>

      {proto.offline && !proto.guest ? <OfflineNote message={t('salatWrites.offline')} /> : null}

      <Block index={0}>
        <SalatHero
          title={title}
          dateLine={dateLine}
          hijri={formatHijri(ummAlQura(sample.date), lang)}
          marks={marks}
          prayed={prayed}
          excusedDay={false}
          canGoPrev={at > 0}
          canGoNext={at < ORDER.length - 1}
          onPrev={() => go(-1)}
          onNext={() => go(1)}
          lang={lang}
          sampleLabel={t('salatTracker.sample')}
        />
      </Block>

      {proto.guest ? (
        <Block index={1}>
          <Card className="gap-3 p-4">
            <View className="flex-row items-start gap-3">
              <Icon name="cloud" size={22} color="gold" />
              <View className="flex-1 gap-1">
                <Text weight="bold">{t('salatTracker.guestTitle')}</Text>
                <Text variant="small" tone="muted">
                  {t('salatTracker.guestBody')}
                </Text>
              </View>
            </View>
            <Button label={t('common.signIn')} onPress={() => router.push('/sign-in')} fill />
          </Card>
        </Block>
      ) : null}

      <Block index={1}>
        {PRAYER_IDS.map((id) => {
          const p = sample.prayers[id];
          return (
            <PrayerCard
              key={`${proto.day}-${id}`}
              id={id}
              name={name(id)}
              entry={entries[id]}
              kind={kinds[id]}
              timing={p.timing}
              start={sample.isToday ? clock(p.start) : undefined}
              end={sample.isToday ? clock(p.end) : undefined}
              jumuah={sample.jumuah && id === 'dhuhr'}
              // Offline sample: today's Fajr was marked before the connection dropped, so it waits to sync.
              waiting={
                proto.offline &&
                (waiting.has(`${proto.day}:${id}`) || (proto.day === 'today' && id === 'fajr'))
              }
              expanded={proto.open === id}
              onMark={(s) => mark(id, s)}
              onToggle={() => setSalatProto({ open: proto.open === id ? null : id })}
              onLocation={(location) => save(id, { ...entries[id], location })}
              onReason={(r) =>
                save(id, {
                  ...entries[id],
                  missedReason: entries[id].missedReason === r ? undefined : r,
                })
              }
            />
          );
        })}
      </Block>

      {proto.guest ? null : (
        <Block index={2}>
          <KazaDebtCard
            debt={SAMPLE_DEBT}
            counting={proto.counting}
            since={civil(SAMPLE_DEBT.since ?? '', lang, { day: 'numeric', month: 'short' })}
            names={names}
            expanded={proto.debtOpen}
            onToggle={() => setSalatProto({ debtOpen: !proto.debtOpen })}
            onCounting={(v) => setSalatProto({ counting: v })}
            lang={lang}
          />
        </Block>
      )}

      {__DEV__ ? <SalatProtoSheet visible={sheet} onClose={() => setSheet(false)} /> : null}
    </Screen>
  );
}
