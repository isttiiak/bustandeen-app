import { act, fireEvent, render, screen } from '@testing-library/react-native';
// eslint-disable-next-line no-restricted-imports -- Android draws the selection its own way, and Jest runs as iOS
import { Platform, StyleSheet } from 'react-native';

import { setThemeMode, ThemeProvider } from '@/theme/ThemeProvider';
import { color, themeNames } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';
import { SELECTION_ALPHA, TextBox } from '@/ui/TextBox';

type Node = ReturnType<typeof screen.getByTestId>;
type Shadow = { boxShadow?: string } | undefined;
const shadowOf = (node: Node) => (StyleSheet.flatten(node.props.style) as Shadow)?.boxShadow;
const inside = (node: Node) => node.children[0] as Node;

describe.each(themeNames)('the look of %s', (theme) => {
  beforeEach(() => setThemeMode(theme));

  it('the chosen tile has a green line, a ring and a mark; the other a clear border and no ring', async () => {
    await render(
      <ThemeProvider>
        <Option label="A" selected onPress={() => undefined} testID="on" />
        <Option label="B" selected={false} onPress={() => undefined} testID="off" />
      </ThemeProvider>
    );
    const on = inside(screen.getByTestId('on'));
    const off = inside(screen.getByTestId('off'));
    expect(on.props.className).toContain('border-emerald');
    expect(shadowOf(on)).toMatch(/^inset 0px 0px 0px 1px/);
    expect(off.props.className).toContain('border-edge');
    expect(shadowOf(off)).toBeUndefined();
    expect(screen.getAllByTestId('picked-mark')).toHaveLength(1);
  });

  it('a card falls to the page while it is pressed, and comes back', async () => {
    await render(
      <ThemeProvider>
        <Card onPress={() => undefined} testID="card">
          <Text>Card</Text>
        </Card>
      </ThemeProvider>
    );
    const card = () => inside(screen.getByTestId('card'));
    const up = shadowOf(card());
    expect(up).toContain('-8px');
    await act(async () => void fireEvent(screen.getByTestId('card'), 'pressIn'));
    expect(shadowOf(card())).toMatch(/^inset[^)]*\)$/);
    expect(screen.getByTestId('pressed-veil').props.className).toContain('rounded-card');
    await act(async () => void fireEvent(screen.getByTestId('card'), 'pressOut'));
    expect(shadowOf(card())).toBe(up);
    expect(screen.queryByTestId('pressed-veil')).toBeNull();
  });

  it('selected text is read through a light green on Android; the cursor and the handles are solid', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    const green = color(theme, 'emerald');
    await render(
      <ThemeProvider>
        <TextBox testID="field" />
      </ThemeProvider>
    );
    expect(screen.getByTestId('field').props).toMatchObject({
      selectionColor: green.replace('rgb(', 'rgba(').replace(')', `, ${SELECTION_ALPHA})`),
      cursorColor: green,
      selectionHandleColor: green,
    });
    os.restore();
  });

  it('a field has the ring while it is typed in, and red when it is wrong', async () => {
    const view = await render(
      <ThemeProvider>
        <TextBox testID="field" />
      </ThemeProvider>
    );
    const field = () => screen.getByTestId('field');
    expect(field().props.className).toContain('border-edge');
    await act(async () => void fireEvent(field(), 'focus'));
    expect(field().props.className).toContain('border-emerald');
    // On the box around it: a shadow on the field itself loses its padding on Android.
    expect(shadowOf(field().parent as Node)).toMatch(/^0px 0px 0px 1px/);
    expect(shadowOf(field())).toBeUndefined();
    await view.rerender(
      <ThemeProvider>
        <TextBox testID="field" invalid />
      </ThemeProvider>
    );
    expect(field().props.className).toContain('border-danger');
    expect(shadowOf(field().parent as Node)).toBeUndefined();
  });
});
