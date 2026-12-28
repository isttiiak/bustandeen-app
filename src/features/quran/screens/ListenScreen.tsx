import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, View } from 'react-native';

import { getSurah, SURAHS } from '@/content/quran/text';
import { useAccountGender } from '@/features/auth/profile';
import { useDiscreet } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { translateReference } from '@/lib/reference';
import { useTheme } from '@/theme/ThemeProvider';
import { ArchHero } from '@/ui/Art';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { ListItem, OfflineNote } from '@/ui/Layout';
import { Dialog } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { GuestLine } from '../components/GuestLine';
import { ListenOptions } from '../components/ListenOptions';
import { SeekBar } from '../components/SeekBar';
import { SurahPicker } from '../components/SurahPicker';
import { useDroppedNotice } from '../hooks/useAyahMarks';
import { useListenedToday } from '../hooks/useListenedToday';
import { useListening } from '../hooks/useListening';
import { setLastSurah, useListenPrefs } from '../listenPrefs';
import { clockText } from '../logic/clockText';
import type { ListenPhase } from '../logic/listening';
import { surahName } from '../logic/names';
import { reciterName } from '../logic/reciters';

const visit = (url: string) => void Linking.openURL(url).catch(() => undefined);

/** Whole surahs, by a chosen reciter (web `pages/QuranListen.tsx`): one surah at a time, also with the screen off. */
export function ListenScreen({ onBack }: { onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const signedIn = useCacheOwner() !== null;
  const her = useAccountGender() === 'female';
  const discreet = useDiscreet();
  const { listening, state } = useListening();
  const { speed, counts } = useListenPrefs();
  const today = useListenedToday(state.todaySec, listening.isOwnSession);
  const [sheet, setSheet] = useState<'surah' | 'options' | null>(null);
  // A dialog is drawn over every page, so one asked from behind another page would open there.
  const focused = useIsFocused();
  useDroppedNotice();

  const surah = getSurah(state.surah)!;
  const name = surahName(surah, lang);
  const { phase } = state;
  const on = phase === 'playing' || phase === 'loading';
  const choose = (n: number) => {
    setLastSurah(n);
    listening.setSurah(n);
  };
  const speedText = `${digits(speed, lang)}×`;

  return (
    <Screen scroll edges={['top', 'left', 'right']} testID="quran-listen">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        <Text variant="h1" className="flex-1">
          {t('quranListen.title')}
        </Text>
      </View>
      {signedIn ? null : <GuestLine listening />}

      <ArchHero testID="listen-player">
        <View className="items-center gap-3">
          <Text
            tone="heroGold"
            maxFontSizeMultiplier={1.5}
            accessibilityLanguage="ar"
            style={{ fontSize: 34 }}
          >
            {surah.arabic}
          </Text>
          <View className="self-stretch">
            <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
              {name}
            </Text>
            <Text
              variant="small"
              tone="hero"
              fullWidth
              className="self-stretch text-center opacity-80"
            >
              {reciterName(state.reciter)}
            </Text>
          </View>
          <SeekBar at={state.at} duration={state.duration} onSeek={listening.seek} />
          <View className="flex-row items-center justify-center gap-5">
            <Transport
              icon="previous-solid"
              label={t('quranAudioPlayer.previousSurah')}
              disabled={state.surah <= 1}
              onPress={() => choose(state.surah - 1)}
              testID="listen-previous"
            />
            <PlayButton
              phase={phase}
              label={t(on ? 'quranAudioPlayer.pause' : 'quranAudioPlayer.play')}
              onPress={listening.toggle}
            />
            <Transport
              icon="next-solid"
              label={t('quranAudioPlayer.nextSurah')}
              disabled={state.surah >= SURAHS.length}
              onPress={() => choose(state.surah + 1)}
              testID="listen-next"
            />
          </View>
          {signedIn && today !== null ? (
            <Text variant="caption" tone="hero" tabular testID="listened-today">
              {`${t('quranAudioPlayer.listenedToday')} ${digits(clockText(today), lang)}`}
            </Text>
          ) : null}
        </View>
      </ArchHero>

      {phase === 'failed' ? <OfflineNote message={t('app.quran.listenFailed')} /> : null}

      <ListItem
        title={`${digits(surah.number, lang)}. ${name}`}
        subtitle={t('app.quran.ayahCount', { n: digits(surah.ayahs, lang) })}
        leading={<Icon name="book" size={20} color="emerald" />}
        onPress={() => setSheet('surah')}
        testID="listen-pick-surah"
      />
      <ListItem
        title={t('app.quran.listenOptions')}
        subtitle={`${reciterName(state.reciter)} · ${speedText}`}
        leading={<Icon name="sliders" size={20} color="emerald" />}
        onPress={() => setSheet('options')}
        testID="listen-options"
      />

      <View className="gap-1 px-1">
        {/* Quran 7:204: the website's words and citation (register `quranListen`). */}
        <PressableScale
          haptic={false}
          accessibilityRole="link"
          onPress={() => visit('https://quran.com/7/204')}
          className="min-h-tap justify-center py-2"
          testID="listen-verse"
        >
          <Text variant="small" tone="muted">
            {t('quranListen.listeningVirtue')}
          </Text>
          <Text variant="caption" tone="muted">
            {translateReference('Quran 7:204', lang)}
          </Text>
        </PressableScale>
        {counts ? (
          <Text variant="caption" tone="muted">
            {t('quranListen.listeningCounts')}
          </Text>
        ) : null}
        {her && !discreet ? (
          <Text variant="caption" tone="muted" testID="listen-rayhanah">
            {t('quranAudioPlayer.rayhanahNote')}
          </Text>
        ) : null}
        <PressableScale
          haptic={false}
          accessibilityRole="link"
          onPress={() => visit('https://quran.com')}
          className="min-h-tap justify-center py-2"
          testID="listen-credit"
        >
          <Text variant="caption" tone="muted">
            {t('app.quran.listenCredit')}
          </Text>
        </PressableScale>
      </View>

      {sheet === 'surah' ? (
        <SurahPicker
          surah={state.surah}
          onPick={(n) => {
            setSheet(null);
            choose(n);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      <ListenOptions visible={sheet === 'options'} onClose={() => setSheet(null)} />
      {focused && state.offer !== null && sheet === null ? (
        <Dialog
          visible
          onClose={listening.closeOffer}
          title={t('quranAudioPlayer.continueListening')}
          message={`${t('quranAudioPlayer.leftOffAt', {
            name,
            time: digits(clockText(state.offer), lang),
          })} ${t('quranAudioPlayer.pickUpOrRestart')}`}
          actions={[
            {
              label: t('quranAudioPlayer.continue'),
              variant: 'primary',
              onPress: listening.continueListening,
              testID: 'continue-listening',
            },
            {
              label: t('quranAudioPlayer.startOver'),
              onPress: listening.startOver,
              testID: 'listen-start-over',
            },
          ]}
        />
      ) : null}
    </Screen>
  );
}

function Transport({
  icon,
  label,
  disabled,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      className={`h-tap w-tap items-center justify-center rounded-full border border-hero-ink/25 ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon name={icon} size={22} color="hero-ink" mirrorInRtl />
    </PressableScale>
  );
}

function PlayButton({
  phase,
  label,
  onPress,
}: {
  phase: ListenPhase;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: phase === 'loading' }}
      testID="listen-play"
      className="h-16 w-16 items-center justify-center rounded-full bg-emerald-dim"
    >
      {phase === 'loading' ? (
        <ActivityIndicator color={theme.color('on-color')} />
      ) : (
        <Icon
          name={phase === 'playing' ? 'pause-solid' : 'play-solid'}
          size={28}
          color="on-color"
        />
      )}
    </PressableScale>
  );
}
