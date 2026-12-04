import { formatTime, type DayTimelineEntry, type PrayerKey } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import {
  entryKey,
  FORBIDDEN_WORDS,
  isOpen,
  isPast,
  NAFL_WORDS,
  PRAYER_NAME_KEY,
} from '../logic/timeline';

/**
 * The day in time order (website `PrayerTimeline.tsx`): the five prayers with their ends, sunset, and the
 * forbidden and nafl windows, each window a row that opens to its note, hadith and sunnah.com link.
 */
export function Timeline({
  entries,
  now,
  current,
  next,
  inForbiddenGap,
  expanded,
  onToggle,
}: {
  entries: readonly DayTimelineEntry[];
  now: Date;
  current: PrayerKey | null;
  /** Core's next prayer and its time: a row is the next one only at that instant (after ʿIshāʾ begins the next
   *  Fajr is tomorrow's, which the list does not show; Home's `nextRowId` does the same). */
  next: { id: PrayerKey; time: Date } | null;
  inForbiddenGap: boolean;
  expanded: string | null;
  onToggle: (key: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const time = (d: Date) => digits(formatTime(d), lang);

  return (
    <View className="gap-2" testID="prayer-timeline">
      {entries.map((e) => {
        const key = entryKey(e);
        const past = isPast(e, now);

        if (e.kind === 'prayer') {
          const active = current === e.id && !inForbiddenGap;
          const isNext =
            next?.id === e.id && Math.abs(next.time.getTime() - e.time.getTime()) < 60_000;
          const lit = active || isNext;
          const name = t(PRAYER_NAME_KEY[e.id]);
          const ends = e.finalEndTime
            ? `${time(e.endTime)} (${t('prayerTimes.best')}), ${t('prayerTimes.ishaWindowUntil')}${time(e.finalEndTime)}`
            : time(e.endTime);
          return (
            <View
              key={key}
              testID={`pt-${key}`}
              accessible
              accessibilityLabel={`${name}${active ? `, ${t('prayerTimes.currentBadge')}` : ''}${
                isNext ? `, ${t('prayerTimes.next')}` : ''
              }. ${t('prayerTimes.startsAt')} ${time(e.time)}, ${ends}`}
              className={`min-h-14 flex-row items-center justify-between gap-3 rounded-card border p-4 ${
                active
                  ? 'border-emerald bg-emerald/10'
                  : isNext
                    ? 'border-emerald/40 bg-deep'
                    : past
                      ? 'border-border bg-deep/60 opacity-70'
                      : 'border-border bg-deep'
              }`}
            >
              <View className="flex-1">
                <Text weight="bold" tone={lit ? 'emerald' : 'ink'}>
                  {name}
                </Text>
                {active ? (
                  <Text variant="caption" tone="emerald" weight="semibold" className="uppercase">
                    {t('prayerTimes.currentBadge')}
                  </Text>
                ) : isNext ? (
                  <Text variant="caption" tone="muted" weight="semibold" className="uppercase">
                    {t('prayerTimes.next')}
                  </Text>
                ) : null}
              </View>
              <View className="items-end">
                <Text variant="caption" tone="muted">
                  {t('prayerTimes.startsAt')}
                </Text>
                <Text variant="title" display tabular weight="bold" tone={lit ? 'emerald' : 'ink'}>
                  {time(e.time)}
                </Text>
                <Text variant="caption" tone="muted" tabular>
                  {`→ ${time(e.endTime)}${e.finalEndTime ? ` (${t('prayerTimes.best')})` : ''}`}
                </Text>
                {e.finalEndTime ? (
                  <Text variant="caption" tone="muted" tabular>
                    {`${t('prayerTimes.ishaWindowUntil')}${time(e.finalEndTime)}`}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }

        if (e.kind === 'event') {
          return (
            <View
              key={key}
              testID={`pt-${key}`}
              accessible
              className={`flex-row items-center justify-between gap-3 rounded-control border border-border bg-shade/20 px-4 py-2.5 ${
                past ? 'opacity-70' : ''
              }`}
            >
              <Icon name="sun" size={20} color="gold" />
              <View className="flex-1">
                <Text variant="small" weight="semibold">
                  {t('prayerTimes.sunsetEvent')}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('prayerTimes.sunsetEventNote')}
                </Text>
              </View>
              <Text weight="bold" tabular>
                {time(e.time)}
              </Text>
            </View>
          );
        }

        const forbidden = e.kind === 'forbidden';
        const words = e.kind === 'forbidden' ? FORBIDDEN_WORDS[e.id] : NAFL_WORDS[e.id];
        const open = isOpen(e, now);
        const isExpanded = expanded === key;
        const label = t(words.label);
        return (
          <View
            key={key}
            testID={`pt-${key}`}
            className={`overflow-hidden rounded-card border ${
              forbidden
                ? open
                  ? 'border-danger bg-danger/10'
                  : 'border-danger/40 bg-deep'
                : open
                  ? 'border-emerald bg-emerald/10'
                  : 'border-border bg-deep'
            } ${past ? 'opacity-70' : ''}`}
          >
            <PressableScale
              haptic="select"
              onPress={() => onToggle(key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              accessibilityLabel={`${label}${open ? `, ${t('prayerTimes.nowBadge')}` : ''}, ${time(e.start)} → ${time(e.end)}`}
              className="min-h-12 flex-row items-center gap-3 px-4 py-3"
            >
              <Icon
                name={forbidden ? 'ban' : 'sparkles'}
                size={20}
                color={forbidden ? 'danger' : 'emerald'}
              />
              <View className="flex-1">
                <Text variant="small" weight="bold" tone={forbidden ? 'danger' : 'emerald'}>
                  {open ? `${label} · ${t('prayerTimes.nowBadge')}` : label}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {e.kind === 'nafl' ? NAFL_WORDS[e.id].arabic : t(words.note)}
                </Text>
              </View>
              <View className="items-end">
                <Text variant="caption" tabular>
                  {time(e.start)}
                </Text>
                <Text variant="caption" tone="muted" tabular>
                  {`→ ${time(e.end)}`}
                </Text>
              </View>
              <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="ink" />
            </PressableScale>
            {isExpanded ? (
              <View className="gap-2 border-t border-border px-4 py-3">
                <Text variant="small">{t(words.note)}</Text>
                <Text variant="caption" tone="muted" className="italic">
                  {t(words.hadith)}
                </Text>
                <PressableScale
                  onPress={() => void Linking.openURL(words.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('prayerTimes.viewOnSunnah')}: ${words.url.replace('https://', '')}`}
                  className="min-h-12 flex-row items-center gap-1 self-start"
                >
                  <Icon name="book" size={14} color="gold" />
                  <Text variant="caption" tone="gold" className="underline">
                    {t('prayerTimes.viewOnSunnah')}
                  </Text>
                  <Icon name="external" size={12} color="gold" />
                </PressableScale>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
