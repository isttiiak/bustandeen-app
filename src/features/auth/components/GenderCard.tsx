import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { useSaveGender } from '../hooks/useSaveGender';
import { skipGender, useAskGender } from '../profile';
import { ErrorNote } from './parts';

/** Asks an account without a gender once, after sign-in: the sign-up does not ask (web `GenderGate`). Nothing waits for
 *  the answer, and it can be skipped for good. */
export function GenderCard({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const ask = useAskGender(uid);
  const save = useSaveGender(uid);
  if (!ask) return null;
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
      <Button
        fill
        variant="quiet"
        label={t('genderGate.skip')}
        onPress={() => skipGender(uid)}
        disabled={save.isPending}
        testID="gender-skip"
      />
    </Card>
  );
}
