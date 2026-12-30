import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useRouter } from 'expo-router';

import { useDiscreet } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { GOAL_LIGHT_AT, useGoalLight } from '@/features/moments/hooks';
import { counterDay } from '@/lib/days';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ProgressRing, Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { ListItem, OfflineNote } from '@/ui/Layout';
import { CardLight } from '@/ui/Moments';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { GuestLine } from '../components/GuestLine';
import { HadithNote } from '../components/HadithNote';
import { ProgressLine } from '../components/ProgressLine';
import { useQuranSite } from '../hooks/useQuranSite';
import { useDroppedNotice } from '../hooks/useAyahMarks';
import { useQuranSummary } from '../hooks/useQuranSummary';
import { GUEST_SUMMARY, khatamAt } from '../logic/khatam';
import { nameOf } from '../logic/names';
import { useLastRead } from '../place';
import type { QuranSummary } from '../types';
import { quranWrites } from '../writesStore';
import type { OpenAt } from './SurahListScreen';

export interface QuranHomeProps {
  /** The surah list. */
  onBrowse: () => void;
  onSaved: () => void;
  /** Special surahs, āyah bundles and duas. */
  onSpecial: () => void;
  onHifz: () => void;
  onListen: () => void;
  onOpen: (at: OpenAt) => void;
  /** The khatam page. */
  onKhatam: () => void;
  /** Reading on in the khatam. */
  onReadKhatam: () => void;
}

/** The Quran tab (web `pages/QuranHabit.tsx`): today's āyāt against the goal, the streak, and the khatam. The
 *  numbers page stays on the website for 1.0 (D46): one marked link leads there. */
export function QuranHomeScreen(props: QuranHomeProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const router = useRouter();
  const signedIn = useCacheOwner() !== null;
  const { data, isError } = useQuranSummary();
  const summary = data ?? (signedIn ? null : GUEST_SUMMARY);
  const last = useLastRead();
  const site = useQuranSite();
  useDroppedNotice();

  return (
    <Screen scroll edges={['top', 'left', 'right']} testID="quran-home">
      <View className="flex-row items-center">
        <Text variant="h1" className="flex-1">
          {t('home.quick.quran')}
        </Text>
        <IconButton
          icon="sliders"
          label={t('quranSettings.title')}
          onPress={() => router.push('/quran/settings')}
          testID="quran-goal-open"
        />
      </View>
      {signedIn ? null : <GuestLine />}
      {summary ? (
        <Today summary={summary} signedIn={signedIn} {...props} />
      ) : isError ? (
        <OfflineNote message={t('salatTracker.needsConnection')} />
      ) : (
        <Skeleton height={340} radius={28} />
      )}
      {last ? (
        <ListItem
          title={t('quranReader.continue')}
          subtitle={t('app.quran.startsAt', {
            surah: nameOf(last.surah, lang),
            n: digits(last.ayah, lang),
          })}
          leading={<Icon name="book" size={20} color="emerald" />}
          onPress={() => props.onOpen(last)}
          testID="quran-continue"
        />
      ) : null}
      {summary ? <Habit summary={summary} onKhatam={props.onKhatam} /> : null}
      <ListItem
        title={t('quranHabit.browseAll')}
        leading={<Icon name="book" size={20} color="emerald" />}
        onPress={props.onBrowse}
        testID="quran-browse"
      />
      <ListItem
        title={t('quranTabs.listen')}
        leading={<Icon name="speaker" size={20} color="emerald" />}
        onPress={props.onListen}
        testID="quran-listen-open"
      />
      <ListItem
        title={t('app.quranSpecial.title')}
        subtitle={t('app.quranSpecial.sub')}
        leading={<Icon name="dua" size={20} color="emerald" />}
        onPress={props.onSpecial}
        testID="quran-special-open"
      />
      <ListItem
        title={t('quranTabs.saved')}
        subtitle={[
          t('quranBookmarks.tabAyat'),
          t('quranNotes.tab'),
          t('quranBookmarks.tabDuas'),
        ].join(', ')}
        leading={<Icon name="bookmark" size={20} color="emerald" />}
        onPress={props.onSaved}
        testID="quran-saved-open"
      />
      <ListItem
        title={t('quranTabs.hifz')}
        subtitle={t('app.quranSite.hifzSub')}
        leading={<Icon name="refresh" size={20} color="emerald" />}
        onPress={props.onHifz}
        testID="quran-hifz-open"
      />
      <ListItem
        title={t('app.quranSite.more')}
        subtitle={t('app.quranSite.moreSub')}
        leading={<Icon name="chart" size={20} color="emerald" />}
        trailing={<Icon name="external" size={18} color="gold" />}
        link={t('app.quranSite.opens', { name: t('app.quranSite.more') })}
        onPress={() => void site.open()}
        testID="quran-site"
      />
      <View accessibilityLiveRegion="polite">
        {site.problem ? (
          <OfflineNote
            icon={site.problem === 'offline' ? 'offline' : 'alert'}
            message={t(
              site.problem === 'offline' ? 'salatTracker.needsConnection' : 'app.quranSite.failed'
            )}
          />
        ) : null}
      </View>
      <View className="gap-3 px-1">
        <HadithNote id="reward" />
        <HadithNote id="best" />
      </View>
    </Screen>
  );
}

const TRACKS = ['khatam', 'read', 'listen'] as const;

/** The screen's one arch: today's reading. */
function Today({
  summary,
  signedIn,
  onBrowse,
  onKhatam,
  onReadKhatam,
}: QuranHomeProps & { summary: QuranSummary; signedIn: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const router = useRouter();
  const { todayAyat, todayByTrack, goalMet, profile } = summary;
  const goal = profile.dailyGoalAyat;
  const n = digits(todayAyat, lang);
  const under =
    goal > 0 ? t('quranHabit.ofGoal', { goal: digits(goal, lang) }) : t('quranHabit.ayatToday');
  const tracks = TRACKS.filter((k) => todayByTrack[k] > 0);
  const khatam = khatamAt(profile);
  const begin = () => {
    if (!signedIn) return router.push('/sign-in');
    void quranWrites().startKhatam().then(onKhatam);
  };

  // The goal's light, on this page or on Home: whichever is opened first after the reading.
  const light = useGoalLight('quran', counterDay(new Date()));
  const arch = (
    <ArchHero testID="quran-today">
      <View className="items-center gap-3">
        <ProgressRing
          size={124}
          progress={goal > 0 ? todayAyat / goal : 0}
          color="data-good"
          label={`${n} ${under}`}
        >
          <Text variant="h1" tone="hero" tight tabular className="text-center">
            {n}
          </Text>
          <Text
            variant="caption"
            tone="hero"
            tight
            maxFontSizeMultiplier={1.15}
            className="text-center opacity-80"
          >
            {/* The words are too long for the ring at large text: they are in its label. */}
            {goal > 0 ? `/ ${digits(goal, lang)}` : under}
          </Text>
        </ProgressRing>
        <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
          {t(goalMet ? 'quranHabit.goalReached' : 'quranHabit.todaysReading')}
        </Text>
        <Text variant="small" tone="hero" fullWidth className="self-stretch text-center opacity-80">
          {t(goal > 0 ? 'quranHabit.allCountAsOne' : 'app.quran.noGoalYet')}
        </Text>
        {tracks.length ? (
          <Text variant="caption" tone="hero" fullWidth className="self-stretch text-center">
            {tracks
              .map((k) => `${t(`quranAnalytics.track.${k}`)} ${digits(todayByTrack[k], lang)}`)
              .join(' · ')}
          </Text>
        ) : null}
        <View className="gap-2 self-stretch pt-1">
          <Button
            fill
            icon="book"
            label={t(khatam.started ? 'quranHabit.continueKhatam' : 'quranHabit.beginKhatam')}
            onPress={khatam.started ? onReadKhatam : begin}
            testID="quran-khatam-go"
          />
          <Button
            fill
            variant="secondary"
            label={t('quranHabit.pickSurah')}
            onPress={onBrowse}
            testID="quran-pick"
          />
        </View>
      </View>
    </ArchHero>
  );
  return (
    <View>
      {arch}
      {light.on ? (
        <CardLight key={light.id} delay={GOAL_LIGHT_AT} shape="arch" color="hero-gold" />
      ) : null}
    </View>
  );
}

/** The streak, as the server counts it (excused days keep it, and no reason is shown), and the khatam. */
function Habit({ summary, onKhatam }: { summary: QuranSummary; onKhatam: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { profile, last7 } = summary;
  // A streak beside empty days would tell why it still stands (CLAUDE.md rule 7).
  const discreet = useDiscreet();
  const most = Math.max(1, ...last7.map((d) => d.units));
  const { next, percent, started } = khatamAt(profile);
  const streak = t('quranHabit.dayStreak', { n: digits(summary.streak, lang) });
  const best = t('quranHabit.bestStreak', { n: digits(summary.bestStreak, lang) });
  const done = t('quranHabit.khatamPct', { pct: digits(percent, lang) });
  const where = [
    started
      ? t('quranHabit.khatamAt', {
          name: nameOf(next.surah, lang),
          ref: digits(`${next.surah}:${next.ayah}`, lang),
        })
      : t('quranHabit.beginYourJourney'),
    t('quranHabit.completed', { n: digits(profile.khatmCount, lang) }),
  ].join(' · ');

  return (
    <View className="gap-3">
      <Card className="p-4" testID="quran-streak">
        <View accessible className="flex-row items-end gap-4">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <Icon name="fire" size={18} color="warm" />
              <Text weight="bold" className="flex-1">
                {streak}
              </Text>
            </View>
            <Text variant="caption" tone="muted">
              {best}
            </Text>
          </View>
          {discreet ? null : (
            <View
              testID="quran-week"
              className="h-10 w-28 flex-row items-end gap-1"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {last7.map((d) => (
                <View
                  key={d.date}
                  className={`flex-1 rounded-t ${d.units > 0 ? 'bg-data-mid' : 'bg-ink/10'}`}
                  style={{ height: `${Math.max(10, (d.units / most) * 100)}%` }}
                />
              ))}
            </View>
          )}
        </View>
      </Card>
      <Card
        className="gap-2 p-4"
        onPress={onKhatam}
        accessibilityLabel={`${t('quranTabs.khatam')}, ${done}, ${where}`}
        testID="quran-khatam"
      >
        <View className="flex-row items-center gap-2">
          <Icon name="star" size={18} color="emerald" />
          <Text weight="bold" className="flex-1">
            {`${t('quranTabs.khatam')} · ${done}`}
          </Text>
          <Icon name="chevron-end" size={18} mirrorInRtl />
        </View>
        <ProgressLine percent={percent} />
        <Text variant="caption" tone="muted">
          {where}
        </Text>
      </Card>
    </View>
  );
}
