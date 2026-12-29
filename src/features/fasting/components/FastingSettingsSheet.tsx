import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import type { ShownFasts } from '../hooks/useFastsToMakeUp';
import { useQadaOwedEdit } from '../hooks/useQadaOwedEdit';
import { parseOwed } from '../logic/page';
import type { FastingSummary } from '../types';
import { KaffarahSettings, VowSettings } from './KaffarahVows';
import { CountInput, SaveError } from './SettingsParts';

/**
 * Fasting settings (owner, 2026-12-23): the Hijri date first, because every day on the page rests on it. It is the
 * same setting as on the Settings screen and the calendar, with one more door. Then the reminders (P7-10) and the qada fasts owed (web
 * `FastingSettingsSheet`), kaffarah and vows (owner, 2026-12-29).
 */
export function FastingSettingsSheet({
  visible,
  onClose,
  fasts,
  debts,
}: {
  visible: boolean;
  onClose: () => void;
  /** The fasts to make up; null for a guest or before the entered number is read. */
  fasts: ShownFasts | null;
  /** The kaffarah and the vows; null for a guest or before they are read. */
  debts: Pick<FastingSummary, 'profile' | 'kaffarah'> | null;
}) {
  const { t } = useTranslation();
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
        <FastingReminderSettings onLeave={onClose} />
        {/* A new key when the server's count changes, so the draft starts from it. */}
        {fasts ? <QadaOwed key={fasts.entered} fasts={fasts} /> : null}
        {debts ? <KaffarahSettings summary={debts} /> : null}
        {debts ? <VowSettings vows={debts.profile.vows} /> : null}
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
          {t('app.fasting.countedByItself', {
            n: digits(fasts.fromPeriods, lang),
          })}
        </Text>
      ) : null}
      <CountInput
        label={t('fasting.qadaOwedTitle')}
        typed={typed}
        onTyped={setTyped}
        value={value}
        onStep={step}
        testID="qada"
      />
      <Button
        label={t('fasting.save')}
        onPress={() => value !== null && edit.mutate(value)}
        disabled={value === null || value === owed || edit.isPending}
        fill
        testID="qada-save"
      />
      <SaveError error={edit.error} />
    </View>
  );
}
