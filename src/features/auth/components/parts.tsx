import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { openPage } from '@/platform/openPage';
import { ArchHero } from '@/ui/Art';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

// Shared by the sign-in, sign-up and reset screens (web `components/auth/authParts.tsx`).

/** The one arch of an account screen: a mark, a title and a line or two. */
export function AuthHero({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <ArchHero>
      <View className="items-center gap-2">
        <Icon name={icon} size={32} color="hero-gold" />
        <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
          {title}
        </Text>
        {children}
      </View>
    </ArchHero>
  );
}

export function HeroLine({ children, strong }: { children: string; strong?: boolean }) {
  return (
    <Text
      variant={strong ? 'body' : 'small'}
      weight={strong ? 'bold' : 'regular'}
      tone={strong ? 'heroGold' : 'hero'}
      fullWidth
      className="self-stretch text-center"
    >
      {children}
    </Text>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={message}
      className="flex-row gap-2 rounded-control border border-danger/40 bg-danger/10 p-3"
    >
      <Icon name="alert" size={20} color="danger" />
      <Text variant="small" tone="danger" className="flex-1">
        {message}
      </Text>
    </View>
  );
}

export function DoneNote({ message }: { message: string }) {
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={message}
      className="min-h-tap flex-row items-center justify-center gap-2"
    >
      <Icon name="check" size={18} color="emerald" />
      <Text variant="small" tone="emerald" weight="semibold" className="shrink">
        {message}
      </Text>
    </View>
  );
}

/** A question and its quiet answer: "Don't have an account? Sign up". The question is part of the spoken name. */
export function TextAction({
  before,
  label,
  onPress,
  disabled,
  testID,
}: {
  before?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <PressableScale
      haptic={false}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={before ? `${before} ${label}` : label}
      testID={testID}
      className="min-h-tap flex-row flex-wrap items-center justify-center gap-x-1"
    >
      {before ? (
        <Text variant="small" tone="muted">
          {before}
        </Text>
      ) : null}
      <Text variant="small" tone="emerald" weight="bold">
        {label}
      </Text>
    </PressableScale>
  );
}

const PAGES = [
  ['terms', 'https://bustandeen.com/terms'],
  ['privacy', 'https://bustandeen.com/privacy'],
] as const;

/** What continuing agrees to, then the two pages as links of their own: a link inside the sentence would be
 *  smaller than a 48 dp target. */
export function LegalLine({ mode }: { mode: 'signIn' | 'signUp' }) {
  const { t } = useTranslation();
  return (
    <View>
      <Text variant="caption" tone="muted" fullWidth className="self-stretch text-center">
        {t(mode === 'signIn' ? 'legal.agreeSignIn' : 'legal.agreeSignUp')}
      </Text>
      <View className="flex-row flex-wrap justify-center gap-x-6">
        {PAGES.map(([key, url]) => (
          <PressableScale
            key={key}
            haptic={false}
            onPress={() => void openPage(url)}
            accessibilityRole="link"
            accessibilityLabel={t(`legal.${key}`)}
            className="min-h-tap flex-row items-center gap-1.5"
          >
            <Text variant="caption" tone="gold" weight="semibold">
              {t(`legal.${key}`)}
            </Text>
            <Icon name="external" size={12} color="gold" />
          </PressableScale>
        ))}
      </View>
    </View>
  );
}
