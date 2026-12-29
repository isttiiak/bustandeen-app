import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import type { PrayerId } from '../types';
import { PrayerMark, type MarkKind } from './PrayerMark';

export interface HeroMark {
  id: PrayerId;
  name: string;
  kind: MarkKind;
  /** Spoken state: "Done", "Not logged, counted as owed", ... */
  state: string;
}

/**
 * The Salat tab's one arch: the day, its Hijri date, and a leaf per prayer that fills as
 * the day is prayed. Tapping a leaf is not an action: marking happens on the cards below.
 */
export function SalatHero({
  title,
  dateLine,
  hijri,
  marks,
  prayed,
  hideMarks,
  lang,
}: {
  title: string;
  dateLine: string;
  hijri: string | null;
  marks: HeroMark[];
  prayed: number;
  /** Her whole Rayhanah day, or a past day before her days are known. */
  hideMarks: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const excused = marks.every((m) => m.kind === 'excused');
  const all = prayed === 5 && !excused;
  return (
    <ArchHero testID="salat-hero">
      <View className="items-center" accessible accessibilityRole="header">
        <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
          {title}
        </Text>
        <Text variant="small" tone="hero" fullWidth className="self-stretch text-center opacity-80">
          {dateLine}
        </Text>
        {hijri ? (
          <Text variant="caption" tone="heroGold" fullWidth className="self-stretch text-center">
            {hijri}
          </Text>
        ) : null}
      </View>

      {hideMarks ? null : (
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
                <Text
                  variant="caption"
                  tone="hero"
                  tight
                  numberOfLines={1}
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                  className="opacity-80"
                >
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
            {excused
              ? t('salatTracker.excusedPrayer')
              : all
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
