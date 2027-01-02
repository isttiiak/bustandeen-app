import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { QuranDua } from '@/content/quran/special';
import { loadSurah, type AyahSpot } from '@/content/quran/text';
import type { EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { useReduceMotion } from '@/ui/motion';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import type { Recitation } from '../hooks/useRecitation';
import { getAutoPlay } from '../listenPrefs';
import type { RecitePhase } from '../logic/ayahRecitation';
import { ayahAt, ayahIndex } from '../logic/ayahRanges';
import { nameOf } from '../logic/names';
import {
  ayahBlocks,
  lineOf,
  pageBlocks,
  placeAyahs,
  placeLines,
  wordsOf,
  type Block,
  type PlacedAyah,
  type PlacedLine,
} from '../logic/readerText';
import type { ReadingCount } from '../logic/readingCount';
import { READING_LINE, ScrollCounter, type SeenAyah } from '../logic/scrollCounter';
import { ArabicText, AyahWords, PageText } from './ArabicText';
import type { useAyahMarks } from '../hooks/useAyahMarks';
import { AyahMeaning } from './AyahMeaning';
import { AyahActions } from './AyahActions';
import { DuaStory } from './DuaStory';
import { RecitationBar } from './RecitationBar';
import { SurahArch } from './SurahArch';
import { SurahEnd } from './SurahEnd';
import { TranslitLine } from './Transliteration';

/** How often what is on screen is looked at (web `useScrollPlace.ts`). */
const TICK_MS = 200;
/** A phone that was busy, as in a fast fling, says nothing about what was read meanwhile: no more than this counts. */
const MAX_TICK_SEC = 0.4;
/** Nearer to the end than this is at the end. The web's 4 is too strict here: below the last āyah are the source and the
 *  system bar's room, which nobody scrolls to the last pixel. */
const END_PX = 48;
/** Smaller moves than this after being taken to a place are not the reader's (web `useScrollPlace.ts`). */
const HOLD_PX = 24;
const VIEWABLE = { itemVisiblePercentThreshold: 0 } as const;
/** Never keep the text hidden longer than this while looking for the place to open at. */
const LAND_MS = 5000;
const STEP_MS = 50;
/** List: this many rows above the āyah may be on the screen with it, near the end of a surah. */
const NEAR_ROWS = 8;
/** The list drops the rows it needed on the way within this, once the view is at its āyah. */
const DROP_MS = 500;
/** The view moves by itself this long after it was sent to an āyah: that is not the reader scrolling. */
const OWN_MOVE_MS = 900;
/** Rows that grew are drawn anew within this: the āyah being read is held in its place meanwhile. */
const HOLD_MS = 1200;
/** Room above an āyah the view goes to. */
const ABOVE_PX = 8;
/** Page is Arabic only. */
const NONE: readonly EditionKey[] = [];

/**
 * The List view (a surah, an āyah per row) and the Page view (Arabic only, flowing on from surah to surah). It opens at
 * `start` and stays its own from there: the screen gives it a new `key` to go elsewhere or to lay the text out anew.
 */
export function ScrollReader({
  view,
  start: openedAt,
  size,
  meaningSize,
  editions,
  perAyah,
  inOrder = false,
  marks,
  onNote,
  onTafsir,
  onShare,
  translit: arrived,
  dua,
  recitation,
  count,
  paused,
  onPlace,
  onRead,
  onSurah,
  onFinish,
}: {
  view: 'list' | 'page';
  start: AyahSpot;
  size: number;
  meaningSize: number;
  /** List: the translations under each āyah. */
  editions: readonly EditionKey[];
  /** Page view with a screen reader on: a row per āyah, so that each is read by itself. */
  perAyah: boolean;
  /** The khatam goes forward only: no surah before this one. */
  inOrder?: boolean;
  marks: ReturnType<typeof useAyahMarks>;
  onNote: (surah: number, ayah: number) => void;
  onTafsir: (surah: number, ayah: number) => void;
  onShare: (surah: number, ayah: number) => void;
  /** List: the transliteration of the surah, when it is on and here. */
  translit?: readonly string[];
  /** List: opened from this dua. Its story stands under the last of its āyāt. */
  dua?: QuranDua;
  recitation: Recitation;
  count: ReadingCount;
  /** Something lies over the text: nothing is being read. */
  paused: boolean;
  onPlace: (spot: AyahSpot) => void;
  /** Āyāt read on the way. */
  onRead: (spots: AyahSpot[]) => void;
  /** To the surah before or after this one (List). */
  onSurah: (surah: number) => void;
  onFinish: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const page = view === 'page';
  // Where it was opened, for as long as it lives: the screen's place moves on with the reading, and the rows must not.
  const [start] = useState(openedAt);
  // Page goes on to the end of the Quran. A row is only its numbers; its text is read when it is drawn.
  const last = page ? 114 : start.surah;
  const [picked, setPicked] = useState<AyahSpot | null>(null);
  const [barHeight, setBarHeight] = useState(0);
  const [landed, setLanded] = useState(start.ayah === 1);
  /** The view moves by itself until then (ms). */
  const ownMove = useRef(0);
  /** The transliteration in the rows. */
  const [translit, setTranslit] = useState(arrived);
  /** While late lines go into the rows: the row that must not move, and where it stands on the screen. */
  const holding = useRef<{ key: string; y: number } | null>(null);

  const blocks = useMemo(() => {
    const surahs = Array.from({ length: last - start.surah + 1 }, (_, i) => start.surah + i);
    return surahs.flatMap(page && !perAyah ? pageBlocks : ayahBlocks);
  }, [page, perAyah, start.surah, last]);

  const list = useRef<FlatList<Block>>(null);
  const box = useRef<ViewInstance>(null);
  const texts = useRef(new Map<string, ViewInstance>());
  const lines = useRef(new Map<string, PlacedLine[] | null>());
  /** Page: where each āyah of a row stands in it. */
  const spans = useRef(new Map<string, PlacedAyah[] | null>());
  const [counter] = useState(() => new ScrollCounter(view));
  const read = useSyncExternalStore(count.subscribe, count.getRead);
  const contentHeight = useRef(0);
  const visible = useRef<Block[]>([]);
  const offset = useRef(0);
  const going = useRef(start.ayah > 1);
  /** Still where the view was opened: the place stays what was asked for until the reader moves on. */
  const held = useRef(true);
  const first = blocks.findIndex((b) => b.surah === start.surah && start.ayah <= b.to);
  const target = blocks[first];
  const batch = page && !perAyah ? 2 : 6;
  /** List: the rows before this one are drawn without their buttons. */
  const [bareTo, setBareTo] = useState(page ? 0 : first);

  /** How far the āyah the view opens at is from the top of the text area; null while that is not known. */
  const toStart = useCallback((): number | null => {
    if (!target) return null;
    const known = lines.current.get(target.key);
    const row = texts.current.get(target.key);
    // Inside a row, its lines say where the āyah is.
    if (!row || !box.current || (start.ayah > target.from && known === undefined)) return null;
    const line = start.ayah > target.from && known ? lineOf(known, start.ayah)?.y : 0;
    let away: number | null = null;
    box.current.measureInWindow((_x, top) => {
      row.measureInWindow((_rx, y, _w, height) => {
        if (height > 0) away = y + (line ?? 0) - top;
      });
    });
    return away;
  }, [start, target]);

  // To the āyah the view opens at. Every row up to it is drawn once (`initialNumToRender`), so that no height is guessed, and
  // the rest is measured on the screen; near the end of a surah it can come no nearer.
  useEffect(() => {
    if (!going.current) return;
    const land = () => {
      going.current = false;
      setLanded(true);
      // The rows further up are still there for a moment: with their buttons they would use up the memory after all.
      setBareTo((to) => Math.min(to, Math.max(0, first - NEAR_ROWS)));
    };
    let before: number | null = null;
    let stuck = 0;
    const step = setInterval(() => {
      if (!going.current) return clearInterval(step);
      const away = toStart();
      if (away === null) return;
      stuck = before !== null && Math.abs(before - away) < 1 ? stuck + 1 : 0;
      // Tries that change nothing are normal until the phone has drawn that many rows.
      if (Math.abs(away) < 2 || stuck > 6 + first) {
        land();
        return;
      }
      before = away;
      list.current?.scrollToOffset({ offset: offset.current + away, animated: false });
    }, STEP_MS);
    const limit = setTimeout(land, LAND_MS);
    return () => {
      clearInterval(step);
      clearTimeout(limit);
    };
  }, [toStart, first]);

  useEffect(() => {
    if (!landed) return;
    const dropped = setTimeout(() => setBareTo(0), DROP_MS);
    return () => clearTimeout(dropped);
  }, [landed]);

  /** Where a row stands on the screen; null while it is not drawn. */
  const topOf = useCallback((key: string): number | null => {
    let y: number | null = null;
    texts.current.get(key)?.measureInWindow((_x, top, _w, height) => {
      if (height > 0) y = top;
    });
    return y;
  }, []);

  // A transliteration that comes after the text goes into the rows that are there, once the view has come to its place. To lay
  // a long surah out a second time can use up a small phone's memory.
  useEffect(() => {
    if (!landed || arrived === translit) return;
    const soon = setTimeout(() => {
      let top = -Infinity;
      box.current?.measureInWindow((_x, y) => (top = y));
      const rows = visible.current.flatMap(({ key }) => {
        const y = topOf(key);
        return y === null ? [] : [{ key, y }];
      });
      // The first āyah that begins on the screen; else the one that fills it.
      holding.current = rows.find((r) => r.y >= top - 1) ?? rows[rows.length - 1] ?? null;
      setTranslit(arrived);
    }, STEP_MS);
    return () => clearTimeout(soon);
  }, [landed, arrived, translit, topOf]);
  useEffect(() => {
    if (!holding.current) return;
    const step = setInterval(() => {
      const row = holding.current;
      const y = row && topOf(row.key);
      if (!row || y === null || Math.abs(y - row.y) < 1) return;
      ownMove.current = Date.now() + OWN_MOVE_MS;
      list.current?.scrollToOffset({ offset: offset.current + y - row.y, animated: false });
    }, STEP_MS);
    const done = setTimeout(() => {
      clearInterval(step);
      holding.current = null;
    }, HOLD_MS);
    return () => {
      clearInterval(step);
      clearTimeout(done);
      holding.current = null;
    };
  }, [translit, topOf]);

  const onLines = useCallback(
    (key: string, placed: PlacedLine[] | null, ayahs: PlacedAyah[] | null) => {
      lines.current.set(key, placed);
      spans.current.set(key, ayahs);
    },
    []
  );

  /** The āyāt on screen, top to bottom, and how tall the screen is; null before the text is drawn. */
  const look = useCallback(() => {
    let found: { height: number; ayat: SeenAyah[]; end: boolean } | null = null;
    box.current?.measureInWindow((_x, top, _w, height) => {
      if (height <= 0) return;
      const ayat: SeenAyah[] = [];
      for (const b of visible.current) {
        texts.current.get(b.key)?.measureInWindow((_bx, y, _bw, tall) => {
          if (tall <= 0) return;
          const rows = b.to > b.from ? spans.current.get(b.key) : null;
          for (let ayah = b.from; ayah <= b.to; ayah++) {
            const at = rows?.[ayah - b.from] ?? { top: 0, bottom: tall };
            const bottom = y - top + at.bottom;
            if (bottom <= 0 || y - top + at.top >= height) continue;
            const spot = { surah: b.surah, ayah };
            ayat.push({ i: ayahIndex(b.surah, ayah), words: wordsOf(spot), bottom });
          }
        });
      }
      const last = visible.current[visible.current.length - 1];
      const end =
        last === blocks[blocks.length - 1] &&
        contentHeight.current - offset.current - height < END_PX;
      found = { height, ayat, end };
    });
    return found as { height: number; ayat: SeenAyah[]; end: boolean } | null;
  }, [blocks]);

  useEffect(() => {
    if (paused || !landed) return;
    let last = Date.now();
    const ticking = setInterval(() => {
      const now = Date.now();
      const sec = Math.min(MAX_TICK_SEC, (now - last) / 1000);
      last = now;
      if (!count.isInFront() || holding.current) return;
      const on = look();
      if (!on) return;
      count.setWordsShown(on.ayat.reduce((n, a) => n + a.words, 0));
      const done = counter.tick(sec, on.ayat, on.height * READING_LINE, on.end);
      if (done.length) onRead(done.map(ayahAt));
    }, TICK_MS);
    return () => clearInterval(ticking);
  }, [paused, landed, look, counter, count, onRead]);
  useEffect(() => () => count.setWordsShown(0), [count]);

  /** On to the next surah, or done: what was on screen long enough counts (web). */
  const settle = () => onRead(counter.settle().map(ayahAt));

  /** The āyah at the reading line. */
  const findPlace = useCallback(() => {
    box.current?.measureInWindow((_x, top, _w, height) => {
      const line = top + height * READING_LINE;
      let at: AyahSpot | null = null;
      for (const b of visible.current) {
        texts.current.get(b.key)?.measureInWindow((_bx, y) => {
          if (y > line && at) return;
          const placed = lines.current.get(b.key);
          const on = placed?.filter((l) => y + l.y <= line).pop();
          at = { surah: b.surah, ayah: on?.ayah ?? b.from };
        });
      }
      if (at) onPlace(at);
    });
  }, [onPlace]);

  // ── The text follows the recitation (web `ReaderScrollView`) ──
  const reduceMotion = useReduceMotion();
  const { reciting, onRecite } = recitation;
  /** Scrolled away from the āyah being recited: which way back. */
  const [away, setAway] = useState<'up' | 'down' | null>(null);
  const following = useRef({ reciting, away, barHeight });
  useEffect(() => {
    following.current = { reciting, away, barHeight };
  });

  /** Where an āyah is on the screen, and how much of the screen is free; null while it is not drawn. */
  const whereIs = useCallback(({ surah, ayah }: AyahSpot) => {
    const block = visible.current.find((b) => b.surah === surah && b.from <= ayah && ayah <= b.to);
    const row = block && texts.current.get(block.key);
    if (!block || !row) return null;
    let found: { top: number; bottom: number; height: number } | null = null;
    box.current?.measureInWindow((_x, top, _w, height) => {
      row.measureInWindow((_rx, y, _rw, tall) => {
        if (tall <= 0) return;
        const at = (block.to > block.from
          ? spans.current.get(block.key)?.[ayah - block.from]
          : null) ?? { top: 0, bottom: tall };
        found = {
          top: y - top + at.top,
          bottom: y - top + at.bottom,
          height: height - following.current.barHeight,
        };
      });
    });
    return found as { top: number; bottom: number; height: number } | null;
  }, []);

  const goBackTo = useCallback(
    (spot: AyahSpot) => {
      held.current = false;
      ownMove.current = Date.now() + OWN_MOVE_MS;
      const at = whereIs(spot);
      if (at) {
        list.current?.scrollToOffset({
          offset: Math.max(0, offset.current + at.top - ABOVE_PX),
          animated: !reduceMotion,
        });
      } else {
        const index = blocks.findIndex((b) => b.surah === spot.surah && spot.ayah <= b.to);
        if (index >= 0)
          list.current?.scrollToIndex({ index, viewOffset: ABOVE_PX, animated: false });
      }
      onPlace({ surah: spot.surah, ayah: spot.ayah });
    },
    [blocks, onPlace, reduceMotion, whereIs]
  );

  // An āyah begins: it comes into sight, unless the reader has scrolled away to read elsewhere.
  const nowSurah = reciting?.surah;
  const nowAyah = reciting?.ayah;
  const asked = reciting?.asked;
  useEffect(() => {
    if (nowSurah === undefined || nowAyah === undefined || !landed) return;
    if (!asked && following.current.away) return;
    // After the bar has come up, whose height counts.
    const soon = setTimeout(() => {
      const at = whereIs({ surah: nowSurah, ayah: nowAyah });
      if (!at || at.top < 0 || at.bottom > at.height) goBackTo({ surah: nowSurah, ayah: nowAyah });
    }, STEP_MS);
    return () => clearTimeout(soon);
  }, [nowSurah, nowAyah, asked, landed, whereIs, goBackTo]);

  const lookAway = useCallback(() => {
    const { reciting: now } = following.current;
    if (!now) return;
    const at = whereIs(now);
    if (at && at.bottom > 0 && at.top < at.height) return setAway(null);
    const top = visible.current[0];
    const before = !!top && ayahIndex(now.surah, now.ayah) < ayahIndex(top.surah, top.from);
    setAway(at ? (at.top < 0 ? 'up' : 'down') : before ? 'up' : 'down');
  }, [whereIs]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
      if (going.current || holding.current || Date.now() < ownMove.current) return;
      count.touch();
      if (held.current) {
        // By the āyah itself: the offset also changes when rows above get their real height.
        const moved = start.ayah === 1 ? offset.current : toStart();
        if (moved !== null && Math.abs(moved) < HOLD_PX) return;
        held.current = false;
      }
      findPlace();
      lookAway();
    },
    [findPlace, lookAway, start, toStart, count]
  );

  // One function for the list's whole life: FlatList does not accept a new one.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Block }[] }) => {
    visible.current = viewableItems.map((v) => v.item);
  });

  const onPick = useCallback((surah: number, ayah: number) => {
    setPicked((p) => (p?.surah === surah && p.ayah === ayah ? null : { surah, ayah }));
  }, []);

  /** From the bar of a picked āyah. When it goes on by itself, the bar would stay behind on the āyah it began with. */
  const recitePicked = (surah: number, ayah: number) => {
    onRecite(surah, ayah);
    if (getAutoPlay()) setPicked(null);
  };

  const setText = useCallback((key: string, el: ViewInstance | null) => {
    if (el) texts.current.set(key, el);
    else texts.current.delete(key);
  }, []);

  const { float } = useElevation();
  return (
    <View ref={box} className="flex-1" collapsable={false}>
      <FlatList
        ref={list}
        data={blocks}
        keyExtractor={(b) => b.key}
        renderItem={({ item, index }) => (
          <Row
            block={item}
            page={page}
            size={size}
            meaningSize={meaningSize}
            editions={editions}
            next={index > 0}
            bare={index < bareTo}
            counted={!page && read.ayat.has(ayahIndex(item.surah, item.from))}
            picked={
              picked?.surah === item.surah && picked.ayah >= item.from && picked.ayah <= item.to
                ? picked.ayah
                : null
            }
            reciting={
              reciting?.surah === item.surah &&
              reciting.ayah >= item.from &&
              reciting.ayah <= item.to
                ? reciting.ayah
                : null
            }
            phase={
              !page && reciting?.surah === item.surah && reciting.ayah === item.from
                ? reciting.phase
                : null
            }
            onRecite={onRecite}
            onPick={onPick}
            saved={!page && marks.isSaved(item.surah, item.from)}
            noted={!page && marks.isNoted(item.surah, item.from)}
            onSave={marks.save}
            onNote={onNote}
            onTafsir={onTafsir}
            onShare={onShare}
            translit={page ? undefined : translit?.[item.from - 1]}
            dua={!page && dua?.surah === item.surah && dua.to === item.from ? dua : undefined}
            onLines={onLines}
            setText={setText}
          />
        )}
        style={{ opacity: landed ? 1 : 0 }}
        initialNumToRender={landed ? batch : first + batch}
        maxToRenderPerBatch={page && !perAyah ? 2 : 8}
        windowSize={page && !perAyah ? 7 : 11}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABLE}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          holding.current = null;
          ownMove.current = 0;
        }}
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })
        }
        onContentSizeChange={(_w, h) => {
          contentHeight.current = h;
        }}
        scrollEventThrottle={100}
        onScrollEndDrag={onScroll}
        onMomentumScrollEnd={onScroll}
        ListFooterComponent={
          <SurahEnd
            surah={last}
            alone={!page}
            inOrder={inOrder}
            whole={read.whole.has(last)}
            editions={page ? NONE : editions}
            translit={!page && !!translit}
            onSurah={(surah) => {
              if (surah > last) settle();
              onSurah(surah);
            }}
            onFinish={() => {
              settle();
              onFinish();
            }}
          />
        }
        // The system bar and the bar of a picked āyah must not cover the last lines.
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, picked || reciting ? barHeight : 0),
        }}
        testID="reader-list"
      />
      {reciting && away ? (
        <View
          className="absolute inset-x-0 flex-row justify-center"
          style={{ bottom: barHeight + 12 }}
          pointerEvents="box-none"
        >
          <Button
            icon={away === 'up' ? 'chevron-up' : 'chevron-down'}
            label={t('quranReader.backToAyah', { n: digits(reciting.ayah, lang) })}
            onPress={() => {
              setAway(null);
              goBackTo(reciting);
            }}
            testID="back-to-ayah"
          />
        </View>
      ) : null}
      {picked || reciting ? (
        <View
          className="absolute inset-x-0 bottom-0 rounded-t-card border border-b-0 border-border bg-deep px-4 pt-1"
          style={[{ paddingBottom: insets.bottom + 8 }, float]}
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
          testID="picked-bar"
        >
          {reciting ? <RecitationBar reciting={reciting} recitation={recitation} /> : null}
          {picked ? (
            <>
              <View className="flex-row items-center gap-3">
                <Text weight="bold" className="flex-1" accessibilityLiveRegion="polite">
                  {`${nameOf(picked.surah, lang)} · ${digits(picked.ayah, lang)}`}
                </Text>
                <IconButton
                  icon="close"
                  label={t('app.closeSheet')}
                  onPress={() => setPicked(null)}
                />
              </View>
              <AyahActions
                row
                surah={picked.surah}
                ayah={picked.ayah}
                saved={marks.isSaved(picked.surah, picked.ayah)}
                noted={marks.isNoted(picked.surah, picked.ayah)}
                onSave={marks.save}
                onNote={onNote}
                onTafsir={onTafsir}
                onShare={onShare}
                reciting={
                  reciting?.surah === picked.surah && reciting.ayah === picked.ayah
                    ? reciting.phase
                    : null
                }
                onRecite={recitePicked}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const Row = memo(function Row({
  block,
  page,
  size,
  meaningSize,
  editions,
  next,
  bare,
  counted,
  picked,
  reciting,
  phase,
  onRecite,
  onPick,
  saved,
  noted,
  onSave,
  onNote,
  onTafsir,
  onShare,
  translit,
  dua,
  onLines,
  setText,
}: {
  block: Block;
  page: boolean;
  size: number;
  meaningSize: number;
  editions: readonly EditionKey[];
  /** Not the first surah on the page. */
  next: boolean;
  /** List: drawn only for its height, on the way to the āyah the view opens at. Its buttons are left out: those of a long
   *  surah's rows all at once can use up a small phone's memory. */
  bare: boolean;
  counted: boolean;
  picked: number | null;
  /** The āyah of this row being recited. */
  reciting: number | null;
  /** List: how that stands. */
  phase: RecitePhase | null;
  onRecite: (surah: number, ayah: number) => void;
  onPick: (surah: number, ayah: number) => void;
  saved: boolean;
  noted: boolean;
  onSave: (surah: number, ayah: number, saved: boolean) => void;
  onNote: (surah: number, ayah: number) => void;
  onTafsir: (surah: number, ayah: number) => void;
  onShare: (surah: number, ayah: number) => void;
  translit?: string;
  dua?: QuranDua;
  onLines: (key: string, placed: PlacedLine[] | null, ayahs: PlacedAyah[] | null) => void;
  setText: (key: string, el: ViewInstance | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const { key, surah, from, to } = block;
  const ayahs = loadSurah(surah).ayahs.slice(from - 1, to);
  const n = digits(from, i18n.language as Lang);
  return (
    <View>
      {from === 1 ? <SurahArch surah={surah} size={size} next={next} /> : null}
      <View
        ref={(el) => setText(key, el)}
        collapsable={false}
        className={page ? 'px-5' : `px-5 pb-1 pt-5 ${from > 1 ? 'border-t border-border' : ''}`}
      >
        {/* Beside the text, never behind it. */}
        {!page && reciting ? (
          <View
            pointerEvents="none"
            className="absolute bottom-3 start-1.5 top-3 w-1 rounded-full bg-emerald"
            testID="reciting-bar"
          />
        ) : null}
        {page ? (
          <PageText
            ayahs={ayahs}
            surah={surah}
            from={from}
            size={size}
            picked={picked}
            reciting={reciting}
            onPick={onPick}
            onTextLayout={({ nativeEvent: { lines } }) =>
              onLines(key, placeLines(ayahs, from, lines), placeAyahs(ayahs, from, lines))
            }
          />
        ) : (
          <>
            <ArabicText size={size} accessibilityLabel={`${ayahs[0]} ${n}`}>
              <AyahWords text={ayahs[0] ?? ''} n={from} counted={counted} />
            </ArabicText>
            <View className="mt-2 gap-2">
              <TranslitLine text={translit} />
              <AyahMeaning surah={surah} ayah={from} editions={editions} size={meaningSize} />
            </View>
            {bare ? (
              // As tall as the buttons, so nothing moves when they come.
              <View className="h-tap" testID={`bare-${surah}:${from}`} />
            ) : (
              <View className="-ms-3 flex-row items-center">
                <AyahActions
                  surah={surah}
                  ayah={from}
                  saved={saved}
                  noted={noted}
                  onSave={onSave}
                  onNote={onNote}
                  onTafsir={onTafsir}
                  onShare={onShare}
                  reciting={phase}
                  onRecite={onRecite}
                />
                {counted ? (
                  <View
                    accessible
                    accessibilityLabel={`${t('quranReader.counted')}, ${t('quranReader.ayahN', { n })}`}
                    testID={`counted-${surah}:${from}`}
                  >
                    <Icon name="check" size={16} color="emerald" />
                  </View>
                ) : null}
              </View>
            )}
            {dua ? (
              <View className="pb-4 pt-1">
                <DuaStory dua={dua} />
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
});
