import type { ReactNode } from 'react';
import { View } from 'react-native';

import { PressableScale, type PressableScaleProps } from './PressableScale';
import { useElevation } from './raised';

const CARD = 'rounded-card border bg-deep';

export interface CardProps extends Omit<PressableScaleProps, 'children' | 'className'> {
  className?: string;
  children?: ReactNode;
}

/** A raised surface: height 1 of `raised.ts`.
 *  Pass `onPress` to make the whole card tappable (with press feedback and a label). */
export function Card({ className, children, onPress, ...rest }: CardProps) {
  const { card: shadow } = useElevation();
  const classes = `${CARD} ${onPress ? 'border-edge' : 'border-border'} ${className ?? ''}`.trim();
  if (onPress) {
    return (
      <PressableScale
        accessibilityRole="button"
        onPress={onPress}
        className={classes}
        shadow={shadow}
        {...rest}
      >
        {children}
      </PressableScale>
    );
  }
  return (
    <View className={classes} style={shadow} testID={rest.testID}>
      {children}
    </View>
  );
}

/** A stat tile: a card with centred content. */
export function Tile({ className, ...props }: CardProps) {
  return <Card className={`items-center p-4 ${className ?? ''}`.trim()} {...props} />;
}
