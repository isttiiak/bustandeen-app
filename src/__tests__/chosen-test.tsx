import { render, screen } from '@testing-library/react-native';

import { ThemeProvider, setThemeMode } from '@/theme/ThemeProvider';
import { tokens, type ThemeName } from '@/theme/tokens';
import { useChosen, type ChosenTone } from '@/ui/chosen';
import { Text } from '@/ui/Text';

const TONES: ChosenTone[] = ['emerald', 'gold', 'danger', 'info'];

function Probe({ tone, soft }: { tone: ChosenTone; soft?: boolean }) {
  const look = useChosen()(tone, soft);
  return <Text testID="look">{`${look.box}|${look.icon}|${look.text}`}</Text>;
}

const lookOf = async (theme: ThemeName, tone: ChosenTone, soft?: boolean) => {
  setThemeMode(theme);
  const view = await render(
    <ThemeProvider>
      <Probe tone={tone} soft={soft} />
    </ThemeProvider>
  );
  const text = String(screen.getByTestId('look').props.children);
  await view.unmount();
  return text;
};

const luminance = (rgb: readonly number[]) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: readonly number[], b: readonly number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('a chosen button', () => {
  it.each(TONES)('is filled on Light and Sand, tinted on the dark themes: %s', async (tone) => {
    for (const theme of ['light', 'sand'] as const) {
      expect(await lookOf(theme, tone)).toBe(`border-${tone} bg-${tone}|on-color|onColor`);
    }
    for (const theme of ['dark', 'night'] as const) {
      expect(await lookOf(theme, tone)).toContain(`bg-${tone}/1`);
    }
  });

  it('a mark the app set stays a tint in every theme', async () => {
    for (const theme of ['light', 'sand', 'dark', 'night'] as const) {
      expect(await lookOf(theme, 'danger', true)).toContain('bg-danger/10');
    }
  });

  it('reads well when filled, and the fill stands off the page', () => {
    for (const theme of ['light', 'sand'] as const) {
      for (const tone of TONES) {
        expect(contrast(tokens[theme][tone], tokens[theme]['on-color'])).toBeGreaterThan(4.5);
        expect(contrast(tokens[theme][tone], tokens[theme].deep)).toBeGreaterThan(4.5);
      }
    }
  });
});
