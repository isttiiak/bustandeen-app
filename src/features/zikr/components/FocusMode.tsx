import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/ui/Icon';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { ModalToasts } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { CounterDial, type DialBeat } from './CounterDial';

/**
 * Full-screen counting (P5-05, web `ZikrFocusOverlay`): the whole middle of the screen is the dial's tap area, so
 * a person can count without looking. It is the counter's own dial with the same handlers, so counts, haptics,
 * target sets and the completion moment are exactly those of the normal counter. Undo and Leave sit apart at the
 * bottom edges; Android back also leaves. The status bar is hidden while it is open.
 */
export function FocusMode({
  visible,
  onClose,
  name,
  arabic,
  dial,
  onUndo,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  arabic: string;
  /** The same props the counter's dial gets. */
  dial: {
    value: string;
    progress: number;
    unit?: string;
    caption: string;
    label: string;
    hint: string;
    completeLabel: string;
    completeKey: number;
    beat: DialBeat;
    onPress: () => void;
  };
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType={reduce ? 'none' : 'fade'}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      testID="zikr-focus-modal"
    >
      <SafeAreaProvider>
        <StatusBar hidden={visible} />
        <SafeAreaView className="flex-1 bg-void" testID="zikr-focus">
          <View className="items-center gap-1 px-6 pt-4">
            <Text
              weight="bold"
              tone="gold"
              className="self-stretch text-center"
              numberOfLines={2}
              fullWidth
            >
              {name}
            </Text>
            <Text
              tone="muted"
              className="self-stretch text-center"
              style={{ fontSize: 22, writingDirection: 'rtl' }}
              numberOfLines={1}
              accessibilityLanguage="ar"
            >
              {arabic}
            </Text>
          </View>

          <View className="flex-1 px-4">
            <CounterDial {...dial} testID="zikr-focus-tap-area" />
          </View>

          <View className="flex-row items-center justify-between px-4 pb-4">
            <EdgeAction
              icon="undo"
              label={t('app.zikr.undo')}
              onPress={onUndo}
              mirror
              testID="zikr-focus-undo"
            />
            <EdgeAction
              icon="close"
              label={t('app.zikr.focus.leave')}
              onPress={onClose}
              end
              testID="zikr-focus-leave"
            />
          </View>
        </SafeAreaView>
        <ModalToasts visible={visible} above={56} />
      </SafeAreaProvider>
    </Modal>
  );
}

function EdgeAction({
  icon,
  label,
  onPress,
  mirror,
  end,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  mirror?: boolean;
  end?: boolean;
  testID: string;
}) {
  return (
    <PressableScale
      haptic={false}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`min-h-tap flex-row items-center gap-2 rounded-full border border-border bg-surface/60 px-5 ${
        end ? 'flex-row-reverse' : ''
      }`}
      testID={testID}
    >
      <Icon name={icon} size={20} mirrorInRtl={mirror} />
      <Text variant="small" weight="semibold" tight>
        {label}
      </Text>
    </PressableScale>
  );
}
