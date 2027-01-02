import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QURAN_DUAS } from '@/content/quran/special';
import { getSurah, juzOf, loadSurah, type AyahSpot } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { EmptyState } from '@/ui/Layout';
import { useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/ui/haptics';
import { Text } from '@/ui/Text';

import { JumpSheet } from '../components/JumpSheet';
import { OneAyah } from '../components/OneAyah';
import { ContinuePrompt } from '../components/ContinuePrompt';
import { NoteSheet } from '../components/NoteSheet';
import { ReaderOptions } from '../components/ReaderOptions';
import { ReadingStatus } from '../components/ReadingStatus';
import { ScrollReader } from '../components/ScrollReader';
import { TafsirSheet } from '../components/TafsirSheet';
import { TranslitProblem } from '../components/Transliteration';
import { useAyahMarks, useDroppedNotice } from '../hooks/useAyahMarks';
import { useReadingCount } from '../hooks/useReadingCount';
import { useRecitation } from '../hooks/useRecitation';
import { forgetPlace, savePlace, useSavedPlaces, type LeftAt } from '../hooks/useSavedPlaces';
import { useScreenReader } from '../hooks/useScreenReader';
import { useTransliteration } from '../hooks/useTexts';
import { nameOf } from '../logic/names';
import { useReaderPrefs, useTranslitPrefs } from '../store';
import { useQuranNav } from '../useQuranNav';
import type { OpenAt } from './SurahListScreen';

/** Is the text of this surah in the app? It always is, unless the address is wrong. */
function canOpen({ surah }: OpenAt): boolean {
  try {
    return loadSurah(surah).ayahs.length > 0;
  } catch {
    return false;
  }
}

/**
 * The Quran to read (web `pages/QuranReader.tsx`): one āyah at a time, a surah as a list, or Arabic flowing on.
 * The place is the same in each. Where the person stops (`useSavedPlaces`) and what they read (`useReadingCount`) are kept
 * as on the website. With `khatam` it reads on in the khatam: in order, from the khatam's own place and to it, with nothing to
 * jump to. One āyah and List show the chosen translations (P6-12); Page is Arabic only, as on the website.
 */
interface ReaderProps {
  spot: OpenAt;
  khatam?: boolean;
  onBack: () => void;
}

export function ReaderScreen({ spot, khatam = false, onBack }: ReaderProps) {
  const { t } = useTranslation();
  useKeepAwake();
  if (!canOpen(spot)) {
    return (
      <SafeAreaView className="flex-1 bg-reader-via">
        <View className="px-3 pt-1">
          <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        </View>
        <EmptyState
          icon="book"
          title={t('app.quran.notOpened')}
          message={t('app.quran.notOpenedHint')}
        />
      </SafeAreaView>
    );
  }
  return <Reader spot={spot} khatam={khatam} onBack={onBack} />;
}

function Reader({ spot, khatam = false, onBack }: ReaderProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { view, size, meaningSize, editions } = useReaderPrefs();
  const { on: showTranslit, size: translitSize } = useTranslitPrefs();
  const perAyah = useScreenReader();
  const [place, setPlace] = useState<AyahSpot>(() => ({
    surah: spot.surah,
    ayah: Math.min(Math.max(1, Math.trunc(spot.ayah ?? 1) || 1), getSurah(spot.surah)?.ayahs ?? 1),
  }));
  // Counts the times the reader was taken somewhere: a scrolling view then opens anew.
  const [visit, setVisit] = useState(0);
  // Opened without a chosen āyah: "Continue reading?" where this surah was left.
  const { ready, leftAt } = useSavedPlaces();
  const [asking, setAsking] = useState(spot.ayah === undefined ? spot.surah : null);
  const [left, setLeft] = useState<LeftAt | null>(null);
  if (asking !== null && ready) {
    setAsking(null);
    setLeft(leftAt(asking));
  }
  const [sheet, setSheet] = useState<'options' | 'jump' | null>(null);
  const total = getSurah(place.surah)?.ayahs ?? 0;
  const { show } = useToast();
  const router = useRouter();
  const go = useQuranNav();
  const count = useReadingCount(place, khatam);

  // Opened at a chosen āyah: when this is where the surah was left, the same reading goes on (web).
  const chosen = useRef(spot.ayah === undefined || khatam ? null : place);
  useEffect(() => {
    if (!ready || !chosen.current) return;
    const at = chosen.current;
    chosen.current = null;
    const saved = leftAt(at.surah);
    if (saved?.ayah === at.ayah) count.resume(at, saved.reach);
  }, [ready, leftAt, count]);

  const at = useRef(place);
  const moveTo = (next: AyahSpot) => {
    at.current = next;
    setPlace(next);
    setVisit((v) => v + 1);
  };
  /** The surah a place was kept in: one that was only opened has none. */
  const kept = useRef<number | null>(null);
  /** The reader has come to this āyah: the place to come back to. */
  const keep = useCallback(
    (next: AyahSpot) => {
      if (next.surah !== at.current.surah) count.flushAll();
      // On past the end of a surah: there is no place in it to go back to.
      if (!khatam && next.surah > at.current.surah) forgetPlace(at.current.surah);
      at.current = next;
      setPlace(next);
      // Reading has begun: too late to ask where to begin.
      setAsking(null);
      chosen.current = null;
      kept.current = next.surah;
      // The khatam keeps its own place, on the server; only the last āyah read is noted here (web).
      savePlace(next, khatam || count.isWhole(next.surah) ? undefined : count.reach(next.surah));
    },
    [count, khatam]
  );
  const onPlace = useCallback(
    (next: AyahSpot) => {
      if (at.current.surah !== next.surah || at.current.ayah !== next.ayah) keep(next);
    },
    [keep]
  );
  const onRead = useCallback(
    (spots: AyahSpot[]) => {
      if (!spots.length) return;
      // A surah read to its end has no place to come back to.
      const done = count.scrolled(spots);
      if (khatam) return;
      done.forEach(forgetPlace);
      // The place was kept before these were counted: "Continue" must not count them again.
      const { surah } = at.current;
      if (kept.current === surah && !count.isWhole(surah))
        savePlace(at.current, count.reach(surah));
    },
    [count, khatam]
  );
  const goTo = (next: AyahSpot) => {
    count.jump(next);
    keep(next);
    setVisit((v) => v + 1);
  };
  /** To another surah, from its start or where it was left. It is a place once there is a move in it (web). */
  const goToSurah = (surah: number) => {
    recitation.stop();
    if (surah > at.current.surah) forgetPlace(at.current.surah);
    moveTo({ surah, ayah: 1 });
    count.open({ surah, ayah: 1 });
    chosen.current = null;
    kept.current = null;
    if (!khatam) setAsking(surah);
  };
  /** On from the end of a surah. `whole`: it was read to there; scrolling on from the middle is not. */
  const goOn = (surah: number, whole: boolean) => {
    const name = nameOf(surah, lang);
    if (khatam && surah === 114 && count.isKhatamDone()) {
      haptic('success');
      show(t('quranReader.khatmComplete'), 'success');
    } else if (whole) {
      haptic('success');
      show(
        t(surah < 114 ? 'quranReader.surahDone' : 'quranReader.singleComplete', { name }),
        'success'
      );
    }
    if (surah < 114) return goToSurah(surah + 1);
    forgetPlace(at.current.surah);
    onBack();
  };
  const next = () => {
    const { surah, ayah } = at.current;
    if (ayah < total) {
      count.pass(at.current);
      return keep({ surah, ayah: ayah + 1 });
    }
    count.finish(surah);
    goOn(surah, true);
  };
  const previous = () => keep({ surah: at.current.surah, ayah: Math.max(1, at.current.ayah - 1) });
  const close = () => setSheet(null);
  const recitation = useRecitation({
    view,
    place,
    onNext: next,
    onHeard: (heard) => onRead([heard]),
    recited: count.recited,
  });

  useDroppedNotice();
  const marks = useAyahMarks();
  const { signedIn } = marks;
  const [note, setNote] = useState<AyahSpot | null>(null);
  const openNote = useCallback(
    (surah: number, ayah: number) => {
      if (!signedIn) return router.push('/sign-in');
      count.write({ surah, ayah });
      setNote({ surah, ayah });
    },
    [signedIn, router, count]
  );
  const closeNote = () => {
    count.write(null);
    setNote(null);
  };

  const [tafsir, setTafsir] = useState<AyahSpot | null>(null);
  const openTafsir = useCallback(
    (surah: number, ayah: number) => setTafsir({ surah, ayah }),
    [setTafsir]
  );
  const openShare = go.share;
  const dua = QURAN_DUAS.find((d) => d.id === spot.dua);
  const translit = useTransliteration(place.surah, showTranslit && view !== 'page');

  const where = t('quranReader.placeOf', {
    n: digits(place.ayah, lang),
    total: digits(total, lang),
  });
  const juz = t('app.quran.juzN', { n: digits(juzOf(place.surah, place.ayah), lang) });

  return (
    <SafeAreaView
      className="flex-1 bg-reader-via"
      edges={['top', 'left', 'right']}
      // Someone is there.
      onTouchStart={count.touch}
    >
      <View className="flex-row items-center gap-2 border-b border-border/70 px-3 pb-1 pt-1">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        {khatam ? (
          <View
            className="min-h-tap flex-1 justify-center"
            accessible
            accessibilityLabel={`${t('quranReader.khatamJourney')}, ${nameOf(place.surah, lang)}, ${where}, ${juz}`}
            testID="reader-place"
          >
            <Text display weight="bold" numberOfLines={1}>
              {nameOf(place.surah, lang)}
            </Text>
            <Text variant="caption" weight="bold" tone="emerald">
              {t('quranReader.khatamJourney')}
            </Text>
            <Text variant="caption" tone="muted" tabular>
              {`${where} · ${juz}`}
            </Text>
          </View>
        ) : (
          <PressableScale
            containerClassName="flex-1"
            className="min-h-tap justify-center"
            onPress={() => setSheet('jump')}
            accessibilityRole="button"
            accessibilityLabel={`${nameOf(place.surah, lang)}, ${where}, ${juz}`}
            accessibilityHint={t('quranReader.jumpToAyah')}
            testID="reader-place"
          >
            <Text display weight="bold" numberOfLines={1}>
              {nameOf(place.surah, lang)}
            </Text>
            <View className="flex-row items-center gap-1">
              <Text variant="caption" tone="muted" tabular>
                {`${where} · ${juz}`}
              </Text>
              <Icon name="chevron-down" size={12} />
            </View>
          </PressableScale>
        )}
        <IconButton
          icon="sliders"
          label={t('app.quran.textOptions')}
          onPress={() => setSheet('options')}
          testID="reader-options"
        />
      </View>
      <ReadingStatus count={count} khatam={khatam} />
      {translit.problem ? (
        <TranslitProblem problem={translit.problem} onAgain={translit.retry} />
      ) : null}
      {view === 'one' ? (
        <OneAyah
          spot={place}
          size={size}
          meaningSize={meaningSize}
          editions={editions}
          inOrder={khatam}
          marks={marks}
          onNote={openNote}
          onTafsir={openTafsir}
          onShare={openShare}
          translit={translit.lines}
          dua={dua}
          recitation={recitation}
          onNext={next}
          onPrevious={previous}
          onSurah={goToSurah}
        />
      ) : translit.waiting ? (
        <View className="flex-1" testID="reader-waiting" />
      ) : (
        <ScrollReader
          // Not by whether the transliteration is here: a long surah laid out a second time can use up a small phone's memory.
          key={`${view}:${size}:${perAyah}:${visit}:${view === 'list' ? `${meaningSize}:${editions.join()}:${showTranslit ? translitSize : ''}` : ''}`}
          view={view}
          start={place}
          size={size}
          meaningSize={meaningSize}
          editions={editions}
          perAyah={perAyah}
          inOrder={khatam}
          marks={marks}
          onNote={openNote}
          onTafsir={openTafsir}
          onShare={openShare}
          translit={translit.lines}
          dua={dua}
          recitation={recitation}
          count={count}
          paused={
            !ready ||
            asking !== null ||
            left !== null ||
            sheet !== null ||
            note !== null ||
            tafsir !== null
          }
          onPlace={onPlace}
          onRead={onRead}
          onSurah={(surah) =>
            surah > place.surah ? goOn(surah - 1, count.isWhole(surah - 1)) : goToSurah(surah)
          }
          onFinish={() => goOn(114, count.isWhole(114))}
        />
      )}
      <ContinuePrompt
        surah={place.surah}
        ayah={left?.ayah ?? null}
        onContinue={(ayah) => {
          const to = { surah: place.surah, ayah };
          count.resume(to, left?.reach);
          setLeft(null);
          moveTo(to);
        }}
        onStartOver={() => {
          setLeft(null);
          count.open({ surah: place.surah, ayah: 1 });
          kept.current = null;
          forgetPlace(place.surah);
        }}
        onClose={() => setLeft(null)}
      />
      {note ? <NoteSheet spot={note} onType={count.touch} onClose={closeNote} /> : null}
      {tafsir ? <TafsirSheet spot={tafsir} time={count} onClose={() => setTafsir(null)} /> : null}
      <ReaderOptions visible={sheet === 'options'} onClose={close} />
      <JumpSheet
        visible={sheet === 'jump'}
        total={total}
        onClose={close}
        onJump={(ayah) => goTo({ surah: place.surah, ayah })}
      />
    </SafeAreaView>
  );
}
