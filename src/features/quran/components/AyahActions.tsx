import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Save, note and copy: the same three in the same order in every view (web `AyahActions`). `row` has words under the icons
 *  (one āyah, and the bar of a picked āyah); without it they are the quiet icons under an āyah of the list. */
export function AyahActions({
  surah,
  ayah,
  row = false,
  saved,
  noted,
  onSave,
  onNote,
  onCopy,
}: {
  surah: number;
  ayah: number;
  row?: boolean;
  saved: boolean;
  noted: boolean;
  onSave: (surah: number, ayah: number, saved: boolean) => void;
  onNote: (surah: number, ayah: number) => void;
  onCopy: (surah: number, ayah: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const of = t('quranReader.ayahN', { n: digits(ayah, i18n.language as Lang) });
  const actions: {
    id: string;
    icon: IconName;
    word: string;
    label: string;
    on?: boolean;
    act: () => void;
  }[] = [
    {
      id: 'save',
      icon: saved ? 'bookmark-solid' : 'bookmark',
      word: t(saved ? 'quranReader.savedWord' : 'quranReader.save'),
      label: t(saved ? 'quranReader.removeBookmark' : 'quranReader.bookmarkAyah'),
      on: saved,
      act: () => onSave(surah, ayah, !saved),
    },
    {
      id: 'note',
      icon: noted ? 'pencil-solid' : 'pencil',
      word: t('quranNotes.button'),
      label: t(noted ? 'quranNotes.openNote' : 'quranNotes.writeNote'),
      on: noted,
      act: () => onNote(surah, ayah),
    },
    {
      id: 'copy',
      icon: 'clipboard',
      word: t('shareAyah.copy'),
      label: t('shareAyah.copy'),
      act: () => onCopy(surah, ayah),
    },
  ];
  return (
    <View className={row ? 'flex-row gap-1 self-stretch' : 'flex-row'}>
      {actions.map((a) =>
        row ? (
          <PressableScale
            key={a.id}
            containerClassName="flex-1"
            className="min-h-[52px] items-center justify-center gap-1 rounded-control px-1 py-1"
            onPress={a.act}
            accessibilityRole="button"
            accessibilityLabel={`${a.label}, ${of}`}
            testID={`${a.id}-row`}
          >
            <Icon name={a.icon} size={22} color={a.on ? 'gold' : 'ink'} />
            <Text
              tight
              variant="caption"
              weight="semibold"
              tone={a.on ? 'gold' : 'muted'}
              className="text-center"
            >
              {a.word}
            </Text>
          </PressableScale>
        ) : (
          <IconButton
            key={a.id}
            plain
            icon={a.icon}
            color={a.on ? 'gold' : undefined}
            label={`${a.label}, ${of}`}
            onPress={a.act}
            testID={`${a.id}-${surah}:${ayah}`}
          />
        )
      )}
    </View>
  );
}
