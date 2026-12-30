import { useEffect, useRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  ScrollView,
  View,
  type ViewInstance,
} from 'react-native';

import { Rise } from '@/ui/motion';
import { Text } from '@/ui/Text';

/** One page of the story: the words under the garden, and its buttons at the bottom where the thumb is. */
export function Page({
  top,
  title,
  stepOf,
  body,
  children,
  footer,
  testID,
}: {
  /** The room the garden takes. */
  top: number;
  title: string;
  /** "Step 3 of 8", read with the title. */
  stepOf: string;
  body?: string;
  children?: ReactNode;
  footer: ReactNode;
  testID: string;
}) {
  // A screen reader starts each page at its title, not at the button that was tapped before.
  const head = useRef<ViewInstance>(null);
  useEffect(() => {
    const id = setTimeout(() => {
      if (head.current) AccessibilityInfo.sendAccessibilityEvent(head.current, 'focus');
    }, 400);
    return () => clearTimeout(id);
  }, []);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} testID={testID}>
      <View style={{ height: top }} />
      <ScrollView
        className="flex-1"
        contentContainerClassName="w-full max-w-[640px] gap-4 self-center px-5 pb-4 pt-3"
        keyboardShouldPersistTaps="handled"
        // On a small phone some of the page is below the edge: the bar says so.
        persistentScrollbar
      >
        <Rise>
          <View
            ref={head}
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${title}. ${stepOf}`}
          >
            <Text variant="h2" fullWidth className="self-stretch text-center">
              {title}
            </Text>
          </View>
        </Rise>
        {body ? (
          <Rise index={1}>
            <Text tone="muted" fullWidth className="self-stretch text-center">
              {body}
            </Text>
          </Rise>
        ) : null}
        {children ? <Rise index={2}>{children}</Rise> : null}
      </ScrollView>
      <View className="w-full max-w-[640px] gap-2 self-center px-5 pb-3 pt-2">{footer}</View>
    </KeyboardAvoidingView>
  );
}
