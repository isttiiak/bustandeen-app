import { useTranslation } from 'react-i18next';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorName } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { RecitePhase } from '../logic/ayahRecitation';

/** Recite, save, note, tafsir and share: the same in the same order in every view (web `AyahActions`). `row` has words under the icons
 *  (one āyah, and the bar of a picked āyah); without it they are the quiet icons under an āyah of the list. */
export function AyahActions({
  surah,
  ayah,
  row = false,
  saved,
  noted,
  onSave,
  onNote,
  onTafsir,
  onShare,
  reciting = null,
  onRecite,
}: {
  surah: number;
  ayah: number;
  row?: boolean;
  saved: boolean;
  noted: boolean;
  onSave: (surah: number, ayah: number, saved: boolean) => void;
  onNote: (surah: number, ayah: number) => void;
  onTafsir: (surah: number, ayah: number) => void;
  onShare: (surah: number, ayah: number) => void;
  /** This āyah is being recited. */
  reciting?: RecitePhase | null;
  /** Left out where nothing is recited. */
  onRecite?: (surah: number, ayah: number) => void;
}) {
  const theme = useTheme();
  // The words no longer fit side by side.
  const large = useWindowDimensions().fontScale > 1.3;
  const { t, i18n } = useTranslation();
  const of = t('quranReader.ayahN', { n: digits(ayah, i18n.language as Lang) });
  const actions: {
    id: string;
    icon: IconName;
    word: string;
    label: string;
    /** Something that is on. */
    tone?: Extract<ColorName, 'gold' | 'emerald'>;
    busy?: boolean;
    act: () => void;
  }[] = [
    ...(onRecite
      ? [
          {
            id: 'recite',
            icon: reciting ? ('stop' as const) : ('play' as const),
            word: t(reciting ? 'quranReader.stop' : 'quranReader.recite'),
            label: t(reciting ? 'quranReader.stopRecitation' : 'quranReader.reciteAyah'),
            tone: reciting ? ('emerald' as const) : undefined,
            busy: reciting === 'loading',
            act: () => onRecite(surah, ayah),
          },
        ]
      : []),
    {
      id: 'save',
      icon: saved ? 'bookmark-solid' : 'bookmark',
      word: t(saved ? 'quranReader.savedWord' : 'quranReader.save'),
      label: t(saved ? 'quranReader.removeBookmark' : 'quranReader.bookmarkAyah'),
      tone: saved ? 'gold' : undefined,
      act: () => onSave(surah, ayah, !saved),
    },
    {
      id: 'note',
      icon: noted ? 'pencil-solid' : 'pencil',
      word: t('quranNotes.button'),
      label: t(noted ? 'quranNotes.openNote' : 'quranNotes.writeNote'),
      tone: noted ? 'gold' : undefined,
      act: () => onNote(surah, ayah),
    },
    {
      id: 'tafsir',
      icon: 'book',
      word: t('app.quranTexts.tafsir.title'),
      label: t('app.quranTexts.tafsir.read'),
      act: () => onTafsir(surah, ayah),
    },
    {
      id: 'share',
      icon: 'share',
      word: t('app.quranShare.word'),
      label: t('app.quranShare.label'),
      act: () => onShare(surah, ayah),
    },
  ];
  return (
    <View className={row ? `flex-row self-stretch ${large ? 'flex-wrap' : ''}` : 'flex-row'}>
      {actions.map((a) =>
        row ? (
          <PressableScale
            key={a.id}
            containerClassName={large ? 'basis-1/3' : 'flex-1'}
            className="min-h-[52px] items-center justify-center gap-1 rounded-control py-1"
            onPress={a.act}
            accessibilityRole="button"
            accessibilityLabel={`${a.label}, ${of}`}
            testID={`${a.id}-row`}
          >
            {a.busy ? (
              // As tall as the icon, so nothing moves.
              <ActivityIndicator size={22} color={theme.color('emerald')} />
            ) : (
              <Icon name={a.icon} size={22} color={a.tone ?? 'ink'} />
            )}
            <Text
              tight
              // The whole column: a word that does not fit breaks in its middle.
              fullWidth
              variant="caption"
              weight="semibold"
              tone={a.tone ?? 'muted'}
              className="self-stretch text-center"
            >
              {a.word}
            </Text>
          </PressableScale>
        ) : (
          <IconButton
            key={a.id}
            plain
            icon={a.icon}
            color={a.tone}
            label={`${a.label}, ${of}`}
            onPress={a.act}
            testID={`${a.id}-${surah}:${ayah}`}
          />
        )
      )}
    </View>
  );
}
