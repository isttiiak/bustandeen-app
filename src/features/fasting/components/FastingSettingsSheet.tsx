import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { formatHijri } from '@/features/hijri/logic/format';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Option, Switch } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { SAMPLE_DEBTS, sampleHijri, setFastProto, useFastProto } from '../proto';

const SHIFTS = [-2, -1, 0, 1, 2] as const;
const BEFORE = [0, 15, 30, 45, 60] as const;

/**
 * Fasting settings, from both pages (owner, 2026-12-23): the Hijri date first, because everything here rests on it.
 * Prototype: the choices move the sample pages and are not saved. The real sheet writes the same Hijri setting as the
 * More screen and the calendar (`HijriDateSetting`), so there is one setting with one more door.
 */
export function FastingSettingsSheet({
  visible,
  onClose,
  today,
}: {
  visible: boolean;
  onClose: () => void;
  /** The day whose Hijri date is previewed. */
  today: string;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const p = useFastProto();
  const num = (n: number) => digits(n, lang);
  const shiftLabel = (d: number) =>
    d === 0
      ? t('settings.hijriDefault')
      : d === 1
        ? t('settings.hijriPlus')
        : d === -1
          ? t('settings.hijriMinus')
          : t('fasting.hijriDays', { n: `${d > 0 ? '+' : '−'}${num(Math.abs(d))}` });
  const done = SAMPLE_DEBTS.qada.done;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('fasting.settingsTitle')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 12 }} testID="fasting-settings">
        <Section title={t('settings.hijriSection')}>
          <Text weight="bold" tone="gold" testID="settings-hijri-today">
            {`${t('settings.hijriToday')} ${formatHijri(sampleHijri(today, p.hijri ?? 0), lang) ?? '-'}`}
          </Text>
          <Option
            label={t('settings.hijriAuto')}
            description={t('fasting.hijriAutoSample')}
            selected={p.hijri === null}
            onPress={() => setFastProto({ hijri: null })}
            testID="fast-hijri-auto"
          />
          <Text variant="small" tone="muted">
            {t('settings.hijriManualLabel')}
          </Text>
          <Choices
            options={SHIFTS.map((d) => ({ value: d, label: shiftLabel(d) }))}
            value={p.hijri}
            onPick={(d) => setFastProto({ hijri: d })}
            id="fast-hijri"
          />
          <Text variant="caption" tone="muted">
            {t('settings.hijriNote')}
          </Text>
        </Section>

        <Section title={t('fasting.remindersTitle')}>
          <View>
            <Text weight="semibold">{t('fasting.suhoorReminder')}</Text>
            <Text variant="small" tone="muted">
              {t('fasting.suhoorReminderDetail')}
            </Text>
          </View>
          <Choices
            options={BEFORE.map((m) => ({
              value: m,
              label: m ? t('fasting.reminderMinutes', { n: num(m) }) : t('fasting.reminderOff'),
            }))}
            value={p.suhoorReminder}
            onPick={(m) => setFastProto({ suhoorReminder: m })}
            id="fast-suhoor"
          />
          <Toggle
            title={t('fasting.iftarReminder')}
            detail={t('fasting.iftarReminderDetail')}
            value={p.iftarReminder}
            onChange={(v) => setFastProto({ iftarReminder: v })}
          />
        </Section>

        <Section title={t('fasting.qadaOwedTitle')}>
          <View className="flex-row items-center gap-3">
            <Text variant="small" tone="muted" className="flex-1">
              {t('fasting.qadaOwedDetail', { done: num(done), left: num(p.qadaOwed - done) })}
            </Text>
            <IconButton
              icon="minus"
              label={t('fasting.fewer')}
              disabled={p.qadaOwed <= done}
              onPress={() => setFastProto({ qadaOwed: p.qadaOwed - 1 })}
              testID="qada-fewer"
            />
            <Text variant="title" weight="bold" tabular className="min-w-[32px] text-center">
              {num(p.qadaOwed)}
            </Text>
            <IconButton
              icon="plus"
              label={t('fasting.more')}
              onPress={() => setFastProto({ qadaOwed: p.qadaOwed + 1 })}
              testID="qada-more"
            />
          </View>
          <Text variant="caption" tone="muted">
            {t('fasting.websiteSetup')}
          </Text>
        </Section>

        <Toggle
          title={t('fasting.onHome')}
          value={p.homeCard}
          onChange={(v) => setFastProto({ homeCard: v })}
        />
      </ScrollView>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2.5">
      <Text weight="bold" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A wrapping row of choices, each 48 dp: five labels never fit one line in Bangla. */
function Choices<T extends number>({
  options,
  value,
  onPick,
  id,
}: {
  options: readonly { value: T; label: string }[];
  value: number | null;
  onPick: (v: T) => void;
  id: string;
}) {
  return (
    <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <PressableScale
            key={o.value}
            haptic="select"
            onPress={() => onPick(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={o.label}
            containerClassName="grow"
            className={`min-h-tap min-w-tap items-center justify-center rounded-control border px-3 ${selected ? 'border-emerald bg-emerald/10' : 'border-border bg-surface/50'}`}
            testID={`${id}-${o.value}`}
          >
            <Text variant="small" weight="bold" tight>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

function Toggle({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View className="min-h-tap flex-row items-center gap-3">
      <View className="flex-1">
        <Text weight="semibold">{title}</Text>
        {detail ? (
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} label={title} />
    </View>
  );
}
