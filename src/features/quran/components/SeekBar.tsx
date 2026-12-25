import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View, type GestureResponderEvent } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Text } from '@/ui/Text';

import { clockText } from '../logic/clockText';

const STEP_SEC = 10;

/** Where the recitation is; dragged or tapped to move it. A screen reader moves it in steps of ten seconds. */
export function SeekBar({
  at,
  duration,
  onSeek,
}: {
  at: number;
  duration: number;
  onSeek: (sec: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [width, setWidth] = useState(0);
  /** The second under the finger; the sound moves when it is lifted. */
  const [held, setHeld] = useState<number | null>(null);
  const ready = duration > 0 && width > 0;
  const shown = held ?? at;
  const part = duration > 0 ? Math.min(1, shown / duration) : 0;
  const clock = (sec: number) => digits(clockText(sec), lang);

  const under = (e: GestureResponderEvent) => {
    const x = Math.min(width, Math.max(0, e.nativeEvent.locationX));
    return ((I18nManager.isRTL ? width - x : x) / width) * duration;
  };

  return (
    <View className="self-stretch">
      <View
        className="h-tap justify-center"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => ready}
        onMoveShouldSetResponder={() => ready}
        // The page does not take a drag over.
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setHeld(under(e))}
        onResponderMove={(e) => setHeld(under(e))}
        onResponderRelease={(e) => {
          setHeld(null);
          onSeek(under(e));
        }}
        onResponderTerminate={() => setHeld(null)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('quranAudioPlayer.seek')}
        accessibilityState={{ disabled: !ready }}
        accessibilityValue={{
          text: t('app.quran.listenAt', { at: clock(at), total: clock(duration) }),
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) =>
          onSeek(at + (actionName === 'increment' ? STEP_SEC : -STEP_SEC))
        }
        testID="listen-seek"
      >
        {/* Touches are measured on the whole bar, not on what is drawn in it. */}
        <View pointerEvents="none" className="h-1.5 rounded-full bg-hero-ink/25">
          <View className="h-full rounded-full bg-hero-ink" style={{ width: `${part * 100}%` }} />
        </View>
        <View
          pointerEvents="none"
          className="absolute h-4 w-4 rounded-full bg-hero-ink"
          style={{ start: Math.max(0, part * width - 8) }}
        />
      </View>
      <View
        className="flex-row justify-between"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="caption" tone="hero" tabular>
          {clock(shown)}
        </Text>
        <Text variant="caption" tone="hero" tabular>
          {clock(duration)}
        </Text>
      </View>
    </View>
  );
}
