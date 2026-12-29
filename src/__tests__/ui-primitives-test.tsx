import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
// eslint-disable-next-line no-restricted-imports -- Android has its own haptics, and Jest runs as iOS
import { Platform, StyleSheet, View } from 'react-native';

import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ProgressRing } from '@/ui/Feedback';
import { Chip, Option, Segmented, Switch } from '@/ui/Inputs';
import { EmptyState, ListItem, OfflineNote } from '@/ui/Layout';
import { Dialog, Sheet, ToastProvider, useToast } from '@/ui/Overlays';
import { haptic, setHapticsEnabled } from '@/ui/haptics';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  AndroidHaptics: {
    Clock_Tick: 'clock-tick',
    Virtual_Key: 'virtual-key',
    Long_Press: 'long-press',
    Confirm: 'confirm',
    Reject: 'reject',
  },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

beforeEach(() => {
  jest.clearAllMocks();
  setHapticsEnabled(true);
});

describe('Button', () => {
  it('is a button named by its label and fires onPress with a haptic tick', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('does nothing when disabled or loading', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Off" onPress={onPress} disabled />
        <Button label="Busy" onPress={onPress} loading />
      </>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Off' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Busy' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Busy' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Off' })).toBeDisabled();
  });

  it('lets a long label wrap beside its icon and stays inside its parent', async () => {
    await render(
      <Button
        label="Clear the details of past sessions"
        icon="trash"
        onPress={() => undefined}
        testID="long"
      />
    );
    // Class names, not styles: NativeWind does not turn them into styles under Jest.
    const label = screen.getByText('Clear the details of past sessions');
    expect(label.props.className.split(' ')).toContain('shrink');
    const outer = screen.getByTestId('long').parent;
    expect(outer?.props.className.split(' ')).toContain('max-w-full');
  });

  it('has an icon-only variant that must carry a label', async () => {
    await render(<IconButton icon="close" label="Close" onPress={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
  });
});

describe('haptics', () => {
  it('stays silent when switched off', () => {
    setHapticsEnabled(false);
    haptic('tick');
    haptic('success');
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('maps kinds to the platform haptics', () => {
    haptic('select');
    haptic('medium');
    haptic('success');
    expect(Haptics.selectionAsync).toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalledWith('medium');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
  });
});

describe('haptics on Android', () => {
  const os = Platform.OS;
  beforeEach(() => void (Platform.OS = 'android'));
  afterEach(() => void (Platform.OS = os));

  it("uses the phone's own effects, never the library's faint buzz", () => {
    for (const kind of ['scroll', 'tick', 'select', 'medium', 'success', 'warning'] as const)
      haptic(kind);
    expect((Haptics.performAndroidHapticsAsync as jest.Mock).mock.calls.flat()).toEqual([
      'clock-tick',
      'virtual-key',
      'virtual-key',
      'long-press',
      'confirm',
      'reject',
    ]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it('a firm press where the phone has no Confirm (Android 10)', async () => {
    (Haptics.performAndroidHapticsAsync as jest.Mock).mockRejectedValueOnce(new Error('api'));
    haptic('success');
    await Promise.resolve();
    await Promise.resolve();
    expect(Haptics.performAndroidHapticsAsync).toHaveBeenLastCalledWith('long-press');
  });
});

describe('choices', () => {
  it('Option is a radio (or a checkbox when multi) that reports its state', async () => {
    await render(
      <>
        <Option label="A" selected onPress={() => undefined} />
        <Option label="B" selected={false} multi onPress={() => undefined} />
      </>
    );
    expect(screen.getByRole('radio', { name: 'A' })).toBeSelected();
    expect(screen.getByRole('checkbox', { name: 'B' })).not.toBeSelected();
  });

  it('Segmented changes only when another segment is pressed', async () => {
    const onChange = jest.fn();
    await render(
      <Segmented
        options={[
          { value: 'x', label: 'One' },
          { value: 'y', label: 'Two' },
        ]}
        value="x"
        onChange={onChange}
      />
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'One' }));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Two' }));
    expect(onChange).toHaveBeenCalledWith('y');
    expect(screen.getByRole('radio', { name: 'One' })).toBeSelected();
  });

  it('Switch is named, reports its state and flips on press', async () => {
    const onValueChange = jest.fn();
    await render(<Switch value={false} onValueChange={onValueChange} label="Vibration" />);
    const toggle = screen.getByRole('switch', { name: 'Vibration' });
    expect(toggle).not.toBeChecked();
    await fireEvent.press(toggle);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('Chip is static without onPress and a button with it', async () => {
    await render(
      <>
        <Chip label="Static" />
        <Chip label="Tap" selected onPress={() => undefined} />
      </>
    );
    expect(screen.queryByRole('button', { name: 'Static' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tap' })).toBeSelected();
  });
});

describe('layout and feedback', () => {
  it('Card is a button only when pressable', async () => {
    await render(
      <>
        <Card testID="plain">
          <Text>Plain</Text>
        </Card>
        <Card onPress={() => undefined} accessibilityLabel="Tappable">
          <Text>Tap</Text>
        </Card>
      </>
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Tappable' })).toBeOnTheScreen();
  });

  it('ListItem names title and subtitle and is tappable on demand', async () => {
    const onPress = jest.fn();
    await render(<ListItem title="Settings" subtitle="Theme" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Settings, Theme' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('ProgressRing exposes its value to screen readers', async () => {
    await render(<ProgressRing progress={0.6} label="3 of 5 prayers" />);
    const ring = screen.getByRole('progressbar', { name: '3 of 5 prayers' });
    expect(ring).toHaveAccessibilityValue({ min: 0, max: 100, now: 60 });
  });

  it('EmptyState, OfflineNote and ArchHero render their content', async () => {
    await render(
      <>
        <EmptyState title="Nothing yet" message="Come back later" />
        <OfflineNote message="Saved data" />
        <ArchHero>
          <Text>Hero</Text>
        </ArchHero>
      </>
    );
    expect(screen.getByLabelText('Nothing yet. Come back later')).toBeOnTheScreen();
    expect(screen.getByRole('alert', { name: 'Saved data' })).toBeOnTheScreen();
    expect(screen.getByText('Hero')).toBeOnTheScreen();
  });

  it('a short arch is still as tall as its dome, so the top is never cut flat', async () => {
    await render(
      <ArchHero testID="arch">
        <Text>Two words</Text>
      </ArchHero>
    );
    const style = () =>
      StyleSheet.flatten(screen.getByTestId('arch').props.style) as Record<string, number>;
    const fits = () =>
      expect(style().minHeight).toBeGreaterThanOrEqual(
        style().borderTopStartRadius! + style().borderBottomStartRadius!
      );
    fits();
    for (const width of [288, 328, 380, 720]) {
      await fireEvent(screen.getByTestId('arch'), 'layout', {
        nativeEvent: { layout: { width, height: 90, x: 0, y: 0 } },
      });
      fits();
    }
  });
});

describe('the screen', () => {
  it('keeps a note that comes by itself out of the scrolling part, so nothing moves under a finger', async () => {
    const page = (note?: ReactNode) => (
      <Screen scroll note={note} testID="page">
        <Text>First card</Text>
      </Screen>
    );
    await render(page());
    expect(screen.queryByRole('alert')).toBeNull();
    await screen.rerender(page(<OfflineNote message="Offline" />));
    const inScroll = (node: ReturnType<typeof screen.getByText>) => {
      for (let n = node.parent; n; n = n.parent) if (/ScrollView/.test(String(n.type))) return true;
      return false;
    };
    expect(inScroll(screen.getByText('First card'))).toBe(true);
    expect(inScroll(screen.getByText('Offline'))).toBe(false);
  });
});

describe('overlays', () => {
  it('Dialog shows its message and runs the chosen action', async () => {
    const onDelete = jest.fn();
    await render(
      <Dialog
        visible
        onClose={() => undefined}
        title="Remove?"
        message="The item will be deleted."
        actions={[{ label: 'Delete', variant: 'danger', onPress: onDelete }]}
      />
    );
    expect(screen.getByText('The item will be deleted.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalled();
  });

  it('Dialog and Sheet render nothing while hidden', async () => {
    await render(
      <>
        <Dialog
          visible={false}
          onClose={() => undefined}
          title="Hidden dialog"
          message="m"
          actions={[]}
        />
        <Sheet visible={false} onClose={() => undefined} title="Hidden sheet" closeLabel="Close" />
      </>
    );
    expect(screen.queryByText('Hidden dialog')).toBeNull();
    expect(screen.queryByText('Hidden sheet')).toBeNull();
  });

  it('Sheet shows its title and content when visible', async () => {
    await render(
      <Sheet visible onClose={() => undefined} title="Quick log" closeLabel="Close">
        <Text>Inside</Text>
      </Sheet>
    );
    expect(screen.getByText('Quick log')).toBeOnTheScreen();
    expect(screen.getByText('Inside')).toBeOnTheScreen();
  });

  it('Toast shows a message with a success haptic, then removes it', async () => {
    jest.useFakeTimers();
    function Trigger() {
      const toast = useToast();
      return <Button label="Go" onPress={() => toast.show('Saved', 'success')} />;
    }
    await render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getByText('Saved')).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(screen.queryByText('Saved')).toBeNull();
    jest.useRealTimers();
  });

  it('a message is drawn once, by the open sheet or dialog on top', async () => {
    function Page() {
      const toast = useToast();
      const [sheet, setSheet] = useState(false);
      const [dialog, setDialog] = useState(false);
      return (
        <>
          <Button label="Open" onPress={() => setSheet(true)} />
          <Sheet visible={sheet} onClose={() => setSheet(false)} closeLabel="Close">
            <View testID="in-sheet">
              <Button label="Say" onPress={() => toast.show('Saved')} />
              <Button label="Ask" onPress={() => setDialog(true)} />
            </View>
          </Sheet>
          <Dialog
            visible={dialog}
            onClose={() => setDialog(false)}
            title="Sure?"
            actions={[{ label: 'Yes', onPress: () => toast.show('Asked') }]}
          />
        </>
      );
    }
    await render(
      <ToastProvider>
        <Page />
      </ToastProvider>
    );
    /** Which surface draws the message. */
    const modalOf = (message: string) => {
      // Beside the modal's own panel, which on iOS hides its neighbours from a screen reader.
      const all = screen.getAllByText(message, { includeHiddenElements: true });
      expect(all).toHaveLength(1);
      let n = all[0]!.parent;
      while (n && n.type !== 'Modal' && n.type !== 'RCTModalHostView') n = n.parent;
      return n ? (within(n).queryByTestId('in-sheet') ? 'sheet' : 'dialog') : 'page';
    };
    const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
    await press('Open');
    await press('Say');
    expect(modalOf('Saved')).toBe('sheet');
    await press('Ask');
    await press('Yes');
    expect(modalOf('Asked')).toBe('dialog');
  });

  it('a message sent while its sheet closes is drawn by the page', async () => {
    function Page() {
      const toast = useToast();
      const [open, setOpen] = useState(true);
      return (
        <Sheet visible={open} onClose={() => setOpen(false)} closeLabel="Close">
          <Button
            label="Done"
            onPress={() => {
              setOpen(false);
              toast.show('Closed');
            }}
          />
        </Sheet>
      );
    }
    await render(
      <ToastProvider>
        <Page />
      </ToastProvider>
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getAllByText('Closed')).toHaveLength(1);
    let n = screen.getByText('Closed').parent;
    while (n && n.type !== 'Modal' && n.type !== 'RCTModalHostView') n = n.parent;
    expect(n).toBeNull();
  });
});
