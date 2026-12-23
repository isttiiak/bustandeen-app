import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { setLang, useLang } from '@/features/settings/langStore';
import { formatCountdown } from '@/features/home/schedule';
import { NaflCard } from '@/features/salat/components/NaflCard';
import {
  naflChoices,
  planNaflToggle,
  planNaflType,
  planTypeRakat,
  totalRakat,
  typeRakat,
  type NaflPlan,
} from '@/features/salat/logic/nafl';
import type { PrayerId } from '@/features/salat/types';
import { digits } from '@/lib/format';
import { themeModes, type ThemeMode } from '@/theme/resolve';
import { setThemeMode } from '@/theme/ThemeProvider';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { useEntering, useReduceMotion } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { FastingSettingsSheet } from '../components/FastingSettingsSheet';
import { GuestCard, SourcesNote } from '../components/parts';
import { FastProtoSheet } from '../components/ProtoSheet';
import { RamadanArch } from '../components/RamadanArch';
import {
  GivingCard,
  LastTen,
  RamadanMonth,
  RamadanSalat,
  WorshipStrip,
  type SalatRow,
} from '../components/RamadanCards';
import { RamadanCountdown } from '../components/RamadanCountdown';
import { RamadanDayAfter, RamadanDayOffer } from '../components/RamadanDayCards';
import { RAMADAN_REFS } from '../content/refs';
import { plainText, ramadanWorshipDay } from '../logic/dayRules';
import {
  COUNTDOWN_TODAY,
  NO_NAFL,
  RAMADAN_SAMPLES,
  RAMADAN_SCENES,
  ramadanDate,
  ramadanScene,
  SAMPLE_TIMES,
  sampleWindow,
  setFastProto,
  useFastProto,
  type Giving,
  type RamadanScene,
} from '../proto';
import type { FastingStatus } from '../types';

function Block({
  index,
  onY,
  children,
}: {
  index: number;
  /** Where the block starts in the page, for the tiles that scroll to it. */
  onY?: (y: number) => void;
  children: ReactNode;
}) {
  return (
    <Animated.View
      entering={useEntering(index)}
      onLayout={onY ? (e) => onY(e.nativeEvent.layout.y) : undefined}
    >
      {children}
    </Animated.View>
  );
}

const PRAYERS: readonly PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
/** Sample starts, minutes after midnight. */
const STARTS: Record<PrayerId, number> = {
  fajr: 312,
  dhuhr: 733,
  asr: 985,
  maghrib: 1077,
  isha: 1152,
};

/** The page links the owner's review uses: `bustandeen://ramadan?s=evening&theme=sand&lang=bn&guest=1`. */
export function useFastProtoLink(apply: (scene: string) => void): void {
  const q = useLocalSearchParams<{
    s?: string;
    theme?: string;
    lang?: string;
    guest?: string;
    place?: string;
    discreet?: string;
    debts?: string;
    hijri?: string;
  }>();
  useEffect(() => {
    if (!__DEV__ || !q.s) return;
    if (q.theme && (themeModes as readonly string[]).includes(q.theme)) {
      setThemeMode(q.theme as ThemeMode);
    }
    if (q.lang === 'en' || q.lang === 'bn') setLang(q.lang);
    apply(q.s);
    setFastProto({
      guest: q.guest === '1',
      noPlace: q.place === '0',
      discreet: q.discreet === '1',
      debts: q.debts !== '0',
      hijri: q.hijri ? Number(q.hijri) : null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `apply` only picks the page's scene
  }, [q.s, q.theme, q.lang, q.guest, q.place, q.discreet, q.debts, q.hijri]);
}

const DAY_SAVED = {
  maghrib: 'ramadanDay.savedHijri',
  fajr: 'ramadanDay.savedFajr',
  midnight: 'ramadanDay.savedMidnight',
} as const;

/** The Ramadan page (task P7-05): prototype on sample data. */
export function RamadanScreen() {
  useFastProtoLink((s) => {
    if ((RAMADAN_SCENES as readonly string[]).includes(s))
      setFastProto(ramadanScene(s as RamadanScene));
  });
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const lang = useLang();
  const p = useFastProto();
  const [sheet, setSheet] = useState(false);
  const [marks, setMarks] = useState<{
    scene: RamadanScene;
    by: Partial<Record<PrayerId, 'done' | 'kaza'>>;
  }>({ scene: p.ramadan, by: {} });
  const [settings, setSettings] = useState(false);
  const [naflOpen, setNaflOpen] = useState(true);
  const scroll = useRef<ScrollViewInstance>(null);
  const cardY = useRef({ salat: 0, nafl: 0 });
  const reduce = useReduceMotion();
  const sample = RAMADAN_SAMPLES[p.ramadan];
  const evening = sample.now >= SAMPLE_TIMES.iftar;

  // The month under the person's Hijri adjustment. Everything is kept by its date, so an adjustment renumbers the
  // days and loses nothing. On the eve the first night has begun, so the month is looked up from tomorrow.
  const shift = p.hijri ?? 0;
  const eve = sample.day === 0 && evening;
  const lookup =
    sample.day == null ? COUNTDOWN_TODAY : ramadanDate(eve ? sample.day + 1 : sample.day);
  const month = sampleWindow(lookup, shift);
  const civilDay = sample.day == null ? COUNTDOWN_TODAY : ramadanDate(sample.day);

  const header = (
    <View className="flex-row items-center gap-2">
      <IconButton
        icon="chevron-start"
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
        {t('ramadan.title')}
      </Text>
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
  );
  const sheets = (
    <>
      <FastingSettingsSheet
        visible={settings}
        onClose={() => setSettings(false)}
        today={civilDay}
      />
      <FastProtoSheet page="ramadan" visible={sheet} onClose={() => setSheet(false)} />
    </>
  );

  if (sample.day == null || !month.active) {
    return (
      <Screen key={p.ramadan} scroll>
        {header}
        <RamadanCountdown window={month} onFasting={() => router.push('/fasting')} lang={lang} />
        {sheets}
      </Screen>
    );
  }

  const num = (n: number | string) => digits(n, lang);
  const signedIn = !p.guest;
  const total = month.days.length;
  // `real` numbers are the samples' own (kept by date); `shown` ones follow the adjustment.
  const real = sample.day;
  const today = (month.todayNumber ?? 1) - (eve ? 1 : 0);
  const move = today - real;
  const shown = <T,>(m: ReadonlyMap<number, T>) => new Map([...m].map(([k, v]) => [k + move, v]));
  const inMonth = (n: number) => n >= 1 && n <= total;

  // Worship counts Maghrib to Maghrib: tarawih, tahajjud, nafl and giving share this one day.
  const worshipKey = evening ? real + 1 : real;
  const worshipDay = ramadanWorshipDay(today, evening, total);
  const counts =
    worshipDay == null
      ? t('ramadan.countsAfter')
      : t('ramadan.countsFor', { day: num(worshipDay) });

  const fasts = signedIn ? shown(p.fasts) : new Map<number, FastingStatus>();
  const tarawih = new Set(signedIn ? [...p.tarawih].map((n) => n + move).filter(inMonth) : []);
  const excused = signedIn ? sample.excused.map((n) => n + move) : [];
  const excusedToday = excused.includes(today);
  const nafl = (signedIn ? p.nafl.get(worshipKey) : undefined) ?? NO_NAFL;
  const rakat = nafl.entry.completed ? totalRakat(nafl.entry.types ?? [], nafl.overrides) : 0;
  const giving = (signedIn ? p.giving.get(worshipKey) : undefined) ?? [];

  const next = !evening && sample.now >= SAMPLE_TIMES.suhoor ? 'iftar' : 'suhoor';
  const until =
    next === 'iftar'
      ? SAMPLE_TIMES.iftar - sample.now
      : (SAMPLE_TIMES.suhoor - sample.now + 1440) % 1440;
  const left = num(formatCountdown(until * 60_000));

  /** Runs a change for a signed-in person; a guest is told what an account keeps. */
  const save = (message: 'fasting.guestTap' | 'salatTracker.guestTap', change: () => void) =>
    signedIn ? change() : toast.show(t(message));
  const setFast = (on: boolean) =>
    save('fasting.guestTap', () => {
      const m = new Map(p.fasts);
      if (on) m.set(real, 'completed');
      else m.delete(real);
      if (on) haptic('success');
      setFastProto({ fasts: m });
    });
  const toggleNight = (key: 'tarawih' | 'tahajjud') =>
    save('salatTracker.guestTap', () => {
      const set = new Set(p[key]);
      if (!set.delete(worshipKey)) set.add(worshipKey);
      setFastProto({ [key]: set });
    });
  const planNafl = (plan: NaflPlan) =>
    save('salatTracker.guestTap', () => {
      if (plan.expand !== undefined) setNaflOpen(plan.expand);
      const m = new Map(p.nafl);
      m.set(worshipKey, { entry: plan.vars, overrides: plan.overrides });
      setFastProto({ nafl: m });
    });
  const toggleGiving = (g: Giving) =>
    save('fasting.guestTap', () => {
      const m = new Map(p.giving);
      m.set(worshipKey, giving.includes(g) ? giving.filter((x) => x !== g) : [...giving, g]);
      setFastProto({ giving: m });
    });
  const goTo = (card: 'salat' | 'nafl') =>
    scroll.current?.scrollTo({ y: cardY.current[card], animated: !reduce });

  const mine = marks.scene === p.ramadan ? marks.by : {};
  const rows: SalatRow[] = PRAYERS.map((id, i) => {
    const start = STARTS[id];
    const after = PRAYERS[i + 1];
    const past = after ? sample.now >= STARTS[after] : false;
    return {
      id,
      name: t(`prayerTimes.${id}`),
      kind:
        mine[id] ?? (sample.now < start ? 'locked' : past && signedIn ? 'done' : ('open' as const)),
    };
  });
  const done = rows.filter((r) => r.kind === 'done' || r.kind === 'kaza').length;
  const salatOff = excusedToday && !p.discreet;
  // The Hijri day needs the place for Maghrib, so without one it is not offered.
  const offerDay =
    signedIn && !p.noPlace && worshipDay != null && !p.dayAnswered && p.dayMode !== 'maghrib';
  const askAfter = signedIn && worshipDay == null && evening;

  return (
    <Screen key={p.ramadan} scroll scrollRef={scroll}>
      {header}
      <Block index={0}>
        <RamadanArch
          title={
            eve
              ? t('ramadanSalat.tarawihNight', { night: num(1) })
              : t('ramadan.dayLabel', { day: num(today) })
          }
          sub={eve ? null : t('ramadan.ofDays', { total: num(total) })}
          total={total}
          year={month.hijriYear ?? 0}
          fasted={[...fasts].filter(([n, s]) => inMonth(n) && s === 'completed').length}
          tarawih={tarawih.size}
          excusedCount={p.discreet ? 0 : excused.filter((n) => inMonth(n) && n <= today).length}
          times={
            p.noPlace || worshipDay == null
              ? null
              : { ...SAMPLE_TIMES, next, left, tomorrow: evening }
          }
          askPlace={p.noPlace}
          state={
            eve
              ? 'hidden'
              : excusedToday
                ? p.discreet
                  ? 'hidden'
                  : 'excused'
                : fasts.get(today) === 'completed'
                  ? 'fasted'
                  : 'open'
          }
          doneText={t('ramadan.dayFasted', { day: num(today) })}
          onSetPlace={() => router.push('/place')}
          onLog={() => setFast(true)}
          onUnlog={() => setFast(false)}
          lang={lang}
        />
      </Block>
      {signedIn ? null : <GuestCard onSignIn={() => router.push('/sign-in')} />}
      {offerDay ? (
        <RamadanDayOffer
          onAnswer={(yes) => {
            setFastProto(
              yes
                ? { dayAnswered: true, dayMode: 'maghrib', dayBefore: p.dayMode }
                : { dayAnswered: true }
            );
            toast.show(t(yes ? 'ramadanDay.savedHijri' : 'ramadanDay.savedKept'));
          }}
        />
      ) : null}
      {askAfter && p.dayBefore ? (
        <RamadanDayAfter
          before={p.dayBefore}
          onSave={(mode) => {
            setFastProto({ dayMode: mode, dayBefore: null });
            toast.show(t(DAY_SAVED[mode]));
          }}
        />
      ) : null}
      <Block index={1}>
        <WorshipStrip
          tiles={[
            {
              id: 'salat',
              label: t('ramadan.fardSalat'),
              value: salatOff ? '·' : `${num(done)}/${num(5)}`,
              hint: salatOff
                ? t('home.excused')
                : t(done === 5 ? 'ramadan.allFive' : 'ramadan.tapToLog'),
              onPress: () => goTo('salat'),
            },
            {
              id: 'nafl',
              label: t('ramadan.naflRakahs'),
              value: salatOff ? '·' : num(rakat),
              hint: salatOff
                ? t('home.excused')
                : t(rakat ? 'ramadan.rakah' : 'ramadan.noneLoggedYet'),
              onPress: () => goTo(salatOff ? 'salat' : 'nafl'),
            },
            {
              id: 'quran',
              label: t('ramadan.quranToday'),
              value: signedIn ? `${num(24)}/${num(40)}` : num(0),
              hint: t('ramadan.ayat'),
              onPress: () => router.push('/quran'),
            },
            {
              id: 'zikr',
              label: t('ramadan.dhikrToday'),
              value: num(33),
              hint: t('ramadan.tapToCount'),
              onPress: () => router.push('/zikr'),
            },
          ]}
          continueFrom={num('2:183')}
          onRead={() => router.push('/quran')}
        />
      </Block>
      <Block index={2} onY={(y) => (cardY.current.salat = y)}>
        <RamadanSalat
          rows={rows}
          done={done}
          excused={salatOff}
          tarawih={signedIn && p.tarawih.has(worshipKey)}
          tahajjud={signedIn && p.tahajjud.has(worshipKey)}
          night={worshipDay}
          onMark={(id, status) =>
            save('salatTracker.guestTap', () =>
              setMarks({ scene: p.ramadan, by: { ...mine, [id]: status } })
            )
          }
          onTarawih={() => toggleNight('tarawih')}
          onTahajjud={() => toggleNight('tahajjud')}
          onOpen={() => router.push('/salat')}
          lang={lang}
        />
      </Block>
      {salatOff ? null : (
        <Block index={3} onY={(y) => (cardY.current.nafl = y)}>
          <View className="gap-1.5" testID="ramadan-nafl">
            <NaflCard
              entry={nafl.entry}
              total={rakat}
              // Tarawih and tahajjud have their own rows above, by night.
              choices={naflChoices(nafl.entry.types ?? [], false)}
              rakatOf={(type) => typeRakat(type, nafl.overrides)}
              expanded={naflOpen}
              waiting={false}
              onDone={() => planNafl(planNaflToggle(nafl.entry, nafl.overrides))}
              onType={(type) => planNafl(planNaflType(nafl.entry, type, nafl.overrides))}
              onRakat={(type, d) => planNafl(planTypeRakat(nafl.entry, type, d, nafl.overrides))}
              onExpand={() => setNaflOpen(!naflOpen)}
              lang={lang}
            />
            <Text variant="caption" tone="muted" className="px-1">
              {counts}
            </Text>
          </View>
        </Block>
      )}
      <Block index={4}>
        <GivingCard
          chosen={giving}
          days={
            signedIn ? [...p.giving].filter(([n, g]) => inMonth(n + move) && g.length).length : 0
          }
          counts={counts}
          onToggle={toggleGiving}
          lang={lang}
        />
      </Block>
      {worshipDay != null && worshipDay >= 21 ? (
        <Block index={5}>
          <LastTen night={worshipDay} lang={lang} />
        </Block>
      ) : null}
      <Block index={6}>
        <RamadanMonth
          days={month.days}
          today={today}
          fasts={fasts}
          tarawih={tarawih}
          excused={excused}
          discreet={p.discreet}
          lang={lang}
        />
      </Block>
      <SourcesNote
        notes={[t('ramadan.ashraWeakTooltip'), plainText(t('ramadan.naflFardNote'))]}
        refs={[
          RAMADAN_REFS.suhoor,
          RAMADAN_REFS.iftar,
          RAMADAN_REFS.decree,
          RAMADAN_REFS.oddNights,
          RAMADAN_REFS.nightDua,
          RAMADAN_REFS.naflWeak,
          RAMADAN_REFS.naflVirtue,
          ...(p.discreet ? [] : [RAMADAN_REFS.excusedQada]),
        ]}
      />
      {sheets}
    </Screen>
  );
}
