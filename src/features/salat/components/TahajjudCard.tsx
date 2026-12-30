import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useChosen } from '@/ui/chosen';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { MAX_RAKAT, MIN_RAKAT } from '../logic/nafl';

/**
 * Tahajjud, kept by night (the website's SalatTahajjudCard). From Isha to Fajr it is Tonight's card, beside the
 * still-open Isha; otherwise the night of the date on screen. It says nothing about when the last third begins.
 */
export function TahajjudCard({
  heading,
  note,
  rakat,
  done,
  waiting,
  onDone,
  onRakat,
  lang,
}: {
  /** "Tonight · Friday, 11 Dec" or "Night of …", already formatted. */
  heading: string;
  /** When it was prayed, or "One night counts once", with the streak. */
  note: string;
  rakat: number;
  done: boolean;
  waiting: boolean;
  onDone: () => void;
  onRakat: (next: number) => void;
  lang: Lang;
}) {
  const { card: shadow } = useElevation();
  const on = useChosen()('info');
  const { t } = useTranslation();
  const title = t('salatNames.tahajjud');
  return (
    <View
      className={`overflow-hidden rounded-card border ${done ? 'border-info/40 bg-info/10' : 'border-border bg-deep'}`}
      style={shadow}
      testID="tahajjud-card"
    >
      <Text variant="caption" weight="bold" tone="info" className="px-4 pt-3">
        {heading}
      </Text>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <View
          className={`h-10 w-10 items-center justify-center rounded-full border ${done ? 'border-info/50' : 'border-border'}`}
        >
          <Icon name="moon" size={20} color={done ? 'info' : 'ink'} />
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row flex-wrap items-center gap-x-2">
            <Text weight="bold" accessibilityRole="header">
              {title}
            </Text>
            {waiting ? (
              <View className="flex-row items-center gap-1">
                <Icon name="cloud" size={12} color="ink" />
                <Text variant="caption" tone="muted">
                  {t('salatTracker.willSync')}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="small" tone="muted">
            {note}
          </Text>
        </View>
        <PressableScale
          haptic="select"
          onPress={onDone}
          accessibilityRole="button"
          accessibilityState={{ selected: done }}
          accessibilityLabel={`${title}, ${heading}, ${done ? t('salatTracker.done') : t('salatTracker.markDone')}`}
          className={`min-h-[48px] flex-row items-center gap-1 rounded-control border px-3 ${done ? on.box : 'border-edge bg-deep'}`}
          testID="tahajjud-done"
        >
          {done ? <Icon name="check" size={14} color={on.icon} /> : null}
          <Text variant="small" weight="bold" tone={done ? on.text : 'muted'} tight>
            {done ? t('salatTracker.done') : t('salatTracker.markDone')}
          </Text>
        </PressableScale>
      </View>
      {done ? (
        <View className="flex-row items-center justify-end gap-2 px-4 pb-3">
          <Step
            icon="minus"
            label={t('tahajjud.fewer')}
            disabled={rakat <= MIN_RAKAT}
            onPress={() => onRakat(rakat - 2)}
          />
          <Text variant="small" weight="bold" tone="info" tabular>
            {t('salatTracker.rakatCount', { count: digits(rakat, lang) })}
          </Text>
          <Step
            icon="plus"
            label={t('tahajjud.more')}
            disabled={rakat >= MAX_RAKAT}
            onPress={() => onRakat(rakat + 2)}
          />
        </View>
      ) : null}
    </View>
  );
}

function Step({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={label}
      className={`h-[48px] w-[48px] items-center justify-center rounded-control border border-edge bg-deep ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon name={icon} size={16} color="ink" />
    </PressableScale>
  );
}
