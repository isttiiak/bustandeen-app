import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';

/** A link to a page the app does not have (web `pages/NotFound.tsx`, same words). */
export function NotFoundScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen>
      <View className="flex-1 justify-center">
        <EmptyState
          title={t('notFound.heading')}
          message={t('notFound.description')}
          icon="info"
          action={
            <Button
              label={t('notFound.backHome')}
              icon="home"
              onPress={() => router.replace('/')}
            />
          }
        />
      </View>
    </Screen>
  );
}
