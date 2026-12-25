import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Tells a guest that nothing is counted, and opens sign-in. */
export function GuestLine({
  className = '',
  listening = false,
}: {
  className?: string;
  listening?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <PressableScale
      className={`min-h-tap flex-row items-center gap-2 ${className}`}
      onPress={() => router.push('/sign-in')}
      accessibilityRole="link"
      testID="reading-guest"
    >
      <Icon name="cloud" size={16} color="gold" />
      <Text variant="caption" tone="muted" className="flex-1">
        {t(listening ? 'app.quran.guestListen' : 'app.quran.guestCount')}
      </Text>
      <Icon name="chevron-end" size={14} mirrorInRtl />
    </PressableScale>
  );
}
