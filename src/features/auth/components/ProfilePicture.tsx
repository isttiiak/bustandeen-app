import { View } from 'react-native';
import Svg from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui/Text';

import { AVATAR_ART } from '../content/avatarArt';
import { AVATARS, type AvatarId } from '../content/avatars';

/** One of the ready-made pictures on its colour (web `AvatarDisc`). */
export function AvatarDisc({ id, size }: { id: AvatarId; size: number }) {
  const theme = useTheme();
  const tone = AVATARS.find((a) => a.id === id)?.tone ?? 'emerald';
  const ink = theme.color('on-color');
  return (
    <View
      style={{ width: size, height: size, backgroundColor: theme.color(`${tone}-dim`) }}
      className="items-center justify-center rounded-full"
    >
      <Svg
        width={size * 0.6}
        height={size * 0.6}
        viewBox="0 0 24 24"
        fill="none"
        stroke={ink}
        color={ink}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {AVATAR_ART[id]}
      </Svg>
    </View>
  );
}

/** The person's picture, else the first letter of the name in a circle. Decorative: the name stands beside it. */
export function ProfilePicture({
  avatar,
  name,
  large = false,
}: {
  avatar?: AvatarId;
  name: string;
  large?: boolean;
}) {
  return (
    <View
      className={`items-center justify-center rounded-full border-2 bg-deep ${
        large ? 'h-24 w-24 border-emerald' : 'h-14 w-14 border-hero-gold'
      }`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {avatar ? (
        <AvatarDisc id={avatar} size={large ? 88 : 48} />
      ) : (
        <Text
          variant={large ? 'h1' : 'title'}
          weight="bold"
          tone="emerald"
          tight
          maxFontSizeMultiplier={1}
        >
          {[...name.trim()][0]?.toUpperCase() ?? ''}
        </Text>
      )}
    </View>
  );
}
