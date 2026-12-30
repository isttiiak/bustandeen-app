import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { useLang } from '@/features/settings/langStore';
import { Text } from '@/ui/Text';

/** The first letter of the name in a circle. Decorative: the name stands beside it. */
export function Initial({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <View
      className={`items-center justify-center rounded-full border-2 bg-deep ${
        large ? 'h-24 w-24 border-emerald' : 'h-14 w-14 border-hero-gold'
      }`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        variant={large ? 'h1' : 'title'}
        weight="bold"
        tone="emerald"
        tight
        maxFontSizeMultiplier={1}
      >
        {[...name.trim()][0]?.toUpperCase() ?? ''}
      </Text>
    </View>
  );
}

/** Who is signed in, at the top of the profile page. */
export function ProfileHead({
  name,
  email,
  since,
}: {
  name: string | null;
  email: string;
  /** When the account was made (ISO). */
  since?: string;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <View className="items-center gap-2 py-2" testID="profile-head">
      <Initial name={name ?? email} large />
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
  );
}
