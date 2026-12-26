import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import {
  AYAH_BUNDLES,
  QURAN_DUAS,
  SPECIAL_SURAHS,
  type QuranDua,
  type SpecialRef,
} from '@/content/quran/special';
import { getSurah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ArabicText } from '../components/ArabicText';
import { useDroppedNotice } from '../hooks/useAyahMarks';
import { useSavedDuas } from '../hooks/useSavedDuas';
import { nameOf } from '../logic/names';
import { ayahRef, startOf } from '../logic/passage';
import type { OpenAt } from './SurahListScreen';

const PARTS = ['surahs', 'ayat', 'duas'] as const;
type Part = (typeof PARTS)[number];

/** The part an address asks for; the first when it names none that exists. */
export const partFrom = (value: string | undefined): Part =>
  PARTS.find((p) => p === value) ?? 'surahs';

export interface SpecialScreenProps {
  onBack: () => void;
  onOpen: (at: OpenAt) => void;
  /** The part shown first. */
  first?: Part;
}

/** Special surahs, āyah bundles and duas from the Quran: three sections of the website's Quran page (`pages/QuranHabit.tsx`)
 *  on a screen of their own. */
export function SpecialScreen({ onBack, onOpen, first = 'surahs' }: SpecialScreenProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [part, setPart] = useState<Part>(first);
  const { isSaved, save } = useSavedDuas();
  useDroppedNotice();

  return (
    <Screen scroll edges={['top', 'left', 'right', 'bottom']} testID="quran-special">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        <Text variant="h1" className="flex-1">
          {t('app.quranSpecial.title')}
        </Text>
      </View>
      <Segmented
        options={[
          { value: 'surahs', label: t('app.quran.surahs') },
          { value: 'ayat', label: t('quranBookmarks.tabAyat') },
          { value: 'duas', label: t('quranBookmarks.tabDuas') },
        ]}
        value={part}
        onChange={setPart}
        testID="special-parts"
      />
      <View className="gap-3">
        {part === 'surahs'
          ? SPECIAL_SURAHS.map((s) => (
              <Item
                key={s.surah}
                title={nameOf(s.surah, lang)}
                place={digits(s.surah, lang)}
                text={s.note[lang]}
                source={s.ref}
                end={
                  <ArabicText size={22} line={1.8}>
                    {getSurah(s.surah)?.arabic}
                  </ArabicText>
                }
                onPress={() => onOpen({ surah: s.surah })}
                testID={`special-surah-${s.surah}`}
              />
            ))
          : part === 'ayat'
            ? AYAH_BUNDLES.map((b) => (
                <Item
                  key={b.id}
                  title={b.title[lang]}
                  place={ayahRef(b, lang)}
                  text={b.virtue[lang]}
                  source={b.ref}
                  end={<Icon name="chevron-end" size={18} mirrorInRtl />}
                  onPress={() => onOpen(startOf(b))}
                  testID={`special-${b.id}`}
                />
              ))
            : QURAN_DUAS.map((d) => (
                <Dua
                  key={d.id}
                  dua={d}
                  saved={isSaved(d.id)}
                  onPress={() => onOpen({ ...startOf(d), dua: d.id })}
                  onSave={(on) => save(d.id, on)}
                />
              ))}
      </View>
    </Screen>
  );
}

const CARD = 'rounded-card border border-border bg-deep';

/** The words open the reader; the source under them is a link of its own. */
function Item({
  title,
  place,
  text,
  source,
  end,
  onPress,
  testID,
}: {
  title: string;
  place: string;
  text: string;
  source?: SpecialRef;
  end: ReactNode;
  onPress: () => void;
  testID: string;
}) {
  return (
    <View className={CARD}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${place}. ${text}`}
        className={`min-h-tap gap-1 px-4 pt-3 ${source ? 'pb-1' : 'pb-4'}`}
        testID={testID}
      >
        <View className="flex-row items-center gap-3">
          <Text weight="bold" className="flex-1">
            {title}
            <Text variant="small" tone="muted">
              {`  ${place}`}
            </Text>
          </Text>
          {end}
        </View>
        <Text variant="small" tone="muted">
          {text}
        </Text>
      </PressableScale>
      {source ? <SourceLink source={source} testID={`${testID}-source`} /> : null}
    </View>
  );
}

function SourceLink({ source, testID }: { source: SpecialRef; testID: string }) {
  const { i18n } = useTranslation();
  const cite = translateReference(source.text, i18n.language as Lang);
  return (
    <PressableScale
      haptic={false}
      onPress={() => void Linking.openURL(source.url)}
      accessibilityRole="link"
      accessibilityLabel={`${cite}, ${source.url.replace('https://', '')}`}
      className="min-h-tap flex-row items-center gap-1.5 px-4 pb-1"
      testID={testID}
    >
      <Text variant="caption" tone="gold" weight="semibold" className="shrink">
        {cite}
      </Text>
      <Icon name="external" size={14} color="gold" />
    </PressableScale>
  );
}

function Dua({
  dua,
  saved,
  onPress,
  onSave,
}: {
  dua: QuranDua;
  saved: boolean;
  onPress: () => void;
  onSave: (saved: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const title = dua.title[lang];
  const place = ayahRef(dua, lang);
  return (
    <View className={`${CARD} flex-row items-center pe-1`}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${place}`}
        containerClassName="flex-1"
        className="min-h-tap flex-row items-center gap-3 py-3 ps-4"
        testID={`special-${dua.id}`}
      >
        <Icon name="dua" size={26} color="gold" />
        <View className="flex-1">
          <Text weight="semibold">{title}</Text>
          <Text variant="caption" tone="muted" tabular>
            {place}
          </Text>
        </View>
      </PressableScale>
      <IconButton
        plain
        icon={saved ? 'bookmark-solid' : 'bookmark'}
        color={saved ? 'gold' : undefined}
        label={t(saved ? 'quranHabit.removeDuaAriaLabel' : 'quranHabit.saveDuaAriaLabel', {
          title,
        })}
        onPress={() => onSave(!saved)}
        testID={`special-save-${dua.id}`}
      />
    </View>
  );
}
