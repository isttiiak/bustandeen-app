import { Redirect, useRouter } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/store';
import { usePrayerRemindersState } from '@/features/notifications/components/PrayerRemindersRow';
import {
  SettingSheet,
  SettingsGroup,
  SettingsRow,
  SwitchSetting,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api';
import { prefStore, subscribePrefs } from '@/lib/prefs';
import { Dialog, useToast } from '@/ui/Overlays';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { TasbihChoices } from '../components/TasbihChoices';
import { useResetSalatDebt, useSalatDebtCounting } from '../hooks/useSalatDebtEdit';
import { useSalatDebt } from '../hooks/useSalatReads';
import { getAutoCountDhikr, getTasbihMode, setAutoCountDhikr, setTasbihMode } from '../logic/dhikr';
import { isCounting } from '../logic/status';

const isOffline = (e: unknown) =>
  e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout');

/**
 * Salat settings (web `SalatSettings`), in the order of Fasting settings (owner, 2026-12-30): the reminders; then the dhikr
 * after salat (P4-09, on this phone); last "Count kaza debt" and the reset (P4-08), which need a connection and say so.
 */
export function SalatSettingsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const toast = useToast();
  const auth = useAuth();
  const reminders = usePrayerRemindersState();
  const autoCount = useSyncExternalStore(subscribePrefs, () => getAutoCountDhikr(prefStore));
  const tasbihMode = useSyncExternalStore(subscribePrefs, () => getTasbihMode(prefStore));
  const { data: debt } = useSalatDebt();
  const setCounting = useSalatDebtCounting();
  const resetDebt = useResetSalatDebt();
  const [tasbih, setTasbih] = useState(false);
  const [confirm, setConfirm] = useState(false);
  if (auth.status === 'guest' || auth.status === 'closed') return <Redirect href="/salat" />;

  const counting = isCounting(debt);
  // Offline nothing changes, and it says so.
  const failed = (key: string) => (e: unknown) =>
    toast.show(t(isOffline(e) ? 'salatTracker.needsConnection' : key), 'warning');
  const reset = () => {
    setConfirm(false);
    resetDebt.mutate(undefined, {
      onSuccess: () => toast.show(t('salatTracker.kazaDebtResetDone'), 'success'),
      onError: failed('salatTracker.kazaDebtResetFail'),
    });
  };

  return (
    <Screen scroll testID="salat-settings">
      <PageHead
        title={t('salatSettings.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/salat'))}
      />
      <SettingsGroup title={t('fasting.remindersTitle')}>
        <SettingsRow
          icon="bell"
          title={t('prayerReminders.title')}
          value={reminders}
          onPress={() => router.push('/prayer-reminders')}
          testID="salat-settings-reminders"
        />
      </SettingsGroup>
      <SettingsGroup title={t('app.salatSettings.after')}>
        <SettingsRow
          icon="counter"
          title={t('salatSettings.tasbihTitle')}
          value={t(`salatSettings.tasbihMode.${tasbihMode}.label`)}
          onPress={() => setTasbih(true)}
          testID="salat-settings-tasbih"
        />
        <SwitchSetting
          icon="plus"
          title={t('salatSettings.autoCountTitle')}
          detail={t('salatSettings.autoCountDesc')}
          value={autoCount}
          onChange={(on) => setAutoCountDhikr(prefStore, on)}
          testID="salat-settings-auto-count"
        />
      </SettingsGroup>
      {debt ? (
        <SettingsGroup title={t('salatTracker.kazaDebtTitle')}>
          <SwitchSetting
            icon="scale"
            title={t('salatTracker.kazaCountingLabel')}
            detail={t(
              counting ? 'salatTracker.kazaCountingOnHint' : 'salatTracker.kazaCountingOffHint'
            )}
            value={counting}
            onChange={(on) =>
              setCounting.mutate(on, { onError: failed('salatTracker.kazaCountingFail') })
            }
            disabled={setCounting.isPending}
            testID="salat-settings-counting"
          >
            <Text variant="caption" tone="muted" fullWidth>
              {t('salatTracker.kazaCountingFromToday')}
            </Text>
          </SwitchSetting>
          {/* Only while something is owed, as on the website. */}
          {debt.totalOwed > 0 ? (
            <SettingsRow
              icon="undo"
              title={t(
                resetDebt.isPending
                  ? 'salatTracker.kazaDebtResetting'
                  : 'salatTracker.kazaDebtReset'
              )}
              value={t('salatSettings.kazaDebtResetDesc')}
              onPress={() => {
                if (!resetDebt.isPending) setConfirm(true);
              }}
              danger
              testID="kaza-debt-reset"
            />
          ) : null}
        </SettingsGroup>
      ) : null}

      <SettingSheet
        visible={tasbih}
        onClose={() => setTasbih(false)}
        title={t('salatSettings.tasbihTitle')}
        note={t('salatSettings.tasbihDesc')}
      >
        <TasbihChoices
          tasbihMode={tasbihMode}
          onTasbihMode={(mode) => setTasbihMode(prefStore, mode)}
          lang={lang}
        />
      </SettingSheet>
      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        title={t('salatTracker.kazaDebtResetConfirmTitle')}
        message={t('salatTracker.kazaDebtResetConfirmMsg')}
        actions={[
          { label: t('common.cancel'), variant: 'quiet', onPress: () => setConfirm(false) },
          { label: t('salatTracker.kazaDebtResetConfirm'), variant: 'danger', onPress: reset },
        ]}
      />
    </Screen>
  );
}
