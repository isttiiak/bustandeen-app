import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuth } from '@/features/auth/store';
import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriToday } from '@/features/hijri/store';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import {
  SettingSheet,
  SettingsGroup,
  SettingsRow,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { SectionTitle } from '@/ui/Layout';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';

import { KaffarahSettings, VowSettings } from '../components/KaffarahVows';
import { QadaOwed } from '../components/QadaOwed';
import { useFastClock } from '../hooks/useFastDayRule';
import { useFastingSummary } from '../hooks/useFastingReads';
import { useFastsToMakeUp } from '../hooks/useFastsToMakeUp';

type SheetName = 'qada' | 'vows' | 'kaffarah' | 'hijri';

/**
 * Fasting settings (owner, 2026-12-30): what is changed often first, the reminders (P7-10); then the fasts owed, each on its
 * own row (web `FastingSettingsSheet`; kaffarah and vows, owner, 2026-12-29); last the Hijri date, the same setting as in
 * More and on the calendar.
 */
export function FastingSettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const lang = useLang();
  const signedIn = useAuth().status === 'signed_in';
  const { now } = useFastClock();
  const { data } = useFastingSummary(now);
  const summary = signedIn ? data : undefined;
  const fasts = useFastsToMakeUp(now);
  const { hijri, named } = useHijriToday(now);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const close = () => setSheet(null);
  const num = (n: number) => digits(n, lang);

  const vows = summary?.profile.vows ?? [];
  const openVows = vows.filter((v) => v.completed < v.targetDays).length;
  const run = summary?.kaffarah.currentRun ?? 0;
  const target = summary?.profile.kaffarah.targetDays ?? 0;
  const kaffarahLeft = Math.max(0, target - run);

  return (
    <Screen scroll testID="fasting-settings">
      <PageHead
        title={t('fasting.settingsTitle')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/fasting'))}
      />
      <View className="gap-2">
        <SectionTitle>{t('fasting.remindersTitle')}</SectionTitle>
        <Card className="p-4">
          <FastingReminderSettings heading={false} />
        </Card>
      </View>
      {summary ? (
        <SettingsGroup title={t('app.fastingSettings.owe')}>
          <SettingsRow
            icon="refresh"
            title={t('fasting.qada')}
            // Not known yet: no number, never a smaller one.
            value={
              !fasts.known
                ? '-'
                : fasts.owed === 0
                  ? t('app.fastingSettings.noQada')
                  : t('app.fastingSettings.qadaValue', {
                      done: num(fasts.owed - fasts.left),
                      owed: num(fasts.owed),
                      left: num(fasts.left),
                    })
            }
            onPress={() => setSheet('qada')}
            testID="fasting-owe-qada"
          />
          <SettingsRow
            icon="clipboard"
            title={t('app.vows.title')}
            value={
              openVows > 0
                ? t('app.fastingSettings.openVows', { count: openVows, n: num(openVows) })
                : t(vows.length > 0 ? 'app.vows.fulfilled' : 'app.fastingSettings.noVows')
            }
            onPress={() => setSheet('vows')}
            testID="fasting-owe-vows"
          />
          <SettingsRow
            icon="scale"
            title={t('fasting.kaffarah')}
            value={
              !summary.profile.kaffarah.active
                ? t('app.fastingSettings.notStarted')
                : t('app.fastingSettings.kaffarahValue', {
                    run: num(run),
                    target: num(target),
                    left: num(kaffarahLeft),
                  })
            }
            onPress={() => setSheet('kaffarah')}
            testID="fasting-owe-kaffarah"
          />
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={t('app.fastingSettings.dates')}>
        <SettingsRow
          icon="moon"
          title={t('settings.hijriSection')}
          value={formatHijri(hijri, lang, named) ?? undefined}
          onPress={() => setSheet('hijri')}
          testID="fasting-hijri"
        />
      </SettingsGroup>

      <SettingSheet visible={sheet === 'qada'} onClose={close} title={t('fasting.qada')}>
        {/* A new key when the server's count changes, so the draft starts from it. */}
        <QadaOwed key={fasts.entered} fasts={fasts} />
      </SettingSheet>
      <SettingSheet visible={sheet === 'vows'} onClose={close} title={t('app.vows.title')}>
        <VowSettings vows={vows} />
      </SettingSheet>
      <SettingSheet visible={sheet === 'kaffarah'} onClose={close} title={t('fasting.kaffarah')}>
        {summary ? <KaffarahSettings summary={summary} /> : null}
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'hijri'}
        onClose={close}
        title={t('settings.hijriSection')}
        note={t('settings.hijriSubtitle')}
      >
        <HijriDateSetting onLeave={close} />
      </SettingSheet>
    </Screen>
  );
}
