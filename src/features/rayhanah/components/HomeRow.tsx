import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useRayhanah } from '../hooks/useRayhanah';
import { useDiscreet } from '../hooks/useRayhanahExcuse';
import { homeRow } from '../logic/homeRow';
import { Flower } from './Flower';

/** Home, under the date: her day, a question that waits on her page, or a period expected within three days (web
 *  `HomeCycleBanners`). Never in discreet mode: a row that is there on some days only says as much as its words. */
export function RayhanahHomeRow() {
  // Nothing of it runs for anyone else.
  const signedIn = useAuth().status === 'signed_in';
  const female = useAccountGender() === 'female';
  return signedIn && female ? <Row /> : null;
}

function Row() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { record, today } = useRayhanah();
  const discreet = useDiscreet();
  if (discreet || !record) return null;
  const row = homeRow(record, today);
  if (!row) return null;
  const title =
    row.kind === 'day'
      ? t('home.rayhanahDay', { n: digits(row.day, lang) })
      : row.inDays === 0
        ? t('home.periodToday')
        : t('home.periodIn', { count: row.inDays, n: digits(row.inDays, lang) });
  const detail =
    row.kind === 'soon'
      ? row.own
        ? t('home.periodOpen')
        : null
      : row.asks === 'lastDay'
        ? t('home.rayhanahLastDay')
        : row.asks === 'stillGoing'
          ? t('home.rayhanahStillGoing')
          : null;
  return (
    <PressableScale
      onPress={() => router.push('/rayhanah')}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      testID="home-rayhanah"
      className="min-h-tap flex-row items-center gap-3 rounded-card border border-pink/40 bg-pink/10 px-4 py-3"
    >
      <Flower size={24} />
      <View className="flex-1">
        <Text weight="bold" tone="pink">
          {title}
        </Text>
        {detail ? (
          <Text variant="small" weight="medium">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-end" size={18} mirrorInRtl />
    </PressableScale>
  );
}
