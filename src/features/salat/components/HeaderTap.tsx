import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { haptic } from '@/ui/haptics';

/**
 * A card's header that opens and closes its details, as the "Details" row under it does (owner's phone test, 2026-12-28).
 * For the finger only: a screen reader reads the header's own text and uses the labelled row. Without `onPress` it is
 * plain text.
 */
export function HeaderTap({
  onPress,
  className,
  testID,
  children,
}: {
  onPress?: () => void;
  className?: string;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessible={false}
      disabled={!onPress}
      onPress={() => {
        haptic('select');
        onPress?.();
      }}
      className={className}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}
