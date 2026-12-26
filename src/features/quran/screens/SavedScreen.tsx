import { useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { QuranDua } from '@/content/quran/special';
import { getSurah, loadSurah, type AyahSpot } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { useCacheOwner } from '@/lib/query';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/Inputs';
import { EmptyState } from '@/ui/Layout';
import { Dialog } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ArabicText } from '../components/ArabicText';
import { NoteSheet, PrivateLine } from '../components/NoteSheet';
import { useAyahMarks, useDroppedNotice } from '../hooks/useAyahMarks';
import { useQuranNotes } from '../hooks/useQuranNotes';
import { useQuranSummary } from '../hooks/useQuranSummary';
import { useWritingTime } from '../hooks/useReadingCount';
import { useSavedDuas } from '../hooks/useSavedDuas';
import { nameOf } from '../logic/names';
import { ayahRef, startOf } from '../logic/passage';
import { onScreen } from '../logic/readerText';
import { bySurah, type SavedSurah } from '../logic/saved';
import type { QuranBookmark, QuranNote } from '../types';
import type { OpenAt } from './SurahListScreen';

interface SavedProps {
  onBack: () => void;
  onOpen: (at: OpenAt) => void;
  onBrowse: () => void;
  /** The list of duas to save from. */
  onDuas: () => void;
}

/** What the person saved: āyāt by surah, their own notes, and duas from the Quran (web `pages/QuranBookmarks.tsx`). */
export function SavedScreen({ onBack, onOpen, onBrowse, onDuas }: SavedProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [tab, setTab] = useState<'ayat' | 'notes' | 'duas'>('ayat');
  const saved = useQuranSummary().data?.bookmarks.length ?? 0;
  const notes = useQuranNotes().data?.length ?? 0;
  const duas = useSavedDuas().duas.length;
  useDroppedNotice();
  const label = (word: string, n: number) => (n > 0 ? `${word} · ${digits(n, lang)}` : word);

  return (
    <Screen edges={['top', 'left', 'right']} testID="quran-saved">
      <View className="gap-3 pb-3 pt-2">
        <View className="flex-row items-center gap-2">
          <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
          <Text variant="h1" className="flex-1">
            {t('quranBookmarks.title')}
          </Text>
        </View>
        <Segmented
          options={[
            { value: 'ayat', label: label(t('quranBookmarks.tabAyat'), saved) },
            { value: 'notes', label: label(t('quranNotes.tab'), notes) },
            { value: 'duas', label: label(t('quranBookmarks.tabDuas'), duas) },
          ]}
          value={tab}
          onChange={setTab}
          testID="saved-tabs"
        />
      </View>
      {tab === 'ayat' ? (
        <SavedAyat onOpen={onOpen} onBrowse={onBrowse} />
      ) : tab === 'notes' ? (
        <SavedNotes onOpen={onOpen} onBrowse={onBrowse} />
      ) : (
        <SavedDuas onOpen={onOpen} onBrowse={onDuas} />
      )}
    </Screen>
  );
}

type ListProps = Pick<SavedProps, 'onOpen' | 'onBrowse'>;

const Loading = () => (
  <View className="gap-3">
    <Skeleton height={64} radius={20} />
    <Skeleton height={64} radius={20} />
  </View>
);

function Failed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="items-center gap-3 py-8" testID="saved-failed">
      <Text tone="muted" fullWidth className="text-center" accessibilityRole="alert">
        {t('salatTracker.needsConnection')}
      </Text>
      <Button variant="secondary" label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

const NOTHING = {
  ayat: {
    icon: 'bookmark',
    title: 'quranBookmarks.noAyatYet',
    hint: 'quranBookmarks.noAyatHint',
    go: 'quranBookmarks.startReading',
  },
  notes: {
    icon: 'pencil',
    title: 'quranNotes.empty',
    hint: 'quranNotes.emptyHint',
    go: 'quranBookmarks.startReading',
  },
  duas: {
    icon: 'dua',
    title: 'quranBookmarks.noDuasYet',
    hint: 'app.quranSpecial.noneHint',
    go: 'quranBookmarks.browseDuas',
  },
} as const;

function Nothing({ of, onBrowse }: { of: keyof typeof NOTHING; onBrowse: () => void }) {
  const { t } = useTranslation();
  const { icon, title, hint, go } = NOTHING[of];
  return (
    <View className="items-center" testID="saved-empty">
      <EmptyState icon={icon} title={t(title)} message={t(hint)} />
      <View>
        <Button label={t(go)} onPress={onBrowse} testID="saved-browse" />
      </View>
    </View>
  );
}

type Line = { group: SavedSurah } | { at: QuranBookmark };

function SavedAyat({ onOpen, onBrowse }: ListProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const signedIn = useCacheOwner() !== null;
  const { data, isError, refetch } = useQuranSummary();
  const { save } = useAyahMarks();
  const [open, setOpen] = useState<number | null>(null);
  const [removing, setRemoving] = useState<QuranBookmark | null>(null);
  const bookmarks = data?.bookmarks;
  const lines = useMemo(
    () =>
      bySurah(bookmarks ?? []).flatMap((group): Line[] => [
        { group },
        ...(group.surah === open
          ? group.ayahs.map((ayah) => ({ at: { surah: group.surah, ayah } }))
          : []),
      ]),
    [bookmarks, open]
  );
  if (signedIn && !data) return isError ? <Failed onRetry={() => void refetch()} /> : <Loading />;
  if (!lines.length) return <Nothing of="ayat" onBrowse={onBrowse} />;

  return (
    <>
      <FlatList
        data={lines}
        keyExtractor={(l) => ('group' in l ? `s${l.group.surah}` : `${l.at.surah}:${l.at.ayah}`)}
        renderItem={({ item }) =>
          'group' in item ? (
            <SurahHead
              group={item.group}
              open={item.group.surah === open}
              onPress={() => setOpen((s) => (s === item.group.surah ? null : item.group.surah))}
            />
          ) : (
            <SavedAyah at={item.at} onOpen={onOpen} onRemove={setRemoving} />
          )
        }
        contentContainerStyle={{ gap: 8, paddingBottom: insets.bottom + 16 }}
      />
      <Dialog
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('quranBookmarks.removeAyahTitle')}
        message={
          removing
            ? t('quranBookmarks.removeAyahMsg', {
                surah: nameOf(removing.surah, lang),
                ayah: digits(removing.ayah, lang),
              })
            : undefined
        }
        actions={[
          { label: t('common.cancel'), onPress: () => setRemoving(null) },
          {
            label: t('quranBookmarks.yesRemove'),
            variant: 'danger',
            onPress: () => {
              if (removing) save(removing.surah, removing.ayah, false);
              setRemoving(null);
            },
            testID: 'saved-remove-sure',
          },
        ]}
      />
    </>
  );
}

function SurahHead({
  group: { surah, ayahs },
  open,
  onPress,
}: {
  group: SavedSurah;
  open: boolean;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const count = t('quranBookmarks.savedCount', { n: digits(ayahs.length, lang) });
  const name = `${digits(surah, lang)}. ${nameOf(surah, lang)}`;
  return (
    <Card
      className="min-h-tap flex-row items-center gap-3 px-4 py-3"
      onPress={onPress}
      accessibilityLabel={`${name}, ${count}`}
      accessibilityState={{ expanded: open }}
      testID={`saved-surah-${surah}`}
    >
      <View className="flex-1">
        <Text weight="bold">{name}</Text>
        <Text variant="small" tone="muted">
          {count}
        </Text>
      </View>
      <ArabicText size={20} line={1.8}>
        {getSurah(surah)?.arabic}
      </ArabicText>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} />
    </Card>
  );
}

function SavedAyah({
  at,
  onOpen,
  onRemove,
}: {
  at: QuranBookmark;
  onOpen: (at: AyahSpot) => void;
  onRemove: (at: QuranBookmark) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { surah, ayah } = at;
  const text = loadSurah(surah).ayahs[ayah - 1] ?? '';
  const no = t('quranBookmarks.ayahNo', { n: digits(ayah, lang) });
  return (
    <View className="ms-3 rounded-control border border-border bg-surface/50 px-3 pt-3">
      <PressableScale
        onPress={() => onOpen(at)}
        accessibilityRole="button"
        accessibilityLabel={`${no.replace(' →', '')}, ${text}`}
        className="gap-1"
        testID={`saved-${surah}:${ayah}`}
      >
        <Text variant="caption" weight="bold" tone="emerald" fullWidth>
          {no}
        </Text>
        <ArabicText size={22} line={2} numberOfLines={2}>
          {onScreen(text)}
        </ArabicText>
      </PressableScale>
      <View className="flex-row justify-end">
        <Button
          variant="quiet"
          icon="trash"
          label={t('quranBookmarks.remove')}
          accessibilityLabel={`${t('quranBookmarks.remove')}, ${t('quranBookmarks.removeBookmarkAria', { ref: digits(`${surah}:${ayah}`, lang) })}`}
          onPress={() => onRemove(at)}
          testID={`saved-remove-${surah}:${ayah}`}
        />
      </View>
    </View>
  );
}

function SavedNotes({ onOpen, onBrowse }: ListProps) {
  const insets = useSafeAreaInsets();
  const signedIn = useCacheOwner() !== null;
  const { data, isError, refetch } = useQuranNotes();
  const [editing, setEditing] = useState<AyahSpot | null>(null);
  const time = useWritingTime(editing);

  let body: ReactElement;
  if (signedIn && !data) {
    body = isError ? <Failed onRetry={() => void refetch()} /> : <Loading />;
  } else if (!data?.length) {
    body = <Nothing of="notes" onBrowse={onBrowse} />;
  } else {
    body = (
      <FlatList
        data={data}
        keyExtractor={(n) => `${n.surah}:${n.ayah}`}
        renderItem={({ item }) => <NoteCard note={item} onOpen={onOpen} onEdit={setEditing} />}
        initialNumToRender={5}
        ListHeaderComponent={
          <View className="flex-row px-1">
            <PrivateLine />
          </View>
        }
        contentContainerStyle={{ gap: 12, paddingBottom: insets.bottom + 16 }}
      />
    );
  }
  return (
    <>
      {body}
      {editing ? (
        <NoteSheet spot={editing} onType={time.touch} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}

function NoteCard({
  note,
  onOpen,
  onEdit,
}: {
  note: QuranNote;
  onOpen: (at: AyahSpot) => void;
  onEdit: (at: AyahSpot) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { surah, ayah } = note;
  const ref = digits(`${surah}:${ayah}`, lang);
  const at = { surah, ayah };
  return (
    <Card className="gap-2 px-4 pb-1 pt-4" testID={`note-${surah}:${ayah}`}>
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text weight="bold">{`${nameOf(surah, lang)} ${ref}`}</Text>
        <Text variant="caption" tone="muted">
          {new Date(note.writtenAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </Text>
      </View>
      <ArabicText size={22} line={2} numberOfLines={4}>
        {onScreen(loadSurah(surah).ayahs[ayah - 1] ?? '')}
      </ArabicText>
      <View className="gap-2 border-t border-border pt-3">
        {note.refused ? (
          <Text variant="small" tone="danger">
            {t(note.refused === 'full' ? 'app.quran.notesFull' : 'app.quran.noteKept')}
          </Text>
        ) : null}
        <Text tone={note.unreadable ? 'muted' : 'ink'}>
          {note.unreadable ? t('quranNotes.unreadable') : note.text}
        </Text>
      </View>
      <View className="flex-row flex-wrap justify-end">
        <Button
          variant="quiet"
          icon="book"
          label={t('quranNotes.openAyah')}
          accessibilityLabel={`${t('quranNotes.openAyah')}, ${ref}`}
          onPress={() => onOpen(at)}
          testID={`note-open-${surah}:${ayah}`}
        />
        <Button
          variant="quiet"
          icon="pencil"
          label={t('quranNotes.edit')}
          accessibilityLabel={`${t('quranNotes.edit')}, ${ref}`}
          onPress={() => onEdit(at)}
          testID={`note-edit-${surah}:${ayah}`}
        />
      </View>
    </Card>
  );
}

function SavedDuas({ onOpen, onBrowse }: ListProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const { duas, unknown, isError, refetch, save } = useSavedDuas();
  const [removing, setRemoving] = useState<QuranDua | null>(null);
  if (unknown) return isError ? <Failed onRetry={() => void refetch()} /> : <Loading />;
  if (!duas.length) return <Nothing of="duas" onBrowse={onBrowse} />;

  return (
    <>
      <FlatList
        data={duas}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => <SavedDua dua={item} onOpen={onOpen} onRemove={setRemoving} />}
        contentContainerStyle={{ gap: 8, paddingBottom: insets.bottom + 16 }}
      />
      <Dialog
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('quranBookmarks.removeDuaTitle')}
        message={
          removing ? `${removing.title[lang]}\n${t('app.quranSpecial.removeMsg')}` : undefined
        }
        actions={[
          { label: t('common.cancel'), onPress: () => setRemoving(null) },
          {
            label: t('quranBookmarks.yesRemove'),
            variant: 'danger',
            onPress: () => {
              if (removing) save(removing.id, false);
              setRemoving(null);
            },
            testID: 'saved-dua-remove-sure',
          },
        ]}
      />
    </>
  );
}

function SavedDua({
  dua,
  onOpen,
  onRemove,
}: {
  dua: QuranDua;
  onOpen: (at: OpenAt) => void;
  onRemove: (dua: QuranDua) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const title = dua.title[lang];
  const place = translateReference(`Quran ${ayahRef(dua, 'en')}`, lang);
  return (
    <Card className="px-4 pt-3" testID={`saved-${dua.id}`}>
      <PressableScale
        onPress={() => onOpen({ ...startOf(dua), dua: dua.id })}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${place}`}
        className="min-h-tap flex-row items-center gap-3"
        testID={`saved-open-${dua.id}`}
      >
        <Icon name="dua" size={26} color="gold" />
        <View className="flex-1">
          <Text weight="bold">{title}</Text>
          <Text variant="caption" tone="gold">
            {place}
          </Text>
        </View>
      </PressableScale>
      <View className="flex-row justify-end">
        <Button
          variant="quiet"
          icon="trash"
          label={t('quranBookmarks.remove')}
          accessibilityLabel={`${t('quranBookmarks.remove')}, ${title}`}
          onPress={() => onRemove(dua)}
          testID={`saved-remove-${dua.id}`}
        />
      </View>
    </Card>
  );
}
