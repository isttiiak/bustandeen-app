import type { ReactElement, ReactNode, Ref } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  View,
  type RefreshControlProps,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

export interface ScreenProps {
  children?: ReactNode;
  /** Wrap the content in a vertical scroll view. */
  scroll?: boolean;
  /** 16 dp screen gutter (default on). */
  padded?: boolean;
  edges?: readonly Edge[];
  refreshControl?: ReactElement<RefreshControlProps>;
  /** The scroll view, e.g. to scroll back to the top. */
  scrollRef?: Ref<ScrollViewInstance>;
  /** The screen has text fields: keeps the one being typed in above the keyboard. Use with `scroll`. */
  form?: boolean;
  /** A note that comes and goes by itself, such as OfflineNote. It sits under the scrolling part, so nothing moves
   *  under a finger when it appears. Use with `scroll`. */
  note?: ReactNode;
  testID?: string;
}

/** Safe area + theme background (+ optional scroll). Edge-to-edge is mandatory at target API 36. */
export function Screen({
  children,
  scroll,
  padded = true,
  edges,
  refreshControl,
  scrollRef,
  form,
  note,
  testID,
}: ScreenProps) {
  const gutter = padded ? 'px-4' : '';
  const scroller = scroll ? (
    <ScrollView
      ref={scrollRef}
      className="flex-1"
      contentContainerClassName={`${gutter} w-full max-w-[640px] gap-4 self-center pb-8 pt-2`}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : null;
  return (
    <SafeAreaView className="flex-1 bg-void" edges={edges} testID={testID}>
      {scroller ? (
        form ? (
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
            {scroller}
          </KeyboardAvoidingView>
        ) : (
          scroller
        )
      ) : (
        <View className={`w-full max-w-[640px] flex-1 self-center ${gutter}`}>{children}</View>
      )}
      {note ? (
        <View className={`w-full max-w-[640px] self-center py-2 ${gutter}`}>{note}</View>
      ) : null}
    </SafeAreaView>
  );
}
