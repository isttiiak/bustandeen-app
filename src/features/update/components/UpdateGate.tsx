import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Linking, Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appSignOutSync } from '@/features/auth/signOutSync';
import { queueAccount } from '@/sync/appOutbox';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { STORE_URL } from '../logic/config';
import { useUpdateView } from '../store';

/** Covers the app when this build can no longer be used. The screens below stay as they are, so nothing typed or
 *  counted is lost, and the reminders keep working. */
export function UpdateGate() {
  return useUpdateView().needed ? <UpdateNeeded /> : null;
}

function UpdateNeeded() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Keyboard.dismiss();
    let here = true;
    const uid = queueAccount();
    if (uid) {
      appSignOutSync.summarise(uid).then(
        (left) => here && setWaiting(left.total > 0),
        () => undefined // the database would not open: say nothing about it
      );
    }
    return () => {
      here = false;
    };
  }, []);

  const openStore = () => {
    setFailed(false);
    Linking.openURL(STORE_URL).catch(() => setFailed(true));
  };

  return (
    // A modal, so it also covers an open sheet or dialog and a screen reader stays inside. Back leaves the app.
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => BackHandler.exitApp()}
    >
      <View className="flex-1 bg-void" testID="update-needed" accessibilityViewIsModal>
        <ScrollView
          contentContainerClassName="w-full max-w-[640px] grow items-center justify-center gap-4 self-center px-6"
          contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}
        >
          <View
            className="h-16 w-16 items-center justify-center rounded-full bg-gold/15"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon name="refresh" size={32} color="gold" />
          </View>
          <Text
            variant="h2"
            display
            fullWidth
            accessibilityRole="header"
            className="self-stretch text-center"
          >
            {t('app.update.neededTitle')}
          </Text>
          <Text tone="muted" fullWidth className="self-stretch text-center">
            {t('app.update.neededBody')}
          </Text>
          {waiting ? (
            <View
              className="flex-row gap-3 self-stretch rounded-control border border-border bg-surface/50 p-3"
              testID="update-waiting"
            >
              <Icon name="info" size={20} color="gold" />
              <Text variant="small" className="flex-1">
                {t('app.update.neededWaiting')}
              </Text>
            </View>
          ) : null}
          <Button
            fill
            icon="external"
            label={t('app.update.openStore')}
            accessibilityRole="link"
            onPress={openStore}
            testID="update-open-store"
          />
          {failed ? (
            <Text
              variant="small"
              tone="danger"
              fullWidth
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="self-stretch text-center"
            >
              {t('app.update.storeFailed')}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
