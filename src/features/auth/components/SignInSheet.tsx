import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

/**
 * What a guest sees on the first try to save a record (web `SignInSheet`): why an account helps, never a lock.
 * "Keep exploring" changes nothing. Only Salat uses it so far.
 */
export function SignInSheet({
  visible,
  onClose,
  feature,
}: {
  visible: boolean;
  onClose: () => void;
  feature: 'salat';
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const go = (to: '/sign-up' | '/sign-in') => {
    // Closed first: a sheet left open would cover the page it leads to.
    onClose();
    router.push(to);
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(`signInGate.${feature}.title`)}
      closeLabel={t('signInGate.keepExploring')}
    >
      <View className="gap-4" testID="sign-in-sheet">
        <View className="flex-row items-start gap-3">
          <Icon name="shield" size={24} color="emerald" />
          <Text tone="muted" className="flex-1">
            {t(`signInGate.${feature}.desc`)}
          </Text>
        </View>
        <View className="gap-2">
          <Button label={t('signInGate.createAccount')} onPress={() => go('/sign-up')} fill />
          <Button
            variant="secondary"
            label={t('signInGate.signIn')}
            onPress={() => go('/sign-in')}
            fill
          />
          <Button variant="quiet" label={t('signInGate.keepExploring')} onPress={onClose} fill />
        </View>
      </View>
    </Sheet>
  );
}
