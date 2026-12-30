import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { Appear, CardLight, Ripple } from '@/ui/Moments';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import type { SalatMoment } from '../hooks/useSalatMoment';
import { ALL_AT, hasLanded, WAVE_AT, WAVE_MS } from '../logic/moments';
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
  moment = null,
  lang,
}: {
  title: string;
  dateLine: string;
  hijri: string | null;
  marks: HeroMark[];
  prayed: number;
  /** Her whole Rayhanah day, or a past day before her days are known. */
  hideMarks: boolean;
  /** The person has just marked a prayer below: its leaf answers, once. */
  moment?: SalatMoment | null;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const excused = marks.every((m) => m.kind === 'excused');
  const all = prayed === 5 && !excused;
  // The light of all five: leaf by leaf, then once round the arch.
  const wave = moment?.all && all ? moment : null;
  const hero = (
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
            {marks.map((m, i) => (
              <View
                key={m.id}
                className="flex-1 items-center gap-1"
                accessible
                accessibilityLabel={t('salatTracker.markA11y', { prayer: m.name, state: m.state })}
              >
                <View className="h-7 w-7">
                  {moment?.prayer === m.id && moment.kind === 'done' && m.kind === 'done' ? (
                    <Ripple key={`ring-${moment.id}`} delay={60} color="hero-gold" />
                  ) : null}
                  {wave ? (
                    <Ripple
                      key={`all-${wave.id}`}
                      delay={WAVE_AT + (WAVE_MS * 0.5 * i) / 4}
                      color="hero-gold"
                    />
                  ) : null}
                  {moment?.prayer === m.id && hasLanded(moment.kind, m.kind) ? (
                    <Appear key={moment.id}>
                      <PrayerMark kind={m.kind} size={28} />
                    </Appear>
                  ) : (
                    <PrayerMark kind={m.kind} size={28} />
                  )}
                </View>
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
  return (
    <View>
      {hero}
      {wave ? <CardLight key={wave.id} shape="arch" delay={ALL_AT} color="hero-gold" /> : null}
    </View>
  );
}
