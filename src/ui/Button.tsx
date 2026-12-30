import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import type { ColorName } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import type { HapticKind } from './haptics';
import { PressableScale } from './PressableScale';
import { Text, type TextTone } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

// Literal classes so Tailwind sees them. Primary is the solid action (white on the dim emerald, 4.8:1).
const surface: Record<ButtonVariant, string> = {
  primary: 'border border-emerald bg-emerald-dim',
  secondary: 'bg-deep border border-edge',
  quiet: '',
  danger: 'bg-danger/10 border border-danger',
};
const tone: Record<ButtonVariant, TextTone> = {
  primary: 'onColor',
  secondary: 'ink',
  quiet: 'muted',
  danger: 'danger',
};

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** After the label, e.g. the mark of a link that leaves the app. */
  iconEnd?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the parent's width. */
  fill?: boolean;
  /** In the middle of the parent's width instead of at its start. */
  center?: boolean;
  /** Must start with the visible label (doc 06 section 9). Default: the label. */
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link';
  accessibilityHint?: string;
  /** Default: the light tick of every button. */
  haptic?: HapticKind;
  testID?: string;
}

/** One primary action per screen (doc 06 section 5). 48 dp minimum height. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconEnd,
  loading,
  disabled,
  fill,
  center,
  accessibilityLabel = label,
  accessibilityRole = 'button',
  accessibilityHint,
  haptic,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;
  return (
    <View className={fill ? 'self-stretch' : `max-w-full ${center ? 'self-center' : 'self-start'}`}>
      <PressableScale
        onPress={onPress}
        haptic={haptic}
        disabled={inactive}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ busy: !!loading }}
        testID={testID}
        className={`min-h-tap flex-row items-center justify-center gap-2 rounded-control px-4 py-2 ${surface[variant]} ${disabled ? 'opacity-50' : ''}`}
      >
        {loading ? (
          <ActivityIndicator color={theme.color(variant === 'primary' ? 'on-color' : 'ink')} />
        ) : icon ? (
          <Icon name={icon} size={20} color={variant === 'primary' ? 'on-color' : 'ink'} />
        ) : null}
        {/* `shrink` leaves room for the icon: a long label wraps instead of running past the edge. */}
        <Text tight weight="bold" tone={tone[variant]} className="shrink text-center">
          {label}
        </Text>
        {iconEnd && !loading ? (
          <Icon name={iconEnd} size={18} color={variant === 'primary' ? 'on-color' : 'ink'} />
        ) : null}
      </PressableScale>
    </View>
  );
}

export interface IconButtonProps {
  icon: IconName;
  /** Required: an icon alone has no name for a screen reader. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** No round background: a quiet action that repeats in a list. */
  plain?: boolean;
  /** Set for something that is on (saved): shown in full, also when `plain`. */
  color?: ColorName;
  testID?: string;
}

/** A 48 dp icon-only button. */
export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  plain,
  color,
  testID,
}: IconButtonProps) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      className={`h-tap w-tap items-center justify-center rounded-full ${plain ? (color ? '' : 'opacity-70') : 'border border-edge bg-deep'} ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon name={icon} size={22} color={color} />
    </PressableScale>
  );
}
