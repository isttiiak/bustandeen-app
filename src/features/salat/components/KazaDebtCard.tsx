import { useTranslation } from 'react-i18next';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';
import { Switch } from '@/ui/Inputs';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { pickedBox, usePickedShadow } from '@/ui/Picked';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';
import { TextBox } from '@/ui/TextBox';
import { banglaFont } from '@/theme/fonts';

import { chipsShown } from '../logic/calendar';
import { PRAYER_IDS, type PrayerId, type SalatDebt } from '../types';

/**
 * The kaza debt (the website's SalatKazaDebtCard): how many prayers are owed and since when, each prayer's
 * count, which the person can set exactly, and the past days with a gap to open and mark kaza (quick-mark).
 */
export function KazaDebtCard({
  debt,
  counting,
  since,
  names,
  expanded,
  onToggle,
  onCounting,
  countingBusy = false,
  onOpenSettings,
  onCommit,
  missed = [],
  dayLabel,
  onPickDay,
  selected,
  lang,
}: {
  debt: SalatDebt;
  counting: boolean;
  /** Already formatted. */
  since: string | null;
  names: Record<PrayerId, string>;
  expanded: boolean;
  onToggle: () => void;
  /** The "Count kaza debt" switch (WEB-04); without it the switch is not shown. */
  onCounting?: (v: boolean) => void;
  /** The switch's change is being saved. */
  countingBusy?: boolean;
  /** Opens Salat settings, where the debt is reset (the web's pointer, shown while something is owed). */
  onOpenSettings?: () => void;
  /** A count field lost focus with this text (web `commitDebtEdit`). */
  onCommit: (prayer: PrayerId, raw: string) => void;
  /** Past days with a prayer not prayed, newest first (web `MissedDayChips`, from the 90-day calendar). */
  missed?: readonly string[];
  /** "Today", "Yesterday" or "Wed 25 Nov". */
  dayLabel?: (date: string) => string;
  onPickDay?: (date: string) => void;
  /** The day on screen. */
  selected?: string;
  lang: Lang;
}) {
  const { card: shadow } = useElevation();
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  // What is being typed, per prayer; gone once committed, so the server's count shows again. The ref is read on
  // commit: Enter and the blur that follows both commit, before the state has re-rendered, and must send once.
  const [drafts, setDraftState] = useState<Partial<Record<PrayerId, string>>>({});
  const draftsRef = useRef(drafts);
  const setDrafts = (next: Partial<Record<PrayerId, string>>) => {
    draftsRef.current = next;
    setDraftState(next);
  };
  const commit = (id: PrayerId) => {
    const raw = draftsRef.current[id];
    if (raw === undefined) return;
    const next = { ...draftsRef.current };
    delete next[id];
    setDrafts(next);
    onCommit(id, raw);
  };
  // While a number is edited it is plain text: gold on the green of a selection cannot be read in Light and Sand.
  const [editing, setEditing] = useState<PrayerId | null>(null);
  const reduce = useReduceMotion();
  const [moreDates, setMoreDates] = useState(false);
  const chips = chipsShown(missed.length, moreDates);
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
      style={shadow}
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
          {onCounting ? (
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
                disabled={countingBusy}
                label={t('salatTracker.kazaCountingLabel')}
              />
            </View>
          ) : null}
          <Text variant="caption" tone="muted">
            {counting ? t('salatTracker.kazaDebtHint') : t('salatTracker.kazaDebtHintOff')}
          </Text>
          <View>
            {PRAYER_IDS.map((id, i) => {
              const n = debt.owed[id];
              return (
                <View
                  key={id}
                  className={`min-h-[48px] flex-row items-center gap-3 py-1 ${i > 0 ? 'border-t border-border/60' : ''}`}
                >
                  <Text variant="small" weight="semibold" className="flex-1">
                    {names[id]}
                  </Text>
                  <TextBox
                    testID={`kaza-debt-${id}`}
                    value={drafts[id] ?? digits(n, lang)}
                    onChangeText={(v) => setDrafts({ ...draftsRef.current, [id]: v })}
                    onFocus={() => setEditing(id)}
                    onBlur={() => {
                      setEditing((e) => (e === id ? null : e));
                      commit(id);
                    }}
                    onSubmitEditing={() => commit(id)}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    maxLength={4}
                    selectTextOnFocus
                    accessibilityLabel={`${names[id]}, ${t('salatTracker.kazaDebtSetCount')}`}
                    accessibilityHint={t('salatTracker.kazaDebtOwed', { count: digits(n, lang) })}
                    style={{ fontSize: 16, fontVariant: ['tabular-nums'], ...banglaFont(lang) }}
                    className={`min-h-[48px] w-20 px-2 text-center font-bold ${n > 0 && editing !== id ? 'text-gold' : 'text-ink'}`}
                  />
                </View>
              );
            })}
          </View>
          {missed.length > 0 && onPickDay && dayLabel ? (
            <View className="gap-2 border-t border-border/60 pt-2.5" testID="kaza-jump">
              <Text variant="caption" weight="semibold" tone="muted">
                {t('salatTracker.kazaJumpTitle')}
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {missed.slice(0, chips.visible).map((d) => (
                  <PressableScale
                    key={d}
                    haptic="select"
                    onPress={() => onPickDay(d)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: d === selected }}
                    className={`min-h-[48px] flex-row items-center gap-1.5 rounded-control px-3 ${pickedBox(d === selected, 'gold')}`}
                    shadow={pickedShadow(d === selected, 'gold')}
                    testID={`kaza-jump-${d}`}
                  >
                    {d === selected ? <Icon name="check" size={14} color="gold" /> : null}
                    <Text
                      variant="caption"
                      weight={d === selected ? 'bold' : 'semibold'}
                      tone="gold"
                    >
                      {dayLabel(d)}
                    </Text>
                  </PressableScale>
                ))}
              </View>
              {chips.hasMore ? (
                <PressableScale
                  onPress={() => setMoreDates((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: moreDates }}
                  className="min-h-[48px] justify-center self-start"
                >
                  <Text variant="caption" tone="muted" className="underline">
                    {moreDates
                      ? t('salatTracker.kazaJumpLess')
                      : t('salatTracker.kazaJumpMore', {
                          count: digits(missed.length - chips.visible, lang),
                        })}
                  </Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
          {owed && onOpenSettings ? (
            <View className="border-t border-border/60 pt-1">
              <PressableScale
                onPress={onOpenSettings}
                accessibilityRole="button"
                className="min-h-[48px] justify-center self-start"
              >
                <Text variant="caption" tone="gold" className="underline">
                  {t('salatTracker.kazaDebtResetPointer')}
                </Text>
              </PressableScale>
            </View>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}
