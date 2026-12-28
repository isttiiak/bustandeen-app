import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useSavedPlace } from '@/features/place/store';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { askExactAlarms, askNotifications } from '@/platform/reminders';
import { Switch } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { INEXACT_LEAD, SUHOOR_LEADS } from '../logic/fastingReminders';
import {
  chooseIftarReminder,
  chooseSuhoorReminder,
  useReminderPermissions,
  useReminderSettings,
} from '../store';
import { askPhone, ReminderNotice } from './ReminderNotice';

/**
 * Suhoor and iftar reminders in Fasting settings and in Settings (P7-10; the choices as approved in P7-05). Turning one on is when the
 * phone asks its question. What stands in the way is said below, one thing at a time, with the way to change it.
 */
export function FastingReminderSettings({
  onLeave,
  heading = true,
  note,
}: {
  onLeave: () => void;
  /** False where the sheet's own title says it. */
  heading?: boolean;
  /** A line of the screen's own under the explanation. */
  note?: ReactNode;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { suhoor, iftar } = useReminderSettings();
  const allowed = useReminderPermissions();
  const place = useSavedPlace();
  const on = suhoor > 0 || iftar;

  const askIfNeeded = () => {
    if (allowed?.notifications !== 'granted') {
      void askPhone(() => askNotifications('fasting', t('fasting.remindersTitle')));
    }
  };

  return (
    <View className="gap-2.5" testID="fasting-reminders">
      {heading ? (
        <Text weight="bold" accessibilityRole="header">
          {t('fasting.remindersTitle')}
        </Text>
      ) : null}
      <Text variant="small" tone="muted" fullWidth>
        {t('fasting.remindersScope')}
      </Text>
      {note}
      <View>
        <Text weight="semibold">{t('fasting.suhoorReminder')}</Text>
        <Text variant="small" tone="muted">
          {t('fasting.suhoorReminderDetail')}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
        {SUHOOR_LEADS.map((m) => {
          const selected = suhoor === m;
          const label = m
            ? t('fasting.reminderMinutes', { n: digits(m, lang) })
            : t('fasting.reminderOff');
          return (
            <PressableScale
              key={m}
              haptic="select"
              onPress={() => {
                chooseSuhoorReminder(m);
                if (m) askIfNeeded();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={`${t('fasting.suhoorReminder')}, ${label}`}
              testID={`remind-suhoor-${m}`}
              className={`min-h-tap min-w-tap items-center justify-center rounded-control border px-3 ${
                selected ? 'border-emerald bg-emerald/10' : 'border-border bg-surface/50'
              }`}
            >
              <Text tight weight={selected ? 'bold' : 'medium'}>
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text weight="semibold">{t('fasting.iftarReminder')}</Text>
          <Text variant="small" tone="muted">
            {t('fasting.iftarReminderDetail')}
          </Text>
        </View>
        <Switch
          value={iftar}
          onValueChange={(v) => {
            chooseIftarReminder(v);
            if (v) askIfNeeded();
          }}
          label={t('fasting.iftarReminder')}
          testID="remind-iftar"
        />
      </View>
      {!on ? null : !place ? (
        <ReminderNotice
          text={t('ramadan.setLocationPrompt')}
          action={t('home.setLocationShort')}
          onPress={() => {
            onLeave();
            router.push('/place');
          }}
          testID="remind-place"
        />
      ) : allowed && allowed.notifications !== 'granted' ? (
        <ReminderNotice
          text={t('fasting.remindersBlocked')}
          action={t('fasting.remindersAllow')}
          onPress={() =>
            allowed.notifications === 'ask' ? askIfNeeded() : void Linking.openSettings()
          }
          testID="remind-blocked"
        />
      ) : allowed && !allowed.exact ? (
        <ReminderNotice
          text={
            suhoor > 0
              ? `${t('fasting.remindersLate')} ${t('fasting.remindersLateSuhoor', { n: digits(INEXACT_LEAD, lang) })}`
              : t('fasting.remindersLate')
          }
          action={t('fasting.remindersExact')}
          onPress={() => void askPhone(askExactAlarms)}
          testID="remind-late"
        />
      ) : null}
    </View>
  );
}
