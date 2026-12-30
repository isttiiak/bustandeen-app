import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { AvatarId } from '../content/avatars';
import { ProfilePicture } from './ProfilePicture';

function Figure({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <Card className="flex-1 items-center gap-0.5 p-3" testID={testID}>
      <View accessible className="items-center gap-0.5 self-stretch">
        <Text variant="title" display weight="bold" tone="gold" tabular>
          {value}
        </Text>
        <Text variant="small" tone="muted" className="self-stretch text-center" fullWidth>
          {label}
        </Text>
      </View>
    </Card>
  );
}

/** Who is signed in, at the top of the profile page, with what they have counted (web `ProfileSummaryCard`). */
export function ProfileHead({
  name,
  email,
  since,
  avatar,
  onPicture,
  totalZikr,
  bestStreak,
}: {
  name: string | null;
  email: string;
  /** When the account was made (ISO). */
  since?: string;
  avatar?: AvatarId;
  onPicture: () => void;
  /** Null: not known. */
  totalZikr: number | null;
  bestStreak: number | null;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const count = (n: number | null) =>
    n === null ? '-' : digits(n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US'), lang);
  return (
    <View className="gap-3 py-2" testID="profile-head">
      <View className="items-center gap-2">
        <PressableScale
          onPress={onPicture}
          accessibilityRole="button"
          accessibilityLabel={t('app.profile.changePicture')}
          testID="profile-picture"
        >
          <ProfilePicture avatar={avatar} name={name ?? email} large />
          <View className="absolute bottom-0 end-0 h-8 w-8 items-center justify-center rounded-full border border-border bg-surface">
            <Icon name="pencil" size={16} color="gold" />
          </View>
        </PressableScale>
        {name ? (
          <Text variant="h2" fullWidth className="self-stretch text-center">
            {name}
          </Text>
        ) : null}
        {since ? (
          <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
            {t('app.profile.since', {
              date: civil(new Date(since).toISOString().slice(0, 10), lang, {
                month: 'long',
                year: 'numeric',
              }),
            })}
          </Text>
        ) : null}
      </View>
      <View className="flex-row gap-3">
        <Figure
          label={t('app.profile.totalZikr')}
          value={count(totalZikr)}
          testID="profile-total-zikr"
        />
        <Figure
          label={t('app.profile.bestStreak')}
          value={
            bestStreak === null
              ? '-'
              : t('app.profile.days', { count: bestStreak, n: count(bestStreak) })
          }
          testID="profile-best-streak"
        />
      </View>
    </View>
  );
}
