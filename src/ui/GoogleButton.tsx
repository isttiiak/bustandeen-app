import { ActivityIndicator, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

// Google's "G". Its four colours are Google's brand requirement, so they are literal here and nowhere else
// (web `GoogleGlyph.tsx`).
const G = [
  [
    '#4285F4',
    'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z',
  ],
  [
    '#34A853',
    'M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z',
  ],
  [
    '#FBBC05',
    'M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z',
  ],
  [
    '#EA4335',
    'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z',
  ],
] as const;

export interface GoogleButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** The outlined button with Google's mark. */
export function GoogleButton({ label, onPress, loading, disabled, testID }: GoogleButtonProps) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!loading }}
      testID={testID}
      className={`min-h-tap flex-row items-center justify-center gap-3 self-stretch rounded-control border border-border bg-deep px-4 py-2 ${disabled ? 'opacity-50' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={theme.color('ink')} />
      ) : (
        <Svg width={20} height={20} viewBox="0 0 24 24">
          {G.map(([fill, d]) => (
            <Path key={fill} fill={fill} d={d} />
          ))}
        </Svg>
      )}
      <Text tight weight="bold" className="shrink text-center">
        {label}
      </Text>
    </PressableScale>
  );
}

/** "or", between two ways to do the same thing. */
export function OrDivider({ label }: { label: string }) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-px flex-1 bg-border" />
      <Text variant="small" tone="muted" className="shrink text-center">
        {label}
      </Text>
      <View className="h-px flex-1 bg-border" />
    </View>
  );
}
