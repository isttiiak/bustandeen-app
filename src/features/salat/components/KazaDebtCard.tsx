import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';
import { Switch } from '@/ui/Inputs';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { PRAYER_IDS, type PrayerId, type SalatDebt } from '../types';

/**
 * The kaza debt summary (the website's SalatKazaDebtCard): how many prayers are owed, since when, and the
 * "Count kaza debt" switch. Editing the counts and the quick-mark dates come with P4-07.
 */
export function KazaDebtCard({
  debt,
  counting,
  since,
  names,
  expanded,
  onToggle,
  onCounting,
  lang,
}: {
  debt: SalatDebt;
  counting: boolean;
  /** Already formatted. */
  since: string | null;
  names: Record<PrayerId, string>;
  expanded: boolean;
  onToggle: () => void;
  onCounting: (v: boolean) => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const owed = debt.totalOwed > 0;
  const summary = [
    owed
      ? t('salatTracker.kazaDebtOwed', { count: digits(debt.totalOwed, lang) })
      : t('salatTracker.kazaDebtNone'),
    !counting ? t('salatTracker.kazaCountingOffShort') : null,
    since ? t('salatTracker.kazaDebtSince', { date: since }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      className={`overflow-hidden rounded-card border ${owed ? 'border-gold/40 bg-gold/5' : 'border-border bg-deep'}`}
      testID="kaza-debt"
    >
      <PressableScale
        haptic="select"
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${t('salatTracker.kazaDebtTitle')}, ${summary}`}
        className="min-h-[48px] flex-row items-center gap-3 p-4"
      >
        <View
          className={`h-10 w-10 items-center justify-center rounded-full border ${owed ? 'border-gold/60' : 'border-border'}`}
        >
          <Icon name="clock" size={20} color={owed ? 'gold' : 'ink'} />
        </View>
        <View className="flex-1">
          <Text weight="bold" tone={owed ? 'gold' : 'ink'}>
            {t('salatTracker.kazaDebtTitle')}
          </Text>
          <Text variant="small" tone="muted">
            {summary}
          </Text>
        </View>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color="ink" />
      </PressableScale>

      {expanded ? (
        <Animated.View
          entering={reduce ? undefined : FadeIn.duration(180)}
          className="gap-3 border-t border-border px-4 py-3"
        >
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text variant="small" weight="semibold">
                {t('salatTracker.kazaCountingLabel')}
              </Text>
              <Text variant="caption" tone="muted">
                {counting
                  ? t('salatTracker.kazaCountingOnHint')
                  : t('salatTracker.kazaCountingOffHint')}
              </Text>
            </View>
            <Switch
              value={counting}
              onValueChange={onCounting}
              label={t('salatTracker.kazaCountingLabel')}
            />
          </View>
          <Text variant="caption" tone="muted" weight="semibold">
            {t('salatTracker.kazaPerPrayer')}
          </Text>
          <View className="flex-row gap-2">
            {PRAYER_IDS.map((id) => {
              const n = debt.owed[id];
              return (
                <View
                  key={id}
                  className={`flex-1 items-center gap-0.5 rounded-control border py-2 ${n > 0 ? 'border-gold/40' : 'border-border'}`}
                  accessible
                  accessibilityLabel={`${names[id]}: ${digits(n, lang)}`}
                >
                  <Text variant="lead" weight="bold" tabular tone={n > 0 ? 'gold' : 'muted'}>
                    {digits(n, lang)}
                  </Text>
                  <Text variant="caption" tone="muted" tight numberOfLines={1}>
                    {names[id]}
                  </Text>
                </View>
              );
            })}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
