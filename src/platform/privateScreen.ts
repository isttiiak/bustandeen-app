import nativeScreen from '../../modules/bustan-private-screen';

/** Pages on screen that ask for it. Two at once while one opens over the other. */
let asking = 0;

const tell = (on: boolean) =>
  void nativeScreen
    ?.setPrivate(on)
    .catch((e: unknown) =>
      console.error('Private screen not set', e instanceof Error ? e.name : 'unknown')
    );

/** Keeps the app out of screenshots and the recent-apps picture until the returned function is called. Android only. */
export function holdPrivateScreen(): () => void {
  if (++asking === 1) tell(true);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--asking === 0) tell(false);
  };
}
