import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { setFastingOnHome, useFastingOnHome } from '@/features/home/sections';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { RemindersNote } from '@/features/rayhanah/components/RemindersNote';
import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { useLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api';
import { digits } from '@/lib/format';
import { banglaFont } from '@/theme/fonts';
import { Button, IconButton } from '@/ui/Button';
import { Switch } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import type { ShownFasts } from '../hooks/useFastsToMakeUp';
import { useQadaOwedEdit } from '../hooks/useQadaOwedEdit';
import { MAX_QADA, parseOwed } from '../logic/page';

/**
 * Fasting settings (owner, 2026-12-23): the Hijri date first, because every day on the page rests on it. It is the
 * same setting as on the Settings screen and the calendar, with one more door. Then the reminders (P7-10) and the qada fasts owed (web
 * `FastingSettingsSheet`); kaffarah and vows are set up on the website until after the beta (D40).
 */
export function FastingSettingsSheet({
  visible,
  onClose,
  fasts,
}: {
  visible: boolean;
  onClose: () => void;
  /** The fasts to make up; null for a guest or before the entered number is read. */
  fasts: ShownFasts | null;
}) {
  const { t } = useTranslation();
  const onHome = useFastingOnHome();
  const keyboard = useKeyboardHeight();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('fasting.settingsTitle')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ gap: 20, paddingBottom: 12 }}
        keyboardShouldPersistTaps="handled"
        testID="fasting-settings"
      >
        <View className="gap-2.5">
          <Text weight="bold" accessibilityRole="header">
            {t('settings.hijriSection')}
          </Text>
          <HijriDateSetting onLeave={onClose} />
        </View>
        <FastingReminderSettings onLeave={onClose} note={<RemindersNote />} />
        {/* A new key when the server's count changes, so the draft starts from it. */}
        {fasts ? <QadaOwed key={fasts.entered} fasts={fasts} /> : null}
        <View className="flex-row items-center gap-3">
          <Text weight="semibold" className="min-w-0 flex-1">
            {t('fasting.onHome')}
          </Text>
          <Switch
            value={onHome}
            onValueChange={(on) => setFastingOnHome(on)}
            label={t('fasting.onHome')}
            testID="fasting-on-home"
          />
        </View>
      </ScrollView>
    </Sheet>
  );
}

/** Edits the entered number only. Her days of Ramadan are added by themselves and never belong in it. */
function QadaOwed({ fasts }: { fasts: ShownFasts }) {
  const { t } = useTranslation();
  const lang = useLang();
  const edit = useQadaOwedEdit();
  const owed = fasts.entered;
  const [typed, setTyped] = useState(() => digits(owed, lang));
  const value = parseOwed(typed);
  const step = (by: 1 | -1) => setTyped(digits((value ?? owed) + by, lang));
  const offline =
    edit.error instanceof ApiError &&
    (edit.error.kind === 'network' || edit.error.kind === 'timeout');
  const all = fasts.withEntered(value ?? owed);
  const count = (n: number) => (fasts.known ? digits(n, lang) : '-');
  return (
    <View className="gap-2.5" testID="qada-owed">
      <Text weight="bold" accessibilityRole="header">
        {t('fasting.qadaOwedTitle')}
      </Text>
      <Text variant="small" tone="muted">
        {t('fasting.qadaOwedDetail', { done: count(all.owed - all.left), left: count(all.left) })}
      </Text>
      {fasts.fromPeriods > 0 ? (
        <Text variant="small" testID="qada-from-periods">
          {t('fasting.qadaFromPeriods', {
            count: fasts.fromPeriods,
            n: digits(fasts.fromPeriods, lang),
          })}
        </Text>
      ) : null}
      <View className="flex-row items-center gap-3">
        <IconButton
          icon="minus"
          label={t('fasting.fewer')}
          disabled={(value ?? 0) <= 0}
          onPress={() => step(-1)}
          testID="qada-fewer"
        />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          keyboardType="number-pad"
          maxLength={5}
          selectTextOnFocus
          accessibilityLabel={t('fasting.qadaOwedTitle')}
          className="min-h-tap flex-1 rounded-control border border-border bg-surface/50 px-3 text-center text-ink"
          style={{ fontSize: 18, ...banglaFont(lang) }}
          testID="qada-input"
        />
        <IconButton
          icon="plus"
          label={t('fasting.more')}
          disabled={(value ?? 0) >= MAX_QADA}
          onPress={() => step(1)}
          testID="qada-more"
        />
      </View>
      <Button
        label={t('fasting.save')}
        onPress={() => value !== null && edit.mutate(value)}
        disabled={value === null || value === owed || edit.isPending}
        fill
        testID="qada-save"
      />
      {edit.isError ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {t(offline ? 'salatTracker.needsConnection' : 'fasting.toast.profileFail')}
        </Text>
      ) : null}
      <Text variant="caption" tone="muted">
        {t('fasting.websiteSetup')}
      </Text>
    </View>
  );
}
