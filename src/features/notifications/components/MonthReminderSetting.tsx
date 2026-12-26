import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useSavedPlace } from '@/features/place/store';
import { askNotifications } from '@/platform/reminders';
import { Switch } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

import { chooseMonthReminder, useMonthReminder, useReminderPermissions } from '../store';
import { askPhone, ReminderNotice } from './ReminderNotice';

/** "Remind me in the evening" under "Your answer" in the date setting. Turning it on is when the phone asks its question.
 *  `onLeave`: closes the sheet it stands in before another page opens. */
export function MonthReminderSetting({ onLeave }: { onLeave?: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const on = useMonthReminder();
  const allowed = useReminderPermissions();
  const place = useSavedPlace();
  const askIfNeeded = () => {
    if (allowed?.notifications !== 'granted') {
      void askPhone(() => askNotifications('month', t('hijriAsk.remindChannel')));
    }
  };
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text weight="semibold">{t('hijriAsk.remind')}</Text>
          <Text variant="small" tone="muted">
            {t('hijriAsk.remindDetail')}
          </Text>
        </View>
        <Switch
          value={on}
          onValueChange={(v) => {
            chooseMonthReminder(v);
            if (v) askIfNeeded();
          }}
          label={t('hijriAsk.remind')}
          testID="remind-month"
        />
      </View>
      {!on ? null : !place ? (
        <ReminderNotice
          text={t('hijriAsk.remindPlace')}
          action={t('home.setLocationShort')}
          onPress={() => {
            onLeave?.();
            router.push('/place');
          }}
          testID="remind-month-place"
        />
      ) : allowed && allowed.notifications !== 'granted' ? (
        <ReminderNotice
          text={t('fasting.remindersBlocked')}
          action={t('fasting.remindersAllow')}
          onPress={() =>
            allowed.notifications === 'ask' ? askIfNeeded() : void Linking.openSettings()
          }
          testID="remind-month-blocked"
        />
      ) : null}
    </View>
  );
}
