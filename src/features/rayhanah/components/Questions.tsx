import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { pickedBox, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import {
  MOMENT_SLOTS,
  type EndMark,
  type EpisodeType,
  type MomentSlot,
  type School,
  type StartMark,
} from '../types';

// "Before or after which prayer?" (web `CycleMomentQuestions.tsx`). Nobody taps at the moment it happens, so the time of the
// tap is not used: she says where in the day it was. The server reads the answers (web issue 431).

/** A sheet of hers: a title with its mark, and room to scroll. Mount its content only while open, so it starts afresh. */
export function QuestionSheet({
  visible,
  onClose,
  title,
  icon,
  testID,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  icon: ReactNode;
  testID: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} closeLabel={t('app.closeSheet')} guarded>
      <View className="flex-row items-center gap-2 pb-3" accessibilityRole="header">
        {icon}
        <Text variant="title" display weight="bold" className="flex-1">
          {title}
        </Text>
      </View>
      <ScrollView
        className="shrink"
        contentContainerStyle={{ gap: 16, paddingBottom: 8 }}
        keyboardShouldPersistTaps="handled"
        testID={testID}
      >
        {children}
      </ScrollView>
    </Sheet>
  );
}

/** One of a few answers; pink when chosen, with a ring so that colour is not the only sign. */
export function Answer({
  label,
  on,
  onPress,
  center,
  disabled = false,
  testID,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  center?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const pickedShadow = usePickedShadow();
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: on, checked: on, disabled }}
      accessibilityLabel={label.replace('\n', ', ')}
      testID={testID}
      containerClassName={center ? 'flex-1' : 'self-stretch'}
      className={`min-h-tap flex-row items-center gap-2 rounded-control px-3 py-2 ${center ? 'grow justify-center' : ''} ${pickedBox(on, 'pink')} ${disabled ? 'opacity-40' : ''}`}
      shadow={pickedShadow(on, 'pink')}
    >
      <Text
        tight
        variant="small"
        weight={on ? 'bold' : 'medium'}
        tone={on ? 'pink' : 'ink'}
        className={center ? 'text-center' : 'flex-1'}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export function YesNo({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean | null | undefined;
  onChange: (v: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text weight="bold" fullWidth>
        {label}
      </Text>
      <View className="flex-row gap-2">
        {[true, false].map((v) => (
          <Answer
            key={String(v)}
            center
            label={t(v ? 'rayhanah.moment.yes' : 'rayhanah.moment.no')}
            on={value === v}
            onPress={() => onChange(v)}
            testID={`${testID}-${v ? 'yes' : 'no'}`}
          />
        ))}
      </View>
    </View>
  );
}

export function TypePick({
  value,
  onChange,
}: {
  value: EpisodeType;
  onChange: (type: EpisodeType) => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row gap-2" accessibilityRole="radiogroup">
      <Answer
        center
        label={t('rayhanah.period')}
        on={value === 'hayd'}
        onPress={() => onChange('hayd')}
        testID="type-hayd"
      />
      <Answer
        center
        label={t('rayhanah.postNatal')}
        on={value === 'nifas'}
        onPress={() => onChange('nifas')}
        testID="type-nifas"
      />
    </View>
  );
}

/** "I don't remember", only for a period long past: today's is not forgotten. */
export interface Forgotten {
  chosen: boolean;
  onChoose: () => void;
}

function Slots({
  id,
  ask,
  value,
  onPick,
  forgotten,
}: {
  id: string;
  ask: string;
  value: MomentSlot | undefined;
  onPick: (slot: MomentSlot) => void;
  forgotten?: Forgotten;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={ask}>
      <Text weight="bold" fullWidth>
        {ask}
      </Text>
      {MOMENT_SLOTS.map((s) => (
        <Answer
          key={s}
          label={t(`rayhanah.moment.${s}`)}
          on={value === s}
          onPress={() => onPick(s)}
          testID={`${id}-${s}`}
        />
      ))}
      {forgotten ? (
        <Answer
          label={t('rayhanah.moment.forgotten')}
          on={forgotten.chosen}
          onPress={forgotten.onChoose}
          testID={`${id}-forgotten`}
        />
      ) : null}
      {forgotten?.chosen ? (
        <Text variant="small" tone="muted" fullWidth>
          {t('rayhanah.moment.forgottenNote')}
        </Text>
      ) : null}
    </View>
  );
}

export function StartQuestions({
  school,
  value,
  onChange,
  forgotten,
}: {
  school: School;
  value: StartMark | null;
  onChange: (mark: StartMark) => void;
  forgotten?: Forgotten;
}) {
  const { t } = useTranslation();
  const slot = value?.slot;
  const prayer = slot && slot !== 'morning' ? t(`prayerTimes.${slot}`) : null;
  return (
    <View className="gap-4">
      <Slots
        id="start"
        ask={t('rayhanah.moment.askStart')}
        value={slot}
        // Another time of day asks its own questions again.
        onPick={(s) => onChange({ slot: s })}
        forgotten={forgotten}
      />
      {value && prayer ? (
        <YesNo
          testID="start-prayed"
          label={t('rayhanah.moment.prayed', { prayer })}
          value={value.prayed}
          onChange={(prayed) =>
            onChange({ slot: value.slot, prayed, enough: prayed ? null : value.enough })
          }
        />
      ) : null}
      {value && prayer && value.prayed === false && school === 'majority' ? (
        <YesNo
          testID="start-enough"
          label={t('rayhanah.moment.startedEnough', { prayer })}
          value={value.enough}
          onChange={(enough) => onChange({ ...value, enough })}
        />
      ) : null}
    </View>
  );
}

export function EndQuestions({
  school,
  value,
  onChange,
  forgotten,
}: {
  school: School;
  value: EndMark | null;
  onChange: (mark: EndMark) => void;
  forgotten?: Forgotten;
}) {
  const { t } = useTranslation();
  const slot = value?.slot;
  const prayer = slot && slot !== 'morning' ? t(`prayerTimes.${slot}`) : null;
  return (
    <View className="gap-4">
      <Slots
        id="end"
        ask={t('rayhanah.moment.askEnd')}
        value={slot}
        onPick={(s) => onChange({ slot: s })}
        forgotten={forgotten}
      />
      {value && prayer ? (
        <YesNo
          testID="end-enough"
          label={t(
            school === 'hanafi'
              ? 'rayhanah.moment.endedEnoughHanafi'
              : 'rayhanah.moment.endedEnough',
            { prayer }
          )}
          value={value.enough}
          onChange={(enough) => onChange({ slot: value.slot, enough })}
        />
      ) : null}
    </View>
  );
}

/** What her answers are used for. */
export function Why() {
  const { t } = useTranslation();
  return (
    <Text variant="small" tone="muted" fullWidth>
      {t('rayhanah.moment.why')}
    </Text>
  );
}
