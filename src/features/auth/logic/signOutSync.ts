// What still waits on this phone when somebody signs out, and one try to send it first (the web's
// `utils/signOutSync.ts`). Unlike the website, a sign-out here deletes nothing: unsent writes stay on the phone for
// this account (doc 04 section 4), so the dialog says they wait, not that they are lost.

export interface Unsynced {
  /** Zikr counts not on the server yet, in a batch or not. */
  zikrCounts: number;
  /** Other queued writes of the account: prayers, fasts, settings. */
  changes: number;
  /** Zero means nothing waits. */
  total: number;
  /** The server refused some zikr earlier: it stays on this phone and sending again does not help. */
  refusedZikr: boolean;
}

export interface SignOutSyncDeps {
  summarise: (uid: string) => Promise<Unsynced>;
  /** Sends everything that waits, now. Settles when the try is over, whatever came of it. */
  send: (uid: string) => Promise<void>;
  /** Hears each write the server refuses for good; returns the unsubscribe. */
  onRefused: (uid: string, listener: () => void) => () => void;
}

/** Web `syncBeforeSignOut`. */
export const SAVE_TIMEOUT_MS = 8_000;
const LOOK_MS = 100;

/** Tries to send everything and answers what STILL waits; done as soon as nothing does, or after `timeoutMs`. */
export async function saveBeforeSignOut(
  deps: Pick<SignOutSyncDeps, 'summarise' | 'send'>,
  uid: string,
  timeoutMs = SAVE_TIMEOUT_MS
): Promise<Unsynced> {
  let over = false;
  const finish = () => {
    over = true;
  };
  const timer = setTimeout(finish, timeoutMs);
  void deps.send(uid).then(finish, (e: unknown) => {
    console.warn('Save before sign-out failed', e instanceof Error ? e.name : 'unknown');
    finish();
  });
  try {
    for (;;) {
      // Read before looking: what the finished try sent is then in the answer.
      const last = over;
      const left = await deps.summarise(uid);
      if (last || left.total === 0) return left;
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
    }
  } finally {
    clearTimeout(timer);
  }
}
