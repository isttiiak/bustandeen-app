import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

const WORDS = {
  notifications: {
    title: 'prayerReminders.askTitle',
    body: 'prayerReminders.askBody',
    note: 'prayerReminders.askNote',
    go: 'prayerReminders.askGo',
    no: 'prayerReminders.askNo',
  },
  exact: {
    title: 'prayerReminders.exactTitle',
    body: 'prayerReminders.exactBody',
    note: 'prayerReminders.exactNote',
    go: 'prayerReminders.exactGo',
    no: 'prayerReminders.exactNo',
  },
} as const;
export type AskStep = keyof typeof WORDS;

/** Says in plain words what the phone will ask, before it asks. Closing it any way is "no". */
export function ReminderAsk({
  step,
  visible,
  onGo,
  onNo,
}: {
  step: AskStep;
  visible: boolean;
  onGo: () => void;
  onNo: () => void;
}) {
  const { t } = useTranslation();
  const words = WORDS[step];
  return (
    <Sheet visible={visible} onClose={onNo} title={t(words.title)} closeLabel={t('app.closeSheet')}>
      <View className="gap-3" testID={`ask-${step}`}>
        <Text>{t(words.body)}</Text>
        <Text variant="small" tone="muted">
          {t(words.note)}
        </Text>
        <Button label={t(words.go)} onPress={onGo} fill testID={`ask-${step}-go`} />
        <Button label={t(words.no)} variant="quiet" onPress={onNo} fill testID={`ask-${step}-no`} />
      </View>
    </Sheet>
  );
}
