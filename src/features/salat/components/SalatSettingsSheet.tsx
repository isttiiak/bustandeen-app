import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { ZIKR_DISPLAY_BN } from '@/features/zikr/content';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Switch } from '@/ui/Inputs';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { Dialog, Sheet } from '@/ui/Overlays';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { TASBIH_MODES, type TasbihMode } from '../logic/dhikr';

/** A step's name on its chip: the long tahlil is shortened, as on the website. */
function stepName(zikr: string, lang: Lang, tahlil: string): string {
  if (zikr.length > 18) return tahlil;
  return lang === 'bn' ? (ZIKR_DISPLAY_BN[zikr] ?? zikr) : zikr;
}

/**
 * Salat settings (the website's SalatSettings drawer): auto-count dhikr and the after-salat tasbih (P4-09, on
 * this phone), then "Count kaza debt" and the debt reset (P4-08, online only; the screen says so).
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
  autoCount,
  onAutoCount,
  tasbihMode,
  onTasbihMode,
  lang,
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
  autoCount: boolean;
  onAutoCount: (on: boolean) => void;
  tasbihMode: TasbihMode;
  onTasbihMode: (mode: TasbihMode) => void;
  lang: Lang;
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
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12 }} testID="salat-settings">
          {notice ? <OfflineNote message={notice} /> : null}

          <SectionTitle icon="counter">{t('salatSettings.autoCountTitle')}</SectionTitle>
          <Card className="p-4">
            <View className="flex-row items-center gap-3">
              <Text variant="caption" tone="muted" className="flex-1">
                {t('salatSettings.autoCountDesc')}
              </Text>
              <Switch
                value={autoCount}
                onValueChange={onAutoCount}
                label={t('salatSettings.autoCountTitle')}
                testID="salat-settings-auto-count"
              />
            </View>
          </Card>

          <SectionTitle icon="counter">{t('salatSettings.tasbihTitle')}</SectionTitle>
          <Text variant="caption" tone="muted">
            {t('salatSettings.tasbihDesc')}
          </Text>
          <View className="gap-2" accessibilityRole="radiogroup">
            {TASBIH_MODES.map((m) => {
              const active = tasbihMode === m.id;
              const label = t(`salatSettings.tasbihMode.${m.id}.label`);
              return (
                <PressableScale
                  key={m.id}
                  haptic="select"
                  onPress={() => onTasbihMode(m.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, checked: active }}
                  accessibilityLabel={`${label}, ${t(`salatSettings.tasbihMode.${m.id}.summary`)}`}
                  className={`min-h-[48px] gap-2 rounded-control border p-3.5 ${active ? 'border-emerald bg-emerald/10' : 'border-border bg-surface/50'}`}
                  testID={`tasbih-mode-${m.id}`}
                >
                  <View className="flex-row items-center gap-2">
                    <Text weight="bold" tone={active ? 'emerald' : 'ink'} className="flex-1">
                      {label}
                    </Text>
                    {active ? (
                      <View className="flex-row items-center gap-1">
                        <Icon name="check" size={14} color="emerald" />
                        <Text variant="caption" weight="bold" tone="emerald">
                          {t('salatSettings.using')}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="caption" tone="muted">
                    {t(`salatSettings.tasbihMode.${m.id}.summary`)}
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {m.steps.map((step) => (
                      <View
                        key={step.zikr}
                        className="rounded-full border border-border bg-shade/30 px-2 py-0.5"
                      >
                        <Text variant="caption" tone="muted">
                          {stepName(step.zikr, lang, t('salatSettings.tahlil'))} ×
                          {digits(step.count, lang)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <Text variant="caption" tone="gold">
                    {translateReference(m.source, lang)} · {translateReference(m.grade, lang)}
                  </Text>
                </PressableScale>
              );
            })}
          </View>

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
        </ScrollView>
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
