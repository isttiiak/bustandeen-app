import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore } from '@/lib/prefs';

import { isStep, type Step } from './logic/flow';

// Whether the first-start story is open, and where it is. On this phone only. A person who closes the app halfway comes
// back to the same page; what they answered is already saved where the app keeps it.

export interface Story {
  open: boolean;
  step: Step;
  /** The honest note was read, so Skip may leave at once. */
  noteSeen: boolean;
  /** Skip was tapped before the note was read: the note is the last page. */
  leaving: boolean;
  /** "See the introduction again" in More: every page can be left at once, and it is never saved as unfinished. */
  again: boolean;
}

/** Saved by using the app before this story existed: such a person is not new. */
const USED_BEFORE = [
  PREF_KEYS.location,
  PREF_KEYS.profile,
  PREF_KEYS.lang,
  PREF_KEYS.themeMode,
  PREF_KEYS.appThemeMode,
  PREF_KEYS.appHome,
  PREF_KEYS.zikrSelected,
  PREF_KEYS.quranLast,
] as const;

const CLOSED: Story = {
  open: false,
  step: 'welcome',
  noteSeen: false,
  leaving: false,
  again: false,
};

export function loadStory(): Story {
  const saved = prefStore.getString(PREF_KEYS.onboarding);
  if (saved === 'done') return CLOSED;
  if (saved === undefined) {
    const usedBefore = USED_BEFORE.some((k) => prefStore.getString(k) !== undefined);
    if (usedBefore) return CLOSED;
    // Remembered at once: a language chosen on the first page must not make this person look like an old one.
    prefStore.setString(PREF_KEYS.onboarding, 'welcome:0');
    return { ...CLOSED, open: true };
  }
  const [step, note] = saved.split(':');
  return { ...CLOSED, open: true, step: isStep(step) ? step : 'welcome', noteSeen: note === '1' };
}

const listeners = new Set<() => void>();
let story: Story | null = null;
const read = (): Story => (story ??= loadStory());

function set(next: Story): void {
  story = next;
  prefStore.setString(
    PREF_KEYS.onboarding,
    next.open && !next.again ? `${next.step}:${next.noteSeen ? 1 : 0}` : 'done'
  );
  listeners.forEach((l) => l());
}

export const storyNow = read;

export const goTo = (step: Step): void => set({ ...read(), open: true, step });
export const noteRead = (): void => set({ ...read(), noteSeen: true });
export const leaveAfterNote = (): void => set({ ...read(), step: 'note', leaving: true });
export const finishStory = (): void => set(CLOSED);
/** The page is gone while the person was only looking again: that is over. */
export const endReplay = (): void => {
  if (read().again) finishStory();
};
/** "See the introduction again" in More. Nothing the person chose is changed by it. */
export const replayStory = (): void => set({ ...CLOSED, open: true, again: true });

export function useStory(): Story {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, read);
}

/** For tests: as after a restart. */
export function restartStoryForTests(): void {
  story = null;
}
