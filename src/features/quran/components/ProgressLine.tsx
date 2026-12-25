import { View } from 'react-native';

/** A thin bar, 0 to 100. The numbers beside it say the same, so a screen reader skips it. */
export function ProgressLine({ percent, thick }: { percent: number; thick?: boolean }) {
  return (
    <View
      className={`overflow-hidden rounded-full bg-ink/10 ${thick ? 'h-3' : 'h-2'}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        className="h-full rounded-full bg-data-good"
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </View>
  );
}
