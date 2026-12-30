import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useChosen } from '@/ui/chosen';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/**
 * Dates that are not counted as missed, to open and confirm (the website's SalatConfirmDays): the two around the
 * change for someone who used the Hijri day before web v5.196.0 (`switch`), or those that waited for a check-in when
 * auto-mark was turned off (`auto`). Gone once none of their prayers is open.
 */
export function ConfirmDays({
  reason,
  dates,
  selected,
  label,
  onPick,
}: {
  reason: 'switch' | 'auto';
  /** The debt's `confirmDates` for this reason. */
  dates: readonly string[];
  selected: string;
  /** "Wednesday, 25 Nov", already formatted. */
  label: (date: string) => string;
  onPick: (date: string) => void;
}) {
  const chosen = useChosen()('emerald');
  const { t } = useTranslation();
  if (dates.length === 0) return null;
  return (
    <View
      className="gap-2 rounded-card border border-gold/40 bg-deep px-4 py-3"
      testID={reason === 'auto' ? 'confirm-days-auto' : 'confirm-days'}
    >
      <Text weight="bold" accessibilityRole="header">
        {t('confirmDays.title')}
      </Text>
      <Text variant="small" tone="muted">
        {t(reason === 'auto' ? 'confirmDays.autoBody' : 'confirmDays.body')}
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
              className={`min-h-[48px] justify-center rounded-control border px-3 ${on ? chosen.box : 'border-border bg-surface'}`}
              testID={`confirm-day-${d}`}
            >
              <Text variant="small" weight="semibold" tone={on ? chosen.text : 'muted'}>
                {label(d)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
