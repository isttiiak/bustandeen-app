import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getSurah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card, Tile } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { Dialog, useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text, type TextTone } from '@/ui/Text';

import { GuestLine } from '../components/GuestLine';
import { HadithNote } from '../components/HadithNote';
import { ProgressLine } from '../components/ProgressLine';
import { useQuranSummary } from '../hooks/useQuranSummary';
import { TOTAL_AYAT } from '../logic/ayahRanges';
import { GUEST_SUMMARY, khatamAt } from '../logic/khatam';
import { nameOf } from '../logic/names';
import type { QuranSummary } from '../types';
import { quranWrites } from '../writesStore';

/** The whole Quran in order, at the person's own pace (web `pages/QuranKhatam.tsx`). It exists only once they begin it. */
export function KhatamScreen({ onBack, onRead }: { onBack: () => void; onRead: () => void }) {
  const { t } = useTranslation();
  const signedIn = useCacheOwner() !== null;
  const { data, isError } = useQuranSummary();
  const summary = data ?? (signedIn ? null : GUEST_SUMMARY);

  return (
    <Screen scroll edges={['top', 'left', 'right']} testID="quran-khatam-screen">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        <Text variant="h1" className="flex-1">
          {t('quranKhatam.title')}
        </Text>
      </View>
      {signedIn ? null : <GuestLine />}
      {summary ? (
        <Journey summary={summary} signedIn={signedIn} onRead={onRead} />
      ) : isError ? (
        <OfflineNote message={t('salatTracker.needsConnection')} />
      ) : (
        <Skeleton height={340} radius={28} />
      )}
      <Card className="gap-3 p-4">
        <SectionTitle icon="book">{t('quranKhatam.whyOrderTitle')}</SectionTitle>
        <Text variant="small" tone="muted">
          {t('quranKhatam.whyOrderBody')}
        </Text>
        <HadithNote id="recite" />
      </Card>
      {summary?.profile.khatamStartedAt ? <Reset /> : null}
    </Screen>
  );
}

function Journey({
  summary,
  signedIn,
  onRead,
}: {
  summary: QuranSummary;
  signedIn: boolean;
  onRead: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const router = useRouter();
  const { profile, khatam, todayByTrack, estDaysToKhatm } = summary;
  const { started, next, juz, read, percent } = khatamAt(profile);
  const begin = () => {
    if (!signedIn) return router.push('/sign-in');
    void quranWrites().startKhatam().then(onRead);
  };
  const tiles: { value: string; label: string; tone: TextTone }[] = [
    { value: digits(profile.khatmCount, lang), label: 'quranKhatam.khatmCompleted', tone: 'gold' },
    {
      value: khatam.pace === null ? '-' : digits(khatam.pace, lang),
      label: 'quranKhatam.ayatPerDay',
      tone: 'emerald',
    },
    { value: digits(todayByTrack.khatam, lang), label: 'quranKhatam.today', tone: 'info' },
    { value: digits(khatam.last30Ayat, lang), label: 'quranKhatam.last30', tone: 'warm' },
  ];

  return (
    <>
      <ArchHero testID="khatam-arch">
        <View className="items-center gap-1">
          <Icon name="star" size={26} color="hero-gold" />
          <Text variant="small" tone="hero" weight="semibold" className="text-center opacity-80">
            {t('quranKhatam.journeyLabel')}
          </Text>
          <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
            {started ? nameOf(next.surah, lang) : t('quranKhatam.beginJourneyHeading')}
          </Text>
          {started ? (
            <Text variant="small" tone="hero" fullWidth className="self-stretch text-center">
              {[
                t('quranKhatam.ayahOfTotal', {
                  ayah: digits(next.ayah, lang),
                  total: digits(getSurah(next.surah)?.ayahs ?? 0, lang),
                }),
                t('app.quran.juzN', { n: digits(juz, lang) }),
              ].join(' · ')}
            </Text>
          ) : null}
          <View className="gap-1.5 self-stretch py-3">
            <ProgressLine percent={percent} thick />
            <View className="flex-row flex-wrap justify-between gap-x-3">
              <Text variant="caption" tone="hero" tabular className="opacity-80">
                {`${digits(read, lang)} / ${digits(TOTAL_AYAT, lang)} ${t('quranKhatam.ayatLabel')} · ${digits(percent, lang)}%`}
              </Text>
              <Text variant="caption" tone="hero" className="opacity-80">
                {estDaysToKhatm
                  ? t('quranKhatam.estDays', { days: digits(estDaysToKhatm, lang) })
                  : t('quranKhatam.readFewDays')}
              </Text>
            </View>
          </View>
          <View className="self-stretch">
            <Button
              fill
              icon="book"
              label={
                started
                  ? t('quranKhatam.continueFrom', {
                      ref: digits(`${next.surah}:${next.ayah}`, lang),
                    })
                  : t('quranKhatam.beginButton')
              }
              onPress={started ? onRead : begin}
              testID="khatam-go"
            />
          </View>
          <Text
            variant="caption"
            tone="hero"
            fullWidth
            className="mt-2 self-stretch text-center opacity-80"
          >
            {t(started ? 'quranKhatam.calmPace' : 'quranKhatam.yourChoice')}
          </Text>
        </View>
      </ArchHero>
      <View className="gap-3">
        {[tiles.slice(0, 2), tiles.slice(2)].map((row, i) => (
          <View key={i} className="flex-row gap-3">
            {row.map(({ value, label, tone }) => (
              <View key={label} accessible className="flex-1">
                <Tile className="grow">
                  <Text variant="h2" tone={tone} tabular>
                    {value}
                  </Text>
                  <Text variant="caption" tone="muted" className="text-center">
                    {t(label)}
                  </Text>
                </Tile>
              </View>
            ))}
          </View>
        ))}
      </View>
      <Text variant="caption" tone="muted" className="px-1">
        {t('app.quran.khatamOwnNumbers')}
      </Text>
    </>
  );
}

/** Back to 1:1, asked first. It needs a connection: what was read before it must reach the old khatam. */
function Reset() {
  const { t } = useTranslation();
  const { show } = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const reset = () => {
    setBusy(true);
    void quranWrites()
      .resetKhatam()
      .then(
        () => {
          setAsking(false);
          show(t('quranSettings.khatamResetDone'), 'success');
        },
        () => show(t('quranSettings.resetFail'), 'warning')
      )
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Button
        variant="quiet"
        icon="refresh"
        label={t('quranSettings.resetKhatam')}
        onPress={() => setAsking(true)}
        testID="khatam-reset"
      />
      <Dialog
        visible={asking}
        onClose={() => setAsking(false)}
        title={t('quranSettings.khatamConfirmTitle')}
        message={t('quranSettings.khatamConfirmMsg')}
        actions={[
          {
            label: t('quranSettings.yesReset'),
            variant: 'danger',
            loading: busy,
            onPress: reset,
            testID: 'khatam-reset-yes',
          },
          { label: t('common.cancel'), onPress: () => setAsking(false) },
        ]}
      />
    </>
  );
}
