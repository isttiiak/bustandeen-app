import Svg, { Rect } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

/** The website's eight-point star for special days. Decorative. */
export function Star8({ size = 44 }: { size?: number }) {
  const stroke = useTheme().color('hero-gold');
  const square = { x: 6.5, y: 6.5, width: 11, height: 11, stroke, strokeWidth: 1.4, fill: 'none' };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect {...square} />
      <Rect {...square} transform="rotate(45 12 12)" />
    </Svg>
  );
}
