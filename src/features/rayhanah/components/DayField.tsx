import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { DateField as MonthField } from '@/features/events/components/DateField';
import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import { Answer } from './Questions';

/** The date field in the colour of these pages. */
export const DateField = (props: Omit<ComponentProps<typeof MonthField>, 'accent'>) => (
  <MonthField {...props} accent="pink" />
);

/** Today, yesterday and the day before as one tap each, and any earlier date (web `CycleDayPicker`). */
export function DayPick({
  ask,
  dateLabel,
  value,
  onChange,
  min,
  today,
  testID,
}: {
  ask: string;
  dateLabel: string;
  value: string;
  onChange: (day: string) => void;
  min?: string;
  today: string;
  testID: string;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const near = [today, addDays(today, -1), addDays(today, -2)];
  const names = [t('rayhanah.today'), t('rayhanah.yesterday'), null];
  return (
    <View className="gap-3">
      <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={ask}>
        <Text weight="bold" fullWidth>
          {ask}
        </Text>
        <View className="flex-row gap-2">
          {near.map((d, i) => (
            <Answer
              key={d}
              center
              label={[names[i], dayText(d, lang)].filter(Boolean).join('\n')}
              on={value === d}
              disabled={!!min && d < min}
              onPress={() => onChange(d)}
              testID={`${testID}-near-${i}`}
            />
          ))}
        </View>
      </View>
      <DateField
        label={dateLabel}
        value={value}
        onChange={onChange}
        min={min}
        max={today}
        today={today}
        testID={testID}
      />
    </View>
  );
}
