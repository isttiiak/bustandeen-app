import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import type { ColorName } from '@/theme/tokens';

import type { RowKind } from '../logic/display';

// One leaf per fard prayer, the completion mark of the hero (the website's SalatHero leaves, drawn for the app).
// The shape carries the state as well as the colour (doc 06 section 9):
//   Done       a filled leaf with its vein
//   Kaza       a half-filled leaf (made up later)
//   Miss       an outline leaf crossed through
//   Automatic  the same, with a dashed outline (the app counted it, not the person)
//   Not logged a faint dotted outline
//   Open / not yet  a small ring / a faint dot
//   Excused    a five-petal flower (Rayhanah)

const LEAF = 'M12 3C7 7 5 11 5.5 15.5 6 19 9 21 12 21s6-2 6.5-5.5C19 11 17 7 12 3z';
const VEIN = 'M12 7v13';
const CROSS = 'M8.5 10.5l7 7';
/** The lower half of the leaf, for Kaza. */
const HALF = 'M5.4 13h13.2c.2 1 .1 1.8-.1 2.5C18 19 15 21 12 21s-6-2-6.5-5.5c-.2-.8-.2-1.6-.1-2.5z';

export type MarkKind = RowKind;

export function PrayerMark({
  kind,
  size = 26,
  onHero = true,
}: {
  kind: MarkKind;
  size?: number;
  /** On the arch the hero's own colours are used: the page's ones do not show on the brown arch of Sand. */
  onHero?: boolean;
}) {
  const theme = useTheme();
  const c = (n: ColorName) => theme.color(n);
  const faint = c(onHero ? 'hero-ink' : 'ink');
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants' as const,
  };

  if (kind === 'excused') {
    const petals = [0, 72, 144, 216, 288];
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" {...hidden}>
        {petals.map((deg) => (
          <Path
            key={deg}
            d="M12 12c-2.2-1.6-2.6-5.2 0-8 2.6 2.8 2.2 6.4 0 8z"
            fill={c(onHero ? 'hero-pink' : 'pink')}
            opacity={0.85}
            transform={`rotate(${deg} 12 12)`}
          />
        ))}
        <Circle cx={12} cy={12} r={2} fill={c(onHero ? 'hero-gold' : 'gold')} />
      </Svg>
    );
  }
  if (kind === 'locked' || kind === 'open') {
    return (
      <View style={{ width: size, height: size }} className="items-center justify-center">
        <Svg width={size} height={size} viewBox="0 0 24 24" {...hidden}>
          {kind === 'open' ? (
            <Circle
              cx={12}
              cy={12}
              r={6}
              stroke={c(onHero ? 'hero-good' : 'emerald')}
              strokeWidth={2}
              fill="none"
            />
          ) : (
            <Circle cx={12} cy={12} r={2.5} fill={faint} opacity={0.35} />
          )}
        </Svg>
      </View>
    );
  }

  const owed = kind === 'miss' || kind === 'autoMiss' || kind === 'owedUnlogged';
  const stroke =
    kind === 'done'
      ? c(onHero ? 'hero-good' : 'data-good')
      : kind === 'kaza'
        ? c('data-mid')
        : owed
          ? c(onHero ? 'hero-danger' : 'danger')
          : faint;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...hidden}>
      {kind === 'done' ? <Path d={LEAF} fill={stroke} /> : null}
      {kind === 'kaza' ? <Path d={HALF} fill={stroke} /> : null}
      <Path
        d={LEAF}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeDasharray={
          kind === 'autoMiss'
            ? '2.6 2.2'
            : kind === 'notLogged' || kind === 'notCounted' || kind === 'owedUnlogged'
              ? '1 2.4'
              : undefined
        }
        strokeLinecap="round"
        opacity={kind === 'notLogged' || kind === 'notCounted' ? 0.5 : 1}
      />
      {kind === 'done' ? (
        <Path d={VEIN} stroke={c('void')} strokeWidth={1.3} strokeLinecap="round" opacity={0.55} />
      ) : null}
      {kind === 'miss' || kind === 'autoMiss' ? (
        <Path d={CROSS} stroke={stroke} strokeWidth={1.6} strokeLinecap="round" />
      ) : null}
    </Svg>
  );
}
