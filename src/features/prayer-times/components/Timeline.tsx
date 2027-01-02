import { formatTime, type DayTimelineEntry, type PrayerKey } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { isLightTheme } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { useRaised } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { AsrStillOpenNote } from './AsrStillOpen';
import {
  entryKey,
  FORBIDDEN_WORDS,
  isOpen,
  isPast,
  NAFL_WORDS,
  PRAYER_NAME_KEY,
} from '../logic/timeline';

/** A row that is over: a quieter card (no fill, a fainter border), its text at full strength. The website fades the
 *  whole row to 70%, which takes small muted text below readable contrast (doc 06: 50% ink is decoration only);
 *  the owner chose readable text (2026-12-04). */
const PAST_CARD = 'border-border/50 bg-transparent';
/** On a light page a bare outline reads as empty paper, so it keeps a pale face (owner's phone test, 2026-12-28). */
const PAST_CARD_LIGHT = 'border-border bg-deep/70';

/** The colour of a row's kind at its edge: prayers green, windows for nafl gold, forbidden times red. */
function Stripe({ className }: { className: string }) {
  return <View className={`absolute bottom-3 start-0 top-3 w-1 rounded-full ${className}`} />;
}

/**
 * The day in time order (website `PrayerTimeline.tsx`): the five prayers with their ends, sunset, and the
 * forbidden and nafl windows, each window a row that opens to its note, hadith and sunnah.com link.
 */
export function Timeline({
  entries,
  now,
  current,
  next,
  currentEnded,
  expanded,
  onToggle,
}: {
  entries: readonly DayTimelineEntry[];
  now: Date;
  current: PrayerKey | null;
  /** Core's next prayer and its time: a row is the next one only at that instant (after ʿIshāʾ begins the next
   *  Fajr is tomorrow's, which the list does not show; Home's `nextRowId` does the same). */
  next: { id: PrayerKey; time: Date } | null;
  /** From sunset until Maghrib begins: ʿAṣr is over. */
  currentEnded: boolean;
  expanded: string | null;
  onToggle: (key: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const time = (d: Date) => digits(formatTime(d), lang);
  // Rows still to come stand off the page (a lighter fill, a clear border, a shadow); the lit row glows; rows
  // that are over stay flat and quiet.
  const raised = useRaised();
  const { theme } = useTheme();
  const pastCard = isLightTheme(theme) ? PAST_CARD_LIGHT : PAST_CARD;
  const glowEmerald = useRaised('emerald');
  const glowDanger = useRaised('danger');

  return (
    <View className="gap-2" testID="prayer-timeline">
      {entries.map((e) => {
        const key = entryKey(e);
        const past = isPast(e, now);

        if (e.kind === 'prayer') {
          const active = current === e.id && !currentEnded;
          const isNext =
            next?.id === e.id && Math.abs(next.time.getTime() - e.time.getTime()) < 60_000;
          const lit = active || isNext;
          const name = t(PRAYER_NAME_KEY[e.id]);
          const first = e.id === 'isha' ? t('prayerTimes.betterBefore') : t('prayerTimes.best');
          const ends = e.finalEndTime
            ? `${time(e.endTime)} (${first}), ${t('prayerTimes.ishaWindowUntil')}${time(e.finalEndTime)}`
            : time(e.endTime);
          return (
            <View
              key={key}
              testID={`pt-${key}`}
              accessible
              accessibilityLabel={`${name}${active ? `, ${t('prayerTimes.currentBadge')}` : ''}${
                isNext ? `, ${t('prayerTimes.next')}` : ''
              }. ${t('prayerTimes.startsAt')} ${time(e.time)}, ${ends}`}
              style={active ? glowEmerald.shadow : past ? undefined : raised.shadow}
              className={`min-h-14 flex-row items-center justify-between gap-3 rounded-card p-4 ${
                active
                  ? `border-2 border-emerald ${raised.fill}`
                  : isNext
                    ? `border border-emerald/70 ${raised.fill}`
                    : past
                      ? `border ${pastCard}`
                      : `border border-ink/20 ${raised.fill}`
              }`}
            >
              {active ? (
                <View
                  className="absolute inset-0 rounded-card bg-emerald/15"
                  pointerEvents="none"
                />
              ) : null}
              {past ? null : <Stripe className={lit ? 'bg-emerald' : 'bg-emerald/40'} />}
              <View className="flex-1">
                <Text
                  variant={active ? 'title' : 'body'}
                  weight="bold"
                  tone={lit ? 'emerald' : 'ink'}
                >
                  {name}
                </Text>
                {active ? (
                  <View className="mt-1 self-start rounded-full bg-emerald-dim px-2.5 py-0.5">
                    <Text variant="caption" tone="onColor" weight="bold" className="uppercase">
                      {t('prayerTimes.currentBadge')}
                    </Text>
                  </View>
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
                  {`→ ${time(e.endTime)}${e.finalEndTime ? ` (${first})` : ''}`}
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
              style={past ? undefined : raised.shadow}
              className={`flex-row items-center justify-between gap-3 rounded-control border px-4 py-2.5 ${
                past ? pastCard : `border-gold/40 ${raised.fill}`
              }`}
            >
              {past ? null : <Stripe className="bg-gold" />}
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
            style={
              open
                ? (forbidden ? glowDanger : glowEmerald).shadow
                : past
                  ? undefined
                  : raised.shadow
            }
            className={`rounded-card border ${
              open
                ? forbidden
                  ? `border-danger ${raised.fill}`
                  : `border-emerald ${raised.fill}`
                : past
                  ? pastCard
                  : forbidden
                    ? `border-danger/60 ${raised.fill}`
                    : `border-emerald/40 ${raised.fill}`
            }`}
          >
            {past && !open ? null : <Stripe className={forbidden ? 'bg-danger' : 'bg-gold'} />}
            <PressableScale
              haptic="select"
              onPress={() => onToggle(key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              accessibilityLabel={`${label}${open ? `, ${t('prayerTimes.nowBadge')}` : ''}, ${time(e.start)} → ${time(e.end)}`}
              className="min-h-tap flex-row items-center gap-3 px-4 py-3"
            >
              <Icon
                name={e.kind === 'forbidden' ? 'ban' : NAFL_WORDS[e.id].icon}
                size={20}
                color={forbidden ? 'danger' : 'emerald'}
              />
              <View className="flex-1">
                <Text variant="small" weight="bold" tone={forbidden ? 'danger' : 'emerald'}>
                  {open ? `${label} · ${t('prayerTimes.nowBadge')}` : label}
                </Text>
                {/* A one-line Arabic name keeps the row as tall as the others. */}
                <Text variant="caption" tone="muted" numberOfLines={1} tight={e.kind === 'nafl'}>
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
                {/* The one forbidden time inside ʿAṣr is the one at sunset. */}
                {forbidden && open && current === 'asr' ? <AsrStillOpenNote /> : null}
                <Text variant="small">{t(words.note)}</Text>
                <Text variant="caption" tone="muted" className="italic">
                  {t(words.hadith)}
                </Text>
                <PressableScale
                  onPress={() => void Linking.openURL(words.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('prayerTimes.viewOnSunnah')}: ${words.url.replace('https://', '')}`}
                  className="min-h-tap flex-row items-center gap-1 self-start"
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
