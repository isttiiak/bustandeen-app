import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil, weekdayName } from '@/features/events/logic/text';
import { monthCells, shiftMonth } from '@/features/salat/logic/calendar';
import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import { Answer } from './Questions';

/** A date: its value in a field, and a month to pick from while it is open. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  today,
  disabled = false,
  testID,
}: {
  label: string;
  value: string | null;
  onChange: (day: string) => void;
  min?: string;
  max: string;
  today: string;
  disabled?: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const first = (value ?? (max < today ? max : today)).slice(0, 7);
  const [month, setMonth] = useState(first);
  const shown = value ? dayText(value, lang, value.slice(0, 4) !== today.slice(0, 4)) : '–';
  return (
    <View className={`gap-1.5 ${disabled ? 'opacity-50' : ''}`}>
      <Text variant="small" weight="bold" tone="muted">
        {label}
      </Text>
      <PressableScale
        haptic="select"
        disabled={disabled}
        onPress={() => {
          setMonth(first);
          setOpen(!open);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled }}
        accessibilityLabel={value ? `${label}, ${shown}` : label}
        testID={testID}
        className="min-h-tap flex-row items-center justify-between gap-2 rounded-control border border-border bg-surface/50 px-3 py-2"
      >
        <Text weight="bold" tone={value ? 'ink' : 'muted'}>
          {shown}
        </Text>
        <Icon name="calendar" size={20} color="pink" />
      </PressableScale>
      {open && !disabled ? (
        <View className="gap-1 rounded-control border border-border bg-surface/50 p-2">
          <View className="flex-row items-center justify-between">
            <IconButton
              icon="chevron-start"
              label={t('salatTracker.prevMonth')}
              disabled={!!min && month <= min.slice(0, 7)}
              onPress={() => setMonth(shiftMonth(month, -1))}
              testID={`${testID}-prev`}
            />
            <Text weight="bold" accessibilityLiveRegion="polite">
              {civil(`${month}-01`, lang, { month: 'long', year: 'numeric' })}
            </Text>
            <IconButton
              icon="chevron-end"
              label={t('salatTracker.nextMonth')}
              disabled={month >= max.slice(0, 7)}
              onPress={() => setMonth(shiftMonth(month, 1))}
              testID={`${testID}-next`}
            />
          </View>
          <View
            className="flex-row"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {[0, 1, 2, 3, 4, 5, 6].map((w) => (
              <Text key={w} variant="caption" tone="muted" className="flex-1 text-center">
                {weekdayName(w, lang, 'short')}
              </Text>
            ))}
          </View>
          <View className="flex-row flex-wrap">
            {monthCells(month).map((d, i) => {
              if (!d) return <View key={`b${i}`} className="w-[14.28%]" />;
              const can = d <= max && (!min || d >= min);
              const on = d === value;
              return (
                <View key={d} className="w-[14.28%] p-0.5">
                  <PressableScale
                    haptic="select"
                    disabled={!can}
                    onPress={() => {
                      onChange(d);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: !can }}
                    accessibilityLabel={civil(d, lang, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })}
                    testID={`${testID}-${d}`}
                    className={`min-h-tap items-center justify-center rounded-control ${on ? 'border-2 border-pink bg-pink/15' : d === today ? 'border border-pink/40' : ''} ${can ? '' : 'opacity-25'}`}
                  >
                    <Text variant="small" weight="bold" tone={on ? 'pink' : 'ink'} tight>
                      {digits(Number(d.slice(8)), lang)}
                    </Text>
                  </PressableScale>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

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
