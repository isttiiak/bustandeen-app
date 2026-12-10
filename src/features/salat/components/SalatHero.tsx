import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { PrayerId } from '../types';
import { PrayerMark, type MarkKind } from './PrayerMark';

export interface HeroMark {
  id: PrayerId;
  name: string;
  kind: MarkKind;
  /** Spoken state: "Done", "Not logged, counted as owed", ... */
  state: string;
}

function NavButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'chevron-start' | 'chevron-end';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      className={`h-[48px] w-[48px] items-center justify-center rounded-full border border-border bg-deep/40 ${disabled ? 'opacity-30' : ''}`}
    >
      <Icon name={icon} size={20} color="hero-ink" mirrorInRtl />
    </PressableScale>
  );
}

/**
 * The Salat tab's one arch: the day (with previous / next), its Hijri date, and a leaf per prayer that fills as
 * the day is prayed. Tapping a leaf is not an action: marking happens on the cards below.
 */
export function SalatHero({
  title,
  dateLine,
  hijri,
  marks,
  prayed,
  excusedDay,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
  lang,
  sampleLabel,
}: {
  title: string;
  dateLine: string;
  hijri: string | null;
  marks: HeroMark[];
  prayed: number;
  excusedDay: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  lang: Lang;
  sampleLabel?: string;
}) {
  const { t } = useTranslation();
  const all = prayed === 5;
  return (
    <ArchHero testID="salat-hero">
      <View className="items-center gap-0.5">
        {sampleLabel ? (
          <View className="mb-1 rounded-full border border-hero-gold/50 px-2 py-0.5">
            <Text variant="caption" tone="heroGold" tight weight="semibold">
              {sampleLabel}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="flex-row items-center gap-2">
        <NavButton
          icon="chevron-start"
          label={t('salatTracker.previousDay')}
          disabled={!canGoPrev}
          onPress={onPrev}
        />
        <View className="flex-1 items-center" accessible accessibilityRole="header">
          <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
            {title}
          </Text>
          <Text
            variant="small"
            tone="hero"
            fullWidth
            className="self-stretch text-center opacity-80"
          >
            {dateLine}
          </Text>
          {hijri ? (
            <Text variant="caption" tone="heroGold" fullWidth className="self-stretch text-center">
              {hijri}
            </Text>
          ) : null}
        </View>
        <NavButton
          icon="chevron-end"
          label={t('salatTracker.nextDay')}
          disabled={!canGoNext}
          onPress={onNext}
        />
      </View>

      {excusedDay ? null : (
        <View className="mt-4 border-t border-hero-ink/15 pt-4">
          <View className="flex-row justify-between">
            {marks.map((m) => (
              <View
                key={m.id}
                className="flex-1 items-center gap-1"
                accessible
                accessibilityLabel={t('salatTracker.markA11y', { prayer: m.name, state: m.state })}
              >
                <PrayerMark kind={m.kind} size={28} />
                <Text variant="caption" tone="hero" tight numberOfLines={1} className="opacity-80">
                  {m.name}
                </Text>
              </View>
            ))}
          </View>
          <Text
            variant="small"
            tone={all ? 'heroGold' : 'hero'}
            weight={all ? 'semibold' : 'regular'}
            fullWidth
            className="mt-3 self-stretch text-center"
          >
            {all
              ? t('salatTracker.allCompleted')
              : t('salatTracker.prayedOfFive', {
                  done: digits(prayed, lang),
                  total: digits(5, lang),
                })}
          </Text>
        </View>
      )}
    </ArchHero>
  );
}
