import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

import type { DayMode } from '../logic/ramadan';
import { CardTitle } from './parts';

const MODES = [
  { mode: 'maghrib', label: 'ramadanDay.hijri', detail: 'ramadanDay.hijriDetail' },
  { mode: 'fajr', label: 'ramadanDay.fajr', detail: 'ramadanDay.fajrDetail' },
  { mode: 'midnight', label: 'ramadanDay.midnight', detail: 'ramadanDay.midnightDetail' },
] as const satisfies readonly { mode: DayMode; label: string; detail: string }[];

/** Ramadan begins: the Hijri day is offered, never switched on silently (owner, 2026-12-23). It moves only the
 *  counter day; the five prayers and the fast keep their own dates (CLAUDE.md rule 5). */
export function RamadanDayOffer({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 border-gold/40 p-4" testID="ramadan-day-offer">
      <CardTitle mark={<Icon name="moon" size={20} color="gold" />}>
        {t('ramadanDay.offerTitle')}
      </CardTitle>
      <Text variant="small">{t('ramadanDay.offerBody')}</Text>
      <Text variant="caption" tone="muted">
        {t('ramadanDay.unchanged')}
      </Text>
      <View className="gap-2">
        <Button
          label={t('ramadanDay.offerYes')}
          onPress={() => onAnswer(true)}
          fill
          testID="ramadan-day-yes"
        />
        <Button
          label={t('ramadanDay.offerNo')}
          variant="secondary"
          onPress={() => onAnswer(false)}
          fill
          testID="ramadan-day-no"
        />
      </View>
    </Card>
  );
}

/** Ramadan is over, for someone who took the offer: stay or go back. The earlier choice is already selected. */
export function RamadanDayAfter({
  before,
  onSave,
}: {
  before: DayMode;
  onSave: (mode: DayMode) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState(before);
  return (
    <Card className="gap-3 border-gold/40 p-4" testID="ramadan-day-after">
      <CardTitle mark={<Icon name="moon" size={20} color="gold" />}>
        {t('ramadanDay.afterTitle')}
      </CardTitle>
      <Text variant="small">{t('ramadanDay.afterBody')}</Text>
      <View className="gap-2" accessibilityRole="radiogroup">
        {MODES.map((m) => (
          <Option
            key={m.mode}
            label={m.mode === before ? `${t(m.label)} (${t('ramadanDay.before')})` : t(m.label)}
            description={t(m.detail)}
            selected={mode === m.mode}
            onPress={() => setMode(m.mode)}
            testID={`ramadan-after-${m.mode}`}
          />
        ))}
      </View>
      <Button
        label={t('ramadanDay.save')}
        onPress={() => onSave(mode)}
        fill
        testID="ramadan-after-save"
      />
    </Card>
  );
}
