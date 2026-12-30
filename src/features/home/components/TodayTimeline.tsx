import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { SalatMoment } from '@/features/salat/hooks/useSalatMoment';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { DrawnCheck, Ripple } from '@/ui/Moments';
import { easeOut, useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { TimelinePrayer, TimelineStatus } from '../logic/todayTimeline';

export interface TimelineItem {
  id: TimelinePrayer;
  name: string;
  time: string;
  status: TimelineStatus;
  /** Its own time is over (Fajr, from sunrise to Dhuhr): it no longer says "Now". */
  over: boolean;
  /** Rayhanah: while pending it reads "Excused". */
  excused: boolean;
  /** "Mark Done" (web `canMarkFromHome`). */
  canMark: boolean;
  /** One-tap "Kaza" once the prayer's own time is over (web `canKazaFromHome`). */
  canKaza: boolean;
  /** "Waiting to sync": the mark is in the outbox. */
  waiting: boolean;
}

/**
 * "Today's salat" on Home: only the prayer that is on now, to mark with one tap (owner, 2026-12-30; it showed all five, as
 * the web's `components/home/TodayTimeline.tsx` does). Mark Done and Open Salat; when its own time is over and it is still
 * unmarked or Miss, also a one-tap Kaza (never Isha). The other prayers, Miss, qasr, jam' and past days are on the Salat
 * tab. Once it is Done or Kaza the card closes to one line; the arch and the Tracker card still open the Salat tab.
 */
export function TodayTimeline({
  item,
  onDone,
  onKaza,
  onOpenSalat,
  moment = null,
}: {
  item: TimelineItem;
  onDone: (id: TimelinePrayer) => void;
  onKaza: (id: TimelinePrayer) => void;
  onOpenSalat: () => void;
  /** The person has just marked a prayer here: its check is drawn, once. */
  moment?: SalatMoment | null;
}) {
  const { t } = useTranslation();

  const tagOf = (): { label: string; tone: 'emerald' | 'gold' | 'danger' | 'muted' } | null => {
    if (item.excused && item.status === 'pending')
      return { label: t('home.excused'), tone: 'muted' };
    if (item.status === 'completed') return { label: t('home.timelineDone'), tone: 'emerald' };
    if (item.status === 'kaza') return { label: t('home.timelineKaza'), tone: 'gold' };
    if (item.status === 'missed') return { label: t('home.timelineMiss'), tone: 'danger' };
    return null;
  };
  const tagBorder = {
    emerald: 'border-emerald/50',
    gold: 'border-gold/50',
    danger: 'border-danger/50',
    muted: 'border-border',
  };

  const done = item.status === 'completed' || item.status === 'kaza';
  const tag = tagOf();
  const mine = done && moment?.prayer === item.id ? moment : null;

  return (
    <View testID="today-timeline">
      <Text
        variant="small"
        tone="muted"
        weight="semibold"
        accessibilityRole="header"
        className="mb-2"
      >
        {t('home.timelineTitle')}
      </Text>
      {/* A new key for each prayer, so nothing of the last one stays. */}
      <View key={item.id} className="relative ps-7" testID={`timeline-${item.id}`}>
        <View
          className={`absolute start-0 top-3.5 h-5 w-5 items-center justify-center rounded-full border-2 border-emerald ${
            done ? 'bg-emerald' : 'bg-surface'
          }`}
          pointerEvents="none"
        >
          {mine?.kind === 'done' ? <Ripple key={mine.id} delay={60} color="emerald" /> : null}
          {done ? <DrawnCheck animate={!!mine} size={12} color="on-color" /> : null}
        </View>
        <View className="rounded-card border border-emerald/50 bg-surface px-4 py-2.5">
          <View className="min-h-[28px] flex-row items-center justify-between gap-2">
            <View className="shrink flex-row items-center gap-2">
              <Text weight="semibold">{item.name}</Text>
              {item.over ? null : (
                <Text variant="caption" tone="gold" weight="bold">
                  {t('home.timelineNow')}
                </Text>
              )}
            </View>
            <View className="flex-row items-center gap-2">
              {item.waiting ? <Icon name="cloud" size={14} color="ink" /> : null}
              {item.canKaza ? (
                // A 48 dp target with the tag-sized pill inside; the negative margin keeps the row's height.
                <PressableScale
                  onPress={() => onKaza(item.id)}
                  haptic="select"
                  accessibilityRole="button"
                  accessibilityLabel={t('home.timelineKazaAria', { prayer: item.name })}
                  containerClassName="-my-3 min-h-tap min-w-tap items-center justify-center"
                  className="rounded-full border border-gold bg-gold/25 px-3 py-1"
                  testID={`timeline-kaza-${item.id}`}
                >
                  <Text variant="caption" tone="gold" weight="bold">
                    {t('home.timelineKaza')}
                  </Text>
                </PressableScale>
              ) : tag ? (
                <View className={`rounded-full border px-2 py-0.5 ${tagBorder[tag.tone]}`}>
                  <Text variant="caption" tone={tag.tone} weight="bold">
                    {tag.label}
                  </Text>
                </View>
              ) : null}
              <Text variant="small" tone="muted" weight="semibold" tabular>
                {item.time}
              </Text>
            </View>
          </View>
          {mine?.kind === 'done' ? <ClosingButtons key={mine.id} /> : null}
          {!done ? (
            <View className="mt-2 flex-row gap-2">
              {item.canMark ? (
                <View className="flex-1">
                  <Button
                    fill
                    haptic="medium"
                    label={t('home.timelineMarkDone')}
                    onPress={() => onDone(item.id)}
                    testID={`timeline-done-${item.id}`}
                  />
                </View>
              ) : null}
              <View className="flex-1">
                <Button
                  fill
                  variant="secondary"
                  label={t('home.timelineOpenSalat')}
                  onPress={onOpenSalat}
                />
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** When the two buttons have gone and the card is one line. */
const CLOSE_AT = 620;
const CLOSE_MS = 260;

/** The two buttons as the tap left them, only to look at: the words "Mark Done" have become a check, then the row folds
 *  away. With reduce motion the card is one line at once. */
function ClosingButtons() {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const [height, setHeight] = useState(0);
  const p = useSharedValue(0);
  useEffect(() => {
    if (height > 0)
      p.set(withDelay(CLOSE_AT, withTiming(1, { duration: CLOSE_MS, easing: easeOut })));
  }, [height, p]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - 2 * p.get()),
    ...(height > 0 ? { height: height * (1 - p.get()) } : null),
  }));
  if (reduce) return null;
  return (
    <Animated.View
      testID="timeline-closing"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="overflow-hidden"
      style={style}
    >
      <View
        className="flex-row gap-2 pt-2"
        onLayout={(e) => {
          const measured = e.nativeEvent.layout.height;
          setHeight((h) => h || measured);
        }}
      >
        <View className="flex-1">
          <View className="min-h-tap items-center justify-center rounded-control border border-emerald bg-emerald-dim">
            <DrawnCheck animate size={22} color="on-color" />
          </View>
        </View>
        <View className="flex-1">
          <View className="min-h-tap items-center justify-center rounded-control border border-edge bg-deep px-4">
            <Text tight weight="bold" className="text-center">
              {t('home.timelineOpenSalat')}
            </Text>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}
