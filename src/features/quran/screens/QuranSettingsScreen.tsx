import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { EDITIONS } from '@/content/quran/translations';
import { SettingsGroup, SettingsRow } from '@/features/settings/components/SettingsList';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { Card } from '@/ui/Card';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { useToast } from '@/ui/Overlays';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';

import { GuestLine } from '../components/GuestLine';
import { ListenOptions } from '../components/ListenOptions';
import { QuranGoalSheet } from '../components/QuranGoalSheet';
import { ReaderOptions } from '../components/ReaderOptions';
import { SessionDetails } from '../components/SessionDetails';
import { useQuranSummary } from '../hooks/useQuranSummary';
import { useListenPrefs } from '../listenPrefs';
import { RECITERS } from '../logic/reciters';
import { useReaderPrefs } from '../store';

/**
 * Quran settings (web `QuranSettings`), in the order of Fasting settings (owner, 2026-12-30): the daily goal; reading and
 * listening, the same sheets as in the reader and on Listen; last the privacy of the session history. A guest has no goal and
 * no history, and reads and listens all the same.
 */
export function QuranSettingsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const router = useRouter();
  const toast = useToast();
  const signedIn = useCacheOwner() !== null;
  const { data: summary, isError } = useQuranSummary();
  const { view, editions } = useReaderPrefs();
  const { reciter } = useListenPrefs();
  const [sheet, setSheet] = useState<'goal' | 'reading' | 'listening' | null>(null);
  const close = () => setSheet(null);
  const profile = signedIn ? summary?.profile : undefined;
  const meanings = EDITIONS.filter((e) => editions.includes(e.key)).map((e) => e.label[lang]);

  return (
    <Screen scroll testID="quran-settings">
      <PageHead
        title={t('quranSettings.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/quran'))}
      />
      {signedIn ? null : <GuestLine />}
      {signedIn && !profile && isError ? (
        <OfflineNote message={t('salatTracker.needsConnection')} />
      ) : null}
      {profile ? (
        <SettingsGroup title={t('app.quranSettings.goal')}>
          <SettingsRow
            icon="star"
            title={t('quranSettings.goalTitle')}
            value={
              profile.dailyGoalAyat > 0
                ? t('app.quranSettings.goalValue', { n: digits(profile.dailyGoalAyat, lang) })
                : t('quranSettings.noGoal')
            }
            onPress={() => setSheet('goal')}
            testID="quran-settings-goal"
          />
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={t('app.quranSettings.reading')}>
        <SettingsRow
          icon="book"
          title={t('app.quran.textOptions')}
          value={[t(`quranReader.view.${view}`), ...meanings].join(' · ')}
          onPress={() => setSheet('reading')}
          testID="quran-settings-reading"
        />
        <SettingsRow
          icon="speaker"
          title={t('quranTabs.listen')}
          value={RECITERS.find((r) => r.id === reciter)?.name}
          onPress={() => setSheet('listening')}
          testID="quran-settings-listening"
        />
      </SettingsGroup>
      {profile ? (
        <View className="gap-2">
          <SectionTitle>{t('app.quranSettings.privacy')}</SectionTitle>
          <Card className="p-4">
            <SessionDetails
              on={profile.sessionDetails}
              onCleared={() => toast.show(t('quranSettings.clearDetailsDone'), 'success')}
            />
          </Card>
        </View>
      ) : null}

      {sheet === 'goal' && profile ? (
        <QuranGoalSheet goal={profile.dailyGoalAyat} onClose={close} />
      ) : null}
      <ReaderOptions visible={sheet === 'reading'} onClose={close} />
      <ListenOptions visible={sheet === 'listening'} onClose={close} />
    </Screen>
  );
}
