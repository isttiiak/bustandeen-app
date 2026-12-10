import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/**
 * For someone who used the Hijri day before web v5.196.0 (the website's SalatConfirmDays): the dates around the
 * change, which are not counted as missed, to open and confirm. Gone once none of their prayers is open.
 */
export function ConfirmDays({
  dates,
  selected,
  label,
  onPick,
}: {
  /** The debt's `confirmDates`. */
  dates: readonly string[];
  selected: string;
  /** "Wednesday, 25 Nov", already formatted. */
  label: (date: string) => string;
  onPick: (date: string) => void;
}) {
  const { t } = useTranslation();
  if (dates.length === 0) return null;
  return (
    <View
      className="gap-2 rounded-card border border-gold/40 bg-deep px-4 py-3"
      testID="confirm-days"
    >
      <Text weight="bold" accessibilityRole="header">
        {t('confirmDays.title')}
      </Text>
      <Text variant="small" tone="muted">
        {t('confirmDays.body')}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {dates.map((d) => {
          const on = d === selected;
          return (
            <PressableScale
              key={d}
              haptic="select"
              onPress={() => onPick(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className={`min-h-[48px] justify-center rounded-control border px-3 ${on ? 'border-emerald bg-emerald/15' : 'border-border bg-surface'}`}
              testID={`confirm-day-${d}`}
            >
              <Text variant="small" weight="semibold" tone={on ? 'ink' : 'muted'}>
                {label(d)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
