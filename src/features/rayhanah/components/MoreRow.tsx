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

/** The way in from More, for sisters. Discreet mode names it "Wellness", without the flower. */
export function RayhanahMoreRow() {
  // Nothing of it runs for anyone else.
  const signedIn = useAuth().status === 'signed_in';
  const female = useAccountGender() === 'female';
  return signedIn && female ? <Row /> : null;
}

function Row() {
  const { t } = useTranslation();
  const router = useRouter();
  const discreet = useDiscreet();
  const { record, today } = useRayhanah();
  const title = t(discreet ? 'rayhanah.wellness' : 'rayhanah.title');
  // In discreet mode Home, Salat and Fasting do not say that a question waits, so a plain dot does here (owner, 2026-12-29).
  const dot = discreet && !!record && questionWaits(record, today);
  return (
    <Card
      onPress={() => router.push('/rayhanah')}
      accessibilityLabel={dot ? t('app.rayhanahDot', { title }) : title}
      testID="more-rayhanah"
      className="min-h-14 flex-row items-center gap-2.5 p-3"
    >
      {discreet ? <Icon name="leaf" size={22} color="emerald" /> : <Flower size={22} />}
      <Text weight="bold" className="flex-1">
        {title}
      </Text>
      {dot ? (
        <View testID="more-rayhanah-dot" className="h-2.5 w-2.5 rounded-full bg-emerald" />
      ) : null}
      <Icon name="chevron-end" size={18} mirrorInRtl />
    </Card>
  );
}
