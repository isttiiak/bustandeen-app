import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import type { ShownFasts } from '../hooks/useFastsToMakeUp';
import { useQadaOwedEdit } from '../hooks/useQadaOwedEdit';
import { parseOwed } from '../logic/page';
import { CountInput, SaveError } from './SettingsParts';

/** Edits the entered number only. Her days of Ramadan are added by themselves and never belong in it. */
export function QadaOwed({ fasts }: { fasts: ShownFasts }) {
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
