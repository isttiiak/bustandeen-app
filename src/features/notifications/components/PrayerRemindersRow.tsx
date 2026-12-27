import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PRAYER_NAME_KEY } from '@/features/prayer-times/logic/timeline';
import { Icon } from '@/ui/Icon';
import { ListItem } from '@/ui/Layout';

import { PRAYERS } from '../logic/prayerReminders';
import { usePrayerReminders } from '../store';

/** The way to the prayer reminders page, saying what is on. */
export function PrayerRemindersRow({ testID }: { testID: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { on, prayers } = usePrayerReminders();
  const state = !on
    ? t('prayerReminders.moreOff')
    : prayers.length === PRAYERS.length
      ? t('prayerReminders.moreAll')
      : prayers.map((p) => t(PRAYER_NAME_KEY[p])).join(', ') || t('prayerReminders.moreNone');
  return (
    <ListItem
      title={t('prayerReminders.title')}
      subtitle={state}
      leading={<Icon name="bell" size={20} color="emerald" />}
      onPress={() => router.push('/prayer-reminders')}
      testID={testID}
    />
  );
}
