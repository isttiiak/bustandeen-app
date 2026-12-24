import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { useSaveGender } from '../hooks/useSaveGender';
import { useGenderMissing } from '../profile';
import { ErrorNote } from './parts';

/** Asks an account without a gender, such as one made with Google (web `GenderGate`). Nothing waits for the answer. */
export function GenderCard({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const missing = useGenderMissing(uid);
  const save = useSaveGender(uid);
  if (!missing) return null;
  return (
    <Card className="gap-3 p-4">
      <Text>{t('genderGate.bannerPrompt')}</Text>
      {save.isError ? <ErrorNote message={t('genderGate.error')} /> : null}
      <View className="flex-row gap-3">
        {(['male', 'female'] as const).map((g) => (
          <View key={g} className="flex-1">
            <Button
              fill
              variant="secondary"
              label={t(g === 'male' ? 'genderGate.brother' : 'genderGate.sister')}
              disabled={save.isPending}
              onPress={() => save.mutate(g)}
              testID={`gender-${g}`}
            />
          </View>
        ))}
      </View>
    </Card>
  );
}
