import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Switch } from '@/ui/Inputs';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { Dialog, Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

/**
 * Salat settings (the website's SalatSettings drawer), as far as P4-08 goes: "Count kaza debt" and the debt
 * reset. The tasbih and sunnah choices come with P4-09. Both actions need a connection; the screen says so.
 */
export function SalatSettingsSheet({
  visible,
  onClose,
  counting,
  countingBusy,
  onCounting,
  owed,
  resetBusy,
  onReset,
  notice,
}: {
  visible: boolean;
  onClose: () => void;
  counting: boolean;
  countingBusy: boolean;
  onCounting: (on: boolean) => void;
  /** Prayers owed now; the reset is shown only while something is owed (as on the website). */
  owed: number;
  resetBusy: boolean;
  /** Runs after the person confirms. */
  onReset: () => void;
  /** Why the last change failed. Shown here: a toast is drawn under the sheet. */
  notice: string | null;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={t('salatSettings.title')}
        closeLabel={t('salatSettings.close')}
      >
        <View className="mb-2 gap-3" testID="salat-settings">
          {notice ? <OfflineNote message={notice} /> : null}
          <SectionTitle icon="scale">{t('salatTracker.kazaDebtTitle')}</SectionTitle>
          <Card className="gap-2 p-4">
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <Text variant="small" weight="semibold">
                  {t('salatTracker.kazaCountingLabel')}
                </Text>
                <Text variant="caption" tone="muted">
                  {counting
                    ? t('salatTracker.kazaCountingOnHint')
                    : t('salatTracker.kazaCountingOffHint')}
                </Text>
              </View>
              <Switch
                value={counting}
                onValueChange={onCounting}
                disabled={countingBusy}
                label={t('salatTracker.kazaCountingLabel')}
                testID="salat-settings-counting"
              />
            </View>
            <Text variant="caption" tone="muted">
              {t('salatTracker.kazaCountingFromToday')}
            </Text>
          </Card>

          {owed > 0 ? (
            <Card className="gap-3 p-4">
              <Text variant="caption" tone="muted">
                {t('salatSettings.kazaDebtResetDesc')}
              </Text>
              <Button
                variant="secondary"
                icon="undo"
                label={
                  resetBusy ? t('salatTracker.kazaDebtResetting') : t('salatTracker.kazaDebtReset')
                }
                disabled={resetBusy}
                onPress={() => setConfirm(true)}
                testID="kaza-debt-reset"
              />
            </Card>
          ) : null}
        </View>
      </Sheet>
      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        title={t('salatTracker.kazaDebtResetConfirmTitle')}
        message={t('salatTracker.kazaDebtResetConfirmMsg')}
        actions={[
          { label: t('common.cancel'), variant: 'quiet', onPress: () => setConfirm(false) },
          {
            label: t('salatTracker.kazaDebtResetConfirm'),
            variant: 'danger',
            onPress: () => {
              setConfirm(false);
              onReset();
            },
          },
        ]}
      />
    </>
  );
}
