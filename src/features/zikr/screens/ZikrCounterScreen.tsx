import { useFocusEffect, useRouter } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { IconButton } from '@/ui/Button';
import { haptic, hapticPulses } from '@/ui/haptics';
import { Icon, type IconName } from '@/ui/Icon';
import { duration, Rise } from '@/ui/motion';
import { Dialog, useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { CounterDial, type DialBeat } from '../components/CounterDial';
import { CustomizeSheet } from '../components/CustomizeSheet';
import { FocusMode } from '../components/FocusMode';
import { FullTextSheet } from '../components/FullTextSheet';
import { GoalSheet } from '../components/GoalSheet';
import { TargetSheet } from '../components/TargetSheet';
import { ZikrListSheet } from '../components/ZikrListSheet';
import {
  ARCH_LINES,
  DEFAULT_ZIKR,
  hasFullerText,
  wasCut,
  zikrDisplay,
  zikrFullText,
  zikrName,
} from '../content';
import { reachesGoal } from '../logic/goal';
import { countHaptic } from '../logic/haptics';
import { completesSet, setProgress } from '../logic/target';
import { meaningLangFor, useZikrSettings } from '../settings';
import { countsOf, useZikr, zikrStore } from '../store';

/** The zikr counter (task P2-zikr-counter). Opened from the Home Zikr card. Local only, no sync. */
export function ZikrCounterScreen() {
  const { t, i18n } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const store = zikrStore();
  const snap = useZikr(store);
  const num = (n: number) => digits(n, lang);

  const type = snap.selected || DEFAULT_ZIKR;
  // Meanings in the language chosen in the customize sheet (P5-04), else the app's.
  const settings = useZikrSettings();
  const meaningLang = meaningLangFor(settings.meaningLang, lang);
  const tMeaning = i18n.getFixedT(meaningLang);
  const zikr = { type, ...zikrDisplay(type, meaningLang, tMeaning) };
  const name = zikrName(type, lang);
  const [picker, setPicker] = useState(false);
  // A long zikr shows its start in the arch; the whole text opens in a sheet (P5-03). `cut` names the zikr whose
  // card text did not fit its lines.
  const [cut, setCut] = useState<string | null>(null);
  const canReadFull = hasFullerText(type) || cut === type;
  const [fullOpen, setFullOpen] = useState(false);
  const onLayoutOf =
    (text: string, maxLines: number) =>
    (e: { nativeEvent: { lines: readonly { text: string }[] } }) => {
      if (cut !== type && wasCut(text, e.nativeEvent.lines, maxLines)) setCut(type);
    };
  const todayCounts = Object.fromEntries(
    Object.entries(snap.rows).map(([k, v]) => [k, v.count])
  ) as Record<string, number>;
  const { count, shown } = countsOf(snap, zikr.type);

  // The target set is session state, as on the web: it starts again when the screen opens and when
  // the zikr, the target or the day changes, and after a reset.
  const ready = snap.status === 'ready';
  const setKey = `${ready}|${zikr.type}|${snap.targetOn}|${snap.target}|${snap.day}`;
  const [set, setSet] = useState({ key: setKey, start: shown });
  let setStart = set.start;
  if (set.key !== setKey) {
    setStart = shown;
    setSet({ key: setKey, start: shown });
  }
  const setSetStart = (n: number) => setSet({ key: setKey, start: n });
  const start = Math.min(setStart, shown);
  const [completed, setCompleted] = useState(0);
  const [beat, setBeat] = useState<DialBeat>({ key: 0, kind: 'tap' });
  const play = (kind: DialBeat['kind']) => setBeat((b) => ({ key: b.key + 1, kind }));
  const toast = useToast();

  const [sheet, setSheet] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [goal, setGoal] = useState(false);
  const [focus, setFocus] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useFocusEffect(
    useCallback(() => {
      store.refreshDay();
    }, [store])
  );

  // The screen stays on while the counter is open (setting on by default). Android and iOS only hold it while
  // the app is in front, and leaving the screen lets it sleep again.
  useFocusEffect(
    useCallback(() => {
      if (!settings.keepAwake) return;
      void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
      return () => void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    }, [settings.keepAwake])
  );

  // Haptics (doc 06 section 7; the count map is logic/haptics.ts): a light tick per count, 2, 3 or 4 medium
  // pulses at 33, 66 and 99 without a target, success when a set completes and when today's total first reaches
  // the daily goal. Medium on reset, a selection click on undo, nothing for "nothing to undo".
  const onCount = () => {
    const before = snap.todayTotal;
    const after = store.increment();
    if (after === null) return;
    const setDone = snap.targetOn && completesSet(after, start, snap.target);
    const goalReached = reachesGoal(before, before + 1, snap.goal.dailyTarget);
    const feel = countHaptic({ after, targetOn: snap.targetOn, setDone, goalReached });
    if (setDone) {
      // CompletionCheck plays the success haptic itself.
      setSetStart(after);
      setCompleted((k) => k + 1);
    } else if (feel.kind === 'success') {
      haptic('success');
    } else if (feel.kind === 'milestone') {
      hapticPulses('medium', feel.pulses);
    } else {
      haptic('tick');
    }
    play(feel.kind === 'milestone' ? 'milestone' : 'tap');
    if (goalReached) toast.show(t('zikr.a11y.goalReached'), 'success');
  };

  const onUndo = () => {
    if (store.undo()) {
      haptic('select');
      play('undo');
    } else {
      play('blocked');
    }
  };

  const onReset = () => {
    store.reset();
    setSetStart(0);
    setConfirmReset(false);
    haptic('medium');
    play('reset');
  };

  const onSelect = (type: string) => {
    if (type === zikr.type) return;
    store.select(type);
    play('switch');
  };

  const target = snap.targetOn ? setProgress(shown, start, snap.target) : null;
  const value = target ? target.remaining : shown;
  const caption = target
    ? t('app.zikr.ofTargetToday', {
        done: num(target.done),
        target: num(snap.target),
        today: num(count),
      })
    : t('app.zikr.todayCount', { count: num(count) });

  // One set of dial props for the counter and for full-screen mode, so both count the same way (P5-05).
  const dial = {
    value: num(value),
    progress: target ? target.progress : (shown % 33) / 33,
    unit: target ? t('app.zikr.left') : undefined,
    caption,
    label: `${t('zikr.countBtn')}: ${name}`,
    hint: t('app.zikr.tapHint'),
    completeLabel: t('zikr.tasbihSetComplete', { count: num(snap.target) }),
    completeKey: completed,
    beat,
    onPress: onCount,
  };

  return (
    <Screen>
      <View className="flex-1 gap-3 pb-2">
        <Enter index={0} className="flex-row items-center gap-2">
          <IconButton
            icon="chevron-start"
            label={t('common.back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <Text variant="title" display weight="bold" className="flex-1">
            {t('home.quick.zikr')}
          </Text>
          <PressableScale
            haptic="select"
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={
              snap.targetOn
                ? t('app.zikr.targetChip', { count: num(snap.target) })
                : t('app.zikr.noTarget')
            }
            className={`min-h-tap flex-row items-center gap-1.5 rounded-full border px-3 ${
              snap.targetOn ? 'border-gold bg-gold/10' : 'border-border bg-surface/50'
            }`}
          >
            <Icon name="counter" size={16} color="gold" />
            <Text variant="small" weight="semibold" tight>
              {snap.targetOn
                ? t('app.zikr.targetChip', { count: num(snap.target) })
                : t('app.zikr.noTarget')}
            </Text>
          </PressableScale>
          <IconButton
            icon="sliders"
            label={t('app.zikr.customize.open')}
            onPress={() => setCustomize(true)}
            testID="zikr-customize-open"
          />
        </Enter>

        <Enter index={1}>
          {/* One button opens "My zikr list" (the web's dropdown); the list can be long. */}
          <PressableScale
            haptic="select"
            onPress={() => setPicker(true)}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${t('zikr.change')}`}
            accessibilityHint={t('app.zikr.listCount', { count: num(snap.list.length) })}
            className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 px-4 py-2"
            testID="zikr-picker"
          >
            <View className="flex-1">
              <Text weight="bold">{name}</Text>
              <Text variant="small" tone="muted">
                {t('app.zikr.changeHint')} ·{' '}
                {t('app.zikr.listCount', { count: num(snap.list.length) })}
              </Text>
            </View>
            <Icon name="chevron-down" size={20} color="gold" />
          </PressableScale>
        </Enter>

        <Enter index={2}>
          <ArchHero>
            {/* A new zikr fades in (a fade only, so it also suits reduce motion). Each line takes the full
                width: Android measures shrink-to-fit text narrower than it draws it, and the last word
                ("Akbar" in "Allāhu Akbar") wrapped onto a line with no room (doc 06 section 3). */}
            <Animated.View
              key={zikr.type}
              entering={FadeIn.duration(duration.slow)}
              className="items-center gap-1"
              accessible={!canReadFull}
              accessibilityLabel={canReadFull ? undefined : name}
            >
              <ZikrTextTap
                enabled={canReadFull}
                label={name}
                hint={t('app.zikr.readFull')}
                onPress={() => setFullOpen(true)}
              >
                <Text
                  variant="h2"
                  weight="regular"
                  tone="hero"
                  // Side room keeps the first line inside the arch's curve, which clips (a long line wrapped
                  // past it at 411 dp).
                  className="self-stretch px-6 text-center"
                  style={{ writingDirection: 'rtl', fontSize: 28 }}
                  accessibilityLanguage="ar"
                  numberOfLines={ARCH_LINES.arabic}
                  onTextLayout={onLayoutOf(zikr.arabic ?? '', ARCH_LINES.arabic)}
                  testID="zikr-arch-arabic"
                >
                  {zikr.arabic ?? ''}
                </Text>
                <Text
                  variant="small"
                  tone="heroGold"
                  className="self-stretch text-center"
                  fullWidth
                  numberOfLines={canReadFull ? 1 : ARCH_LINES.transliteration}
                  onTextLayout={onLayoutOf(zikr.transliteration ?? '', ARCH_LINES.transliteration)}
                  testID="zikr-arch-transliteration"
                >
                  {zikr.transliteration ?? ''}
                </Text>
                {/* A long zikr keeps the arch calm: its meaning is in the full-text sheet (owner, 2026-12-13). */}
                {canReadFull ? null : (
                  <Text
                    variant="small"
                    tone="hero"
                    className="self-stretch text-center opacity-80"
                    fullWidth
                    numberOfLines={ARCH_LINES.meaning}
                    onTextLayout={onLayoutOf(zikr.meaning ?? '', ARCH_LINES.meaning)}
                    testID="zikr-arch-meaning"
                  >
                    {zikr.meaning ?? ''}
                  </Text>
                )}
              </ZikrTextTap>
              {canReadFull ? (
                <PressableScale
                  onPress={() => setFullOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('app.zikr.readFull')}: ${name}`}
                  containerClassName="min-h-tap items-center justify-center"
                  className="flex-row items-center gap-1 rounded-full border border-hero-gold/40 px-3 py-1"
                  testID="zikr-read-full"
                >
                  <Icon name="book" size={16} color="hero-gold" />
                  <Text variant="small" tone="heroGold" weight="semibold">
                    {t('app.zikr.readFull')}
                  </Text>
                </PressableScale>
              ) : null}
            </Animated.View>
          </ArchHero>
        </Enter>

        <Enter index={3} className="flex-1">
          {snap.status === 'error' ? (
            <View className="flex-1 items-center justify-center px-4">
              <Text tone="muted" className="text-center">
                {t('app.zikr.storageError')}
              </Text>
            </View>
          ) : (
            <CounterDial {...dial} active={!focus} />
          )}
        </Enter>

        <Enter index={4} className="flex-row items-center justify-between">
          <BottomAction icon="undo" label={t('app.zikr.undo')} onPress={onUndo} mirror />
          {snap.status === 'error' ? null : (
            <IconButton
              icon="expand"
              label={t('app.zikr.focus.openLabel')}
              onPress={() => setFocus(true)}
              testID="zikr-focus-open"
            />
          )}
          <BottomAction
            icon="refresh"
            label={t('zikr.resetBtn')}
            onPress={() => setConfirmReset(true)}
            end
          />
        </Enter>
      </View>

      <FocusMode
        visible={focus}
        onClose={() => setFocus(false)}
        name={name}
        arabic={zikr.arabic ?? ''}
        dial={dial}
        onUndo={onUndo}
      />
      <CustomizeSheet
        visible={customize}
        onClose={() => setCustomize(false)}
        targetLabel={snap.targetOn ? num(snap.target) : t('app.zikr.customize.targetOff')}
        onOpenTarget={() => {
          setCustomize(false);
          setSheet(true);
        }}
        goalLabel={num(snap.goal.dailyTarget)}
        onOpenGoal={() => {
          setCustomize(false);
          setGoal(true);
        }}
        onOpenList={() => {
          setCustomize(false);
          setPicker(true);
        }}
      />
      {/* A new key each time it opens, so the sheet starts from the saved goal. */}
      <GoalSheet
        key={goal ? 'open' : 'closed'}
        visible={goal}
        onClose={() => setGoal(false)}
        lang={lang}
        goal={snap.goal}
        onSave={(g) => store.setGoal(g)}
      />
      <ZikrListSheet
        visible={picker}
        onClose={() => setPicker(false)}
        lang={lang}
        list={snap.list}
        selected={type}
        todayCounts={todayCounts}
        onSelect={onSelect}
        onRemove={(n) => store.removeFromList(n)}
        onOpenLibrary={() => router.push('/zikr/library')}
      />
      <FullTextSheet
        visible={fullOpen}
        onClose={() => setFullOpen(false)}
        title={name}
        text={fullOpen ? zikrFullText(type, meaningLang, tMeaning) : null}
      />
      <TargetSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        lang={lang}
        targetOn={snap.targetOn}
        target={snap.target}
        onChoose={(v) => store.setTarget(v)}
      />
      <Dialog
        visible={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t('zikr.resetConfirmTitle', { name })}
        message={t('app.zikr.resetNote', { count: num(count) })}
        actions={[
          { label: t('zikr.resetBtn'), variant: 'danger', onPress: onReset },
          { label: t('common.cancel'), onPress: () => setConfirmReset(false) },
        ]}
      />
    </Screen>
  );
}

/** Undo and Reset sit at the bottom, away from the counting area's middle and the top corners. */
function BottomAction({
  icon,
  label,
  onPress,
  mirror,
  end,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  mirror?: boolean;
  end?: boolean;
}) {
  return (
    <PressableScale
      haptic={false}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`min-h-tap flex-row items-center gap-2 rounded-full bg-surface/60 px-4 ${
        end ? 'flex-row-reverse' : ''
      }`}
    >
      <Icon name={icon} size={20} mirrorInRtl={mirror} />
      <Text variant="small" weight="semibold" tight>
        {label}
      </Text>
    </PressableScale>
  );
}

/** The screen's parts arrive in a short stagger when it opens (a fade with reduce motion). */
function Enter({
  index,
  className,
  children,
}: {
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Rise index={index} className={className}>
      {children}
    </Rise>
  );
}

/** The arch text: a tap opens the whole zikr when there is more of it; otherwise plain text. */
function ZikrTextTap({
  enabled,
  label,
  hint,
  onPress,
  children,
}: {
  enabled: boolean;
  label: string;
  hint: string;
  onPress: () => void;
  children: ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      containerClassName="self-stretch"
      className="items-center gap-1"
      testID="zikr-text"
    >
      {children}
    </PressableScale>
  );
}

const KEEP_AWAKE_TAG = 'zikr-counter';
