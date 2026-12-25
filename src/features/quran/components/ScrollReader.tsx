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

import { loadSurah, type AyahSpot } from '@/content/quran/text';
import type { EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { useCopyAyah } from '../hooks/useCopyAyah';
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
import { SurahArch } from './SurahArch';
import { SurahEnd } from './SurahEnd';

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
  const copy = useCopyAyah();
  const page = view === 'page';
  // Where it was opened, for as long as it lives: the screen's place moves on with the reading, and the rows must not.
  const [start] = useState(openedAt);
  // Page goes on to the end of the Quran. A row is only its numbers; its text is read when it is drawn.
  const last = page ? 114 : start.surah;
  const [picked, setPicked] = useState<AyahSpot | null>(null);
  const [barHeight, setBarHeight] = useState(0);
  const [landed, setLanded] = useState(start.ayah === 1);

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
      if (!count.isInFront()) return;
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

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
      if (going.current) return;
      count.touch();
      if (held.current) {
        // By the āyah itself: the offset also changes when rows above get their real height.
        const moved = start.ayah === 1 ? offset.current : toStart();
        if (moved !== null && Math.abs(moved) < HOLD_PX) return;
        held.current = false;
      }
      findPlace();
    },
    [findPlace, start, toStart, count]
  );

  // One function for the list's whole life: FlatList does not accept a new one.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Block }[] }) => {
    visible.current = viewableItems.map((v) => v.item);
  });

  const onPick = useCallback((surah: number, ayah: number) => {
    setPicked((p) => (p?.surah === surah && p.ayah === ayah ? null : { surah, ayah }));
  }, []);

  const setText = useCallback((key: string, el: ViewInstance | null) => {
    if (el) texts.current.set(key, el);
    else texts.current.delete(key);
  }, []);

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
            counted={!page && read.ayat.has(ayahIndex(item.surah, item.from))}
            picked={
              picked?.surah === item.surah && picked.ayah >= item.from && picked.ayah <= item.to
                ? picked.ayah
                : null
            }
            onPick={onPick}
            saved={!page && marks.isSaved(item.surah, item.from)}
            noted={!page && marks.isNoted(item.surah, item.from)}
            onSave={marks.save}
            onNote={onNote}
            onCopy={copy}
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
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, picked ? barHeight : 0) }}
        testID="reader-list"
      />
      {picked ? (
        <View
          className="absolute inset-x-0 bottom-0 rounded-t-card border border-b-0 border-border bg-deep px-4 pt-1"
          style={{ paddingBottom: insets.bottom + 8 }}
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
          testID="picked-bar"
        >
          <View className="flex-row items-center gap-3">
            <Text weight="bold" className="flex-1" accessibilityLiveRegion="polite">
              {`${nameOf(picked.surah, lang)} · ${digits(picked.ayah, lang)}`}
            </Text>
            <IconButton icon="close" label={t('app.closeSheet')} onPress={() => setPicked(null)} />
          </View>
          <AyahActions
            row
            surah={picked.surah}
            ayah={picked.ayah}
            saved={marks.isSaved(picked.surah, picked.ayah)}
            noted={marks.isNoted(picked.surah, picked.ayah)}
            onSave={marks.save}
            onNote={onNote}
            onCopy={copy}
          />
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
  counted,
  picked,
  onPick,
  saved,
  noted,
  onSave,
  onNote,
  onCopy,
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
  counted: boolean;
  picked: number | null;
  onPick: (surah: number, ayah: number) => void;
  saved: boolean;
  noted: boolean;
  onSave: (surah: number, ayah: number, saved: boolean) => void;
  onNote: (surah: number, ayah: number) => void;
  onCopy: (surah: number, ayah: number) => void;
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
        className={page ? 'px-5' : `px-5 pb-1 pt-5 ${from > 1 ? 'border-t border-border/60' : ''}`}
      >
        {page ? (
          <PageText
            ayahs={ayahs}
            surah={surah}
            from={from}
            size={size}
            picked={picked}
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
            <View className="mt-2">
              <AyahMeaning surah={surah} ayah={from} editions={editions} size={meaningSize} />
            </View>
            <View className="-ms-3 flex-row items-center">
              <AyahActions
                surah={surah}
                ayah={from}
                saved={saved}
                noted={noted}
                onSave={onSave}
                onNote={onNote}
                onCopy={onCopy}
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
          </>
        )}
      </View>
    </View>
  );
});
