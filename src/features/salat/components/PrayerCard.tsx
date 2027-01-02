import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { IconButton } from '@/ui/Button';
import { useChosen } from '@/ui/chosen';
import { Icon, type IconName } from '@/ui/Icon';
import { Appear, DrawnCheck } from '@/ui/Moments';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import {
  hasDetails,
  isAutoDone,
  isOverdue,
  pressedStatus,
  readsOwed,
  shownPlace,
  type PrayerTiming,
  type RowKind,
} from '../logic/display';
import {
  MISSED_REASONS,
  type MissedReason,
  type PrayerEntry,
  type PrayerId,
  type PrayerLocation,
} from '../types';
import type { SalatMoment } from '../hooks/useSalatMoment';
import { hasLanded } from '../logic/moments';
import { HeaderTap } from './HeaderTap';
import { PrayerMark } from './PrayerMark';

type Mark = 'completed' | 'kaza' | 'missed';

const BUTTONS: {
  s: Mark;
  icon: IconName;
  key: string;
  tone: 'emerald' | 'gold' | 'danger';
}[] = [
  {
    s: 'completed',
    icon: 'check',
    key: 'salatTracker.done',
    tone: 'emerald',
  },
  {
    s: 'kaza',
    icon: 'clock',
    key: 'salatTracker.kaza',
    tone: 'gold',
  },
  {
    s: 'missed',
    icon: 'close',
    key: 'salatTracker.miss',
    tone: 'danger',
  },
];

const LOCATIONS: { value: PrayerLocation; icon: IconName; label: string; note: string }[] = [
  {
    value: 'mosque',
    icon: 'mosque',
    label: 'salatTracker.locMosque',
    note: 'salatTracker.locMosqueNote',
  },
  {
    value: 'jamat',
    icon: 'users',
    label: 'salatTracker.locJamat',
    note: 'salatTracker.locJamatNote',
  },
  { value: 'home', icon: 'home', label: 'salatTracker.locHome', note: 'salatTracker.locHomeNote' },
];

/** A small labelled pill inside a card (a state, not a control). */
function Tag({
  icon,
  label,
  tone,
  dashed,
}: {
  icon?: IconName;
  label: string;
  tone: 'emerald' | 'gold' | 'danger' | 'muted';
  dashed?: boolean;
}) {
  const border = {
    emerald: 'border-emerald/60',
    gold: 'border-gold/60',
    danger: 'border-danger/60',
    muted: 'border-border',
  }[tone];
  return (
    <View
      className={`flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${border} ${dashed ? 'border-dashed' : 'border-solid'}`}
    >
      {icon ? <Icon name={icon} size={13} color={tone === 'muted' ? 'ink' : tone} /> : null}
      <Text variant="caption" tight weight="semibold" tone={tone === 'muted' ? 'muted' : tone}>
        {label}
      </Text>
    </View>
  );
}

/** A choice chip in the details drawer: 48 dp tall, with an icon and a pressed state. */
function DrawerChip({
  label,
  note,
  icon,
  selected,
  tone,
  onPress,
}: {
  label: string;
  note?: string;
  icon?: IconName;
  selected: boolean;
  tone: 'emerald' | 'danger';
  onPress: () => void;
}) {
  const on = useChosen()(tone);
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={note ? `${label}, ${note}` : label}
      className={`min-h-[48px] flex-row items-center gap-1.5 rounded-control border px-3 ${selected ? on.box : 'border-edge bg-deep'}`}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? on.icon : 'ink'} /> : null}
      <Text
        variant="small"
        tight
        weight={selected ? 'bold' : 'medium'}
        tone={selected && on.text === 'onColor' ? 'onColor' : 'ink'}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

/** An after-salat tick (tasbih, Ayatul Kursi): on or off, 48 dp. */
function TickChip({
  label,
  icon,
  tone,
  checked,
  onPress,
}: {
  label: string;
  icon: IconName;
  tone: 'emerald' | 'gold';
  checked: boolean;
  onPress: () => void;
}) {
  const on = useChosen()(tone);
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      className={`min-h-[48px] flex-row items-center gap-1.5 rounded-control border px-3 ${checked ? on.box : 'border-edge bg-deep'}`}
    >
      <Icon name={checked ? 'check' : icon} size={16} color={checked ? on.icon : 'ink'} />
      <Text
        variant="small"
        tight
        weight={checked ? 'bold' : 'medium'}
        tone={checked && on.text === 'onColor' ? 'onColor' : 'ink'}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export interface PrayerCardProps {
  id: PrayerId;
  name: string;
  entry: PrayerEntry;
  kind: RowKind;
  /** The leaf beside the name when it is not `kind`'s: a locked card still shows what was saved, as the arch does. */
  mark?: RowKind;
  /** Drawn as done with nothing to change: an excused prayer in discreet mode. */
  fixed?: boolean;
  /** Discreet mode: every Done prayer is a short row, as an excused one is, and no prayer says it was marked
   *  automatically, because her excused ones could not (a hint). */
  discreet?: boolean;
  /** "Auto-mark prayers" will mark this open prayer then, already formatted. Never in discreet mode (a hint). */
  marksAt?: string;
  timing?: PrayerTiming;
  /** Today's window, already formatted. */
  start?: string;
  end?: string;
  /** Its later end, already formatted: Asr's sunset, Isha's next Fajr (web "window until"). */
  finalEnd?: string;
  /** Isha only: its earlier end, the middle of the night, has passed. */
  ishaLate?: boolean;
  jumuah: boolean;
  /** A brother's Friday Dhuhr: the server saves any place he picks as the mosque, so none is offered. When it is not
   *  Jumu'ah (marked while travelling) a tick would turn it into that too, so there are no details at all. */
  placeFixed?: boolean;
  /** A sister's Friday Dhuhr (web `sisterFriday`): a hint that she may choose At Mosque. */
  sisterFriday?: boolean;
  /** The mark waits in the outbox (offline). */
  waiting: boolean;
  /** The person has just tapped this prayer: its check is drawn, or a mark taken back fades. */
  moment?: SalatMoment | null;
  expanded: boolean;
  onMark: (s: Mark) => void;
  onToggle: () => void;
  onLocation: (l: PrayerLocation) => void;
  onReason: (r: MissedReason) => void;
  /** An after-salat tick changed (Done or Kaza only). */
  onTick: (type: 'tasbeeh' | 'ayatulKursi', on: boolean) => void;
}

/**
 * One prayer: name, where it stands, and Done / Kaza / Miss as three wide buttons under it (one-thumb reach, room
 * for Bangla at large text). An automatic Miss carries a dashed outline and the word "Automatic", not just a colour.
 */
export function PrayerCard(p: PrayerCardProps) {
  const { card: shadow } = useElevation();
  const chosen = useChosen();
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const { kind, timing } = p;
  const short = kind === 'done' && (p.fixed || p.discreet);
  const [opened, setOpened] = useState(false);
  const pressed = pressedStatus(kind);
  // A traveller's Dhuhr that may still be joined is not late: it is marked later (web `isOverdue`).
  const overdue = isOverdue(kind, timing) && (!p.marksAt || p.id === 'isha');
  const current = kind === 'open' && timing === 'current';
  // Isha after the middle of the night: still its time until Fajr, with the label beside "Now" (as on the website).
  const ishaLate = current && !!p.ishaLate;
  const auto = kind === 'autoMiss';
  const autoDone = !p.discreet && isAutoDone(p.entry, kind);
  const ticked = kind === 'done' || kind === 'kaza' ? p.entry : undefined;
  const place = shownPlace(p.entry);
  const placeName = LOCATIONS.find((l) => l.value === p.entry.location)?.label;

  if (kind === 'excused') {
    return (
      <View
        className="flex-row items-center gap-3 rounded-card border border-pink/40 bg-pink/10 px-4 py-3"
        accessible
        accessibilityLabel={`${p.name}, ${t('salatTracker.excusedPrayer')}`}
      >
        <PrayerMark kind="excused" size={28} onHero={false} />
        <View className="flex-1">
          <Text weight="bold">{p.name}</Text>
          <Text variant="small" tone="muted">
            {t('salatTracker.excusedPrayer')}
          </Text>
        </View>
      </View>
    );
  }

  if (short && !(opened && !p.fixed)) {
    // Discreet mode: every Done prayer is the same short row (owner, 2026-12-27), so an excused one, which has nothing to
    // change, does not stand out. A tap opens the card, or says that there is nothing to change.
    const label = `${p.name}, ${t('salatTracker.done')}`;
    return (
      <PressableScale
        haptic="select"
        onPress={() => setOpened(!opened)}
        className="rounded-card border border-emerald/40 bg-deep"
        shadow={shadow}
        accessibilityRole="button"
        accessibilityState={{ expanded: opened }}
        accessibilityLabel={opened ? `${label}, ${t('app.salat.nothingToChange')}` : label}
        testID={`prayer-${p.id}`}
      >
        <View className="flex-row items-center gap-3 p-4">
          <View className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface/40">
            <PrayerMark kind="done" size={24} onHero={false} />
          </View>
          <Text weight="bold" variant="lead" className="flex-1">
            {p.name}
          </Text>
          <Tag icon="check" label={t('salatTracker.done')} tone="emerald" />
        </View>
        {opened ? (
          <Text variant="small" tone="muted" className="border-t border-border px-4 py-3">
            {t('app.salat.nothingToChange')}
          </Text>
        ) : null}
      </PressableScale>
    );
  }

  const frame = current
    ? 'border-emerald bg-emerald/10'
    : overdue
      ? 'border-gold/60 bg-gold/5'
      : kind === 'done'
        ? 'border-emerald/40 bg-deep'
        : kind === 'kaza'
          ? 'border-gold/40 bg-deep'
          : readsOwed(kind)
            ? 'border-danger/40 bg-danger/5'
            : 'border-border bg-deep';
  const outline = auto ? 'border-dashed' : 'border-solid';

  const showTime = p.start && p.end;
  // What the first of two ends is. Not for Isha once its tag says the same.
  const firstEnd = !p.finalEnd
    ? null
    : p.id !== 'isha'
      ? t('salatTracker.best')
      : ishaLate
        ? null
        : t('prayerTimes.betterBefore');
  const details = hasDetails(kind) && !(kind === 'done' && p.placeFixed && !p.jumuah);
  const owedLabel = auto
    ? t('salatTracker.autoMissed')
    : kind === 'notCounted'
      ? t('app.salat.notCounted')
      : kind === 'notLogged' || kind === 'owedUnlogged'
        ? t('salatTracker.notLogged')
        : null;

  return (
    <View
      className={`overflow-hidden rounded-card border ${frame} ${outline}`}
      style={shadow}
      testID={`prayer-${p.id}`}
    >
      <View className="gap-3 p-4">
        {/* Name line */}
        <HeaderTap
          onPress={details ? p.onToggle : undefined}
          className="flex-row items-start gap-3"
          testID={`header-${p.id}`}
        >
          <View className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface/40">
            {p.moment && hasLanded(p.moment.kind, p.mark ?? kind) ? (
              <Appear key={p.moment.id}>
                <PrayerMark kind={p.mark ?? kind} size={24} onHero={false} />
              </Appear>
            ) : (
              <PrayerMark kind={p.mark ?? kind} size={24} onHero={false} />
            )}
          </View>
          <View className="flex-1 gap-1">
            <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
              <Text
                weight="bold"
                variant="lead"
                tone={current ? 'emerald' : overdue ? 'gold' : 'ink'}
              >
                {p.jumuah ? t('salatNames.jumuah') : p.name}
              </Text>
              {current ? <Tag label={t('salatTracker.nowTag')} tone="emerald" /> : null}
              {overdue ? (
                <Tag icon="warning" label={t('salatTracker.overdueTag')} tone="gold" />
              ) : null}
              {ishaLate ? (
                <Tag
                  icon="warning"
                  label={t('salatTracker.ishaLateTag', { time: p.end })}
                  tone="gold"
                />
              ) : null}
              {auto ? (
                <Tag icon="refresh" label={t('salatTracker.autoBadge')} tone="danger" dashed />
              ) : null}
              {p.waiting ? (
                <Tag icon="cloud" label={t('salatTracker.willSync')} tone="muted" />
              ) : null}
            </View>
            {showTime ? (
              <Text variant="small" tone="muted" tabular>
                {(current && !p.finalEnd
                  ? `${p.start} · ${t('salatTracker.until', { time: p.end })}`
                  : `${p.start} – ${p.end}`) + (firstEnd ? ` (${firstEnd})` : '')}
              </Text>
            ) : null}
            {showTime && p.finalEnd ? (
              <Text variant="caption" tone="muted" tabular>
                {t('salatTracker.ishaFinalWindow', { time: p.finalEnd })}
              </Text>
            ) : null}
            {owedLabel ? (
              <Text variant="small" tone="muted">
                {owedLabel}
              </Text>
            ) : null}
            {autoDone ? (
              <View className="flex-row items-center gap-1.5" testID={`auto-marked-${p.id}`}>
                <Icon name="check" size={16} color="emerald" />
                <Text variant="small" tone="emerald" className="flex-1">
                  {[t('autoMark.marked'), placeName && t(placeName)].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ) : null}
            {p.marksAt ? (
              <View className="flex-row items-center gap-1.5" testID={`will-mark-${p.id}`}>
                <Icon name="clock" size={16} color="gold" />
                <Text variant="small" tone="gold" className="flex-1">
                  {t(p.id === 'isha' ? 'autoMark.willMarkFajr' : 'autoMark.willMark', {
                    time: p.marksAt,
                  })}
                </Text>
              </View>
            ) : null}
            {p.jumuah ? (
              <Text variant="small" tone="emerald">
                {t('salatTracker.jumuahReplacesDhuhr')}
              </Text>
            ) : null}
            {auto ? (
              <Text variant="caption" tone="muted">
                {t('salatTracker.autoHint')}
              </Text>
            ) : null}
            {overdue ? (
              <Text variant="caption" tone="muted">
                {t('salatTracker.overdueHint')}
              </Text>
            ) : null}
          </View>
          {short ? (
            <IconButton
              icon="chevron-up"
              label={t('app.salat.closePrayer', { prayer: p.name })}
              onPress={() => setOpened(false)}
              testID={`close-${p.id}`}
            />
          ) : null}
        </HeaderTap>

        {/* Done / Kaza / Miss, or "not yet" */}
        {kind === 'locked' ? (
          <View
            className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-control border border-border bg-surface/40 px-3"
            accessible
            accessibilityLabel={`${p.name}: ${t('salatTracker.notYet')}, ${t('salatTracker.startsAt', { time: p.start })}`}
          >
            <Icon name="lock" size={16} color="ink" />
            <Text variant="small" tone="muted" weight="semibold">
              {t('salatTracker.notYet')}
            </Text>
            {p.start ? (
              <Text variant="small" tone="muted" tabular>
                {`· ${t('salatTracker.startsAt', { time: p.start })}`}
              </Text>
            ) : null}
          </View>
        ) : (
          <View
            className="flex-row gap-2"
            accessibilityRole="radiogroup"
            accessibilityLabel={p.name}
          >
            {BUTTONS.map((b) => {
              const on = pressed === b.s;
              const label = t(b.key);
              const look = chosen(b.tone, auto || autoDone);
              return (
                <PressableScale
                  key={b.s}
                  haptic={b.s === 'completed' && !on ? 'medium' : 'select'}
                  onPress={() => {
                    // It stays open for the place and the ticks, and to take a wrong tap back.
                    setOpened(true);
                    p.onMark(b.s);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, selected: on }}
                  accessibilityLabel={
                    t(on && auto ? 'salatTracker.autoA11y' : 'salatTracker.statusA11y', {
                      status: label,
                      prayer: p.jumuah ? t('salatNames.jumuah') : p.name,
                    }) + (on && autoDone ? `, ${t('autoMark.marked')}` : '')
                  }
                  testID={`mark-${p.id}-${b.s}`}
                  containerClassName="flex-1"
                  className={`min-h-[48px] flex-row items-center justify-center gap-1.5 rounded-control border px-1 ${
                    on
                      ? `${look.box} ${auto || autoDone ? 'border-dashed' : 'border-solid'}`
                      : 'border-solid border-edge bg-deep'
                  }`}
                >
                  {b.s === 'completed' ? (
                    <DrawnCheck
                      // A new mark of this tap draws it again; at rest it is the plain icon.
                      key={on && p.moment ? p.moment.id : 'rest'}
                      animate={on && p.moment?.kind === 'done'}
                      size={16}
                      color={on ? look.icon : 'ink'}
                    />
                  ) : (
                    <Icon name={b.icon} size={16} color={on ? look.icon : 'ink'} />
                  )}
                  <Text
                    variant="small"
                    tight
                    weight={on ? 'bold' : 'medium'}
                    tone={on ? look.text : 'muted'}
                  >
                    {label}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        )}
      </View>

      {/* Details drawer */}
      {details ? (
        <>
          {p.expanded ? (
            <Animated.View
              entering={reduce ? undefined : FadeIn.duration(180)}
              exiting={reduce ? undefined : FadeOut.duration(120)}
              className="gap-2 border-t border-border px-4 py-3"
            >
              {kind === 'done' && p.jumuah ? (
                <View className="flex-row items-start gap-2">
                  <Icon name="mosque" size={16} color="emerald" />
                  <Text variant="small" tone="emerald" className="flex-1">
                    {t('salatTracker.jumuahAutoMosque')}
                  </Text>
                </View>
              ) : null}
              {kind === 'done' && p.sisterFriday ? (
                <View className="flex-row items-start gap-2">
                  <Icon name="mosque" size={16} color="ink" />
                  <Text variant="small" tone="muted" className="flex-1">
                    {t('salatTracker.sisterJumuahHint')}
                  </Text>
                </View>
              ) : null}
              {kind === 'done' && !p.placeFixed ? (
                <>
                  <Text variant="small" tone="muted" weight="semibold">
                    {t('salatTracker.whereLabel')}
                  </Text>
                  <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
                    {LOCATIONS.map((l) => (
                      <DrawerChip
                        key={l.value}
                        label={t(l.label)}
                        note={t(l.note)}
                        icon={l.icon}
                        tone="emerald"
                        selected={place === l.value}
                        onPress={() => p.onLocation(l.value)}
                      />
                    ))}
                  </View>
                </>
              ) : null}
              {kind === 'kaza' && p.jumuah ? (
                <Text variant="small" tone="gold">
                  {t('salatTracker.jumuahKazaAlone')}
                </Text>
              ) : null}
              {kind === 'done' || kind === 'kaza' ? (
                <>
                  <Text variant="small" tone="muted" weight="semibold">
                    {t('salatTracker.afterSalat')}
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    <TickChip
                      label={t('salatTracker.tasbeeh')}
                      icon="counter"
                      tone="emerald"
                      checked={!!p.entry.tasbeeh}
                      onPress={() => p.onTick('tasbeeh', !p.entry.tasbeeh)}
                    />
                    <TickChip
                      label={t('salatTracker.ayatulKursi')}
                      icon="book"
                      tone="gold"
                      checked={!!p.entry.ayatulKursi}
                      onPress={() => p.onTick('ayatulKursi', !p.entry.ayatulKursi)}
                    />
                  </View>
                </>
              ) : null}
              {kind === 'miss' || kind === 'autoMiss' ? (
                <>
                  <Text variant="small" tone="muted" weight="semibold">
                    {t('salatTracker.missedReasonLabel')}
                  </Text>
                  <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
                    {MISSED_REASONS.map((r) => (
                      <DrawerChip
                        key={r}
                        label={t(`salatTracker.missedReason.${r}`)}
                        tone="danger"
                        selected={p.entry.missedReason === r}
                        onPress={() => p.onReason(r)}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </Animated.View>
          ) : null}
          <PressableScale
            haptic="select"
            onPress={p.onToggle}
            accessibilityRole="button"
            accessibilityState={{ expanded: p.expanded }}
            accessibilityLabel={[
              t('salatTracker.detailsA11y', {
                prayer: p.jumuah ? t('salatNames.jumuah') : p.name,
              }),
              !p.expanded && ticked?.tasbeeh && t('salatTracker.tasbeeh'),
              !p.expanded && ticked?.ayatulKursi && t('salatTracker.ayatulKursi'),
            ]
              .filter(Boolean)
              .join(', ')}
            testID={`details-${p.id}`}
            className="min-h-[48px] flex-row items-center justify-center gap-1.5 border-t border-border/70"
          >
            <Text variant="small" tone="muted" tight>
              {p.expanded ? t('salatTracker.less') : t('salatTracker.details')}
            </Text>
            {!p.expanded && p.entry.location && p.entry.location !== 'home' && kind === 'done' ? (
              <Icon
                name={p.entry.location === 'mosque' ? 'mosque' : 'users'}
                size={14}
                color="emerald"
              />
            ) : null}
            {!p.expanded && ticked?.tasbeeh ? (
              <Icon name="counter" size={14} color="emerald" />
            ) : null}
            {!p.expanded && ticked?.ayatulKursi ? (
              <Icon name="book" size={14} color="gold" />
            ) : null}
            {!p.expanded && p.entry.missedReason ? (
              <Text variant="caption" tone="danger" tight>
                {t(`salatTracker.missedReason.${p.entry.missedReason}`)}
              </Text>
            ) : null}
            <Icon name={p.expanded ? 'chevron-up' : 'chevron-down'} size={14} color="ink" />
          </PressableScale>
        </>
      ) : null}
    </View>
  );
}
