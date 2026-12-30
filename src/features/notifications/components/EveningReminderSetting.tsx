import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { SwitchSetting } from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { askExactAlarms, askNotifications } from '@/platform/reminders';
import { Chip } from '@/ui/Inputs';

import {
  chooseEveningReminder,
  chooseEveningTime,
  EVENING_TIMES,
  useEveningReminder,
  useReminderPermissions,
} from '../store';
import { askPhone, ReminderNotice } from './ReminderNotice';

/** "10:10 PM" of minutes after midnight, on the phone's own clock. */
const clock = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** The evening reminder to fill in the trackers. Turning it on is when the phone asks its question. */
export function EveningReminderSetting() {
  const { t } = useTranslation();
  const lang = useLang();
  const { on, at } = useEveningReminder();
  const allowed = useReminderPermissions();
  const ask = () => void askPhone(() => askNotifications('evening', t('app.eveningReminder.name')));
  return (
    <SwitchSetting
      icon="pencil"
      title={t('app.eveningReminder.name')}
      detail={t('app.eveningReminder.detail')}
      value={on}
      onChange={(v) => {
        chooseEveningReminder(v);
        if (v && allowed?.notifications !== 'granted') ask();
      }}
      testID="remind-evening"
    >
      {on ? (
        <View className="gap-2.5">
          <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
            {EVENING_TIMES.map((m) => (
              <Chip
                key={m}
                label={digits(clock(m), lang)}
                selected={m === at}
                onPress={() => chooseEveningTime(m)}
                testID={`remind-evening-${m}`}
              />
            ))}
          </View>
          {allowed && allowed.notifications !== 'granted' ? (
            <ReminderNotice
              text={t('fasting.remindersBlocked')}
              action={t('fasting.remindersAllow')}
              onPress={() =>
                allowed.notifications === 'ask' ? ask() : void Linking.openSettings()
              }
              testID="remind-evening-blocked"
            />
          ) : allowed && !allowed.exact ? (
            <ReminderNotice
              text={t('fasting.remindersLate')}
              action={t('fasting.remindersExact')}
              onPress={() => void askPhone(askExactAlarms)}
              testID="remind-evening-late"
            />
          ) : null}
        </View>
      ) : null}
    </SwitchSetting>
  );
}
