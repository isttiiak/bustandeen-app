import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { monthCells, shiftMonth } from '@/features/salat/logic/calendar';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { civil, dayText, weekdayName } from '../logic/text';

const ACCENT = {
  emerald: { on: 'border-2 border-emerald bg-emerald/15', today: 'border border-emerald/40' },
  pink: { on: 'border-2 border-pink bg-pink/15', today: 'border border-pink/40' },
};

/** A date: its value in a field, and a month to pick from while it is open. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  today,
  disabled = false,
  accent = 'emerald',
  testID,
}: {
  label: string;
  value: string | null;
  onChange: (day: string) => void;
  min?: string;
  max: string;
  today: string;
  disabled?: boolean;
  accent?: keyof typeof ACCENT;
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
        <Icon name="calendar" size={20} color={accent} />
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
                    className={`min-h-tap items-center justify-center rounded-control ${on ? ACCENT[accent].on : d === today ? ACCENT[accent].today : ''} ${can ? '' : 'opacity-25'}`}
                  >
                    <Text variant="small" weight="bold" tone={on ? accent : 'ink'} tight>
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
