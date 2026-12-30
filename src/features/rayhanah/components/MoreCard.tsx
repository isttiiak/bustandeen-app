import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { useRayhanah } from '../hooks/useRayhanah';
import { useDiscreet } from '../hooks/useRayhanahExcuse';
import { questionWaits } from '../logic/record';
import { Flower } from './Flower';

/** Her card in More, for sisters. Discreet mode names it "Wellness", without the flower. */
export function RayhanahMoreCard() {
  // Nothing of it runs for anyone else.
  const signedIn = useAuth().status === 'signed_in';
  const female = useAccountGender() === 'female';
  return signedIn && female ? <Tile /> : null;
}

function Tile() {
  const { t } = useTranslation();
  const router = useRouter();
  const discreet = useDiscreet();
  const { record, today } = useRayhanah();
  const title = t(discreet ? 'rayhanah.wellness' : 'rayhanah.title');
  // Nothing outside her page says that a question waits, so a plain dot does here (owner, 2026-12-29).
  const dot = !!record && questionWaits(record, today);
  return (
    <View className="flex-1">
      <Card
        onPress={() => router.push('/rayhanah')}
        accessibilityLabel={dot ? t('app.rayhanahDot', { title }) : title}
        testID="more-rayhanah"
        containerClassName="grow"
        className="min-h-28 grow justify-between gap-3 p-4"
      >
        <View className="h-10 flex-row items-start justify-between">
          {discreet ? <Icon name="leaf" size={40} color="emerald" /> : <Flower size={40} />}
          {dot ? (
            <View testID="more-rayhanah-dot" className="h-2.5 w-2.5 rounded-full bg-emerald" />
          ) : null}
        </View>
        <Text variant="lead" display weight="bold" fullWidth>
          {title}
        </Text>
      </Card>
    </View>
  );
}
