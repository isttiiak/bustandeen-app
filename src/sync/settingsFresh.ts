// Whether this phone has the account's settings as they are now. A setting changed on the website (a journey, the ʿAṣr
// school) can decide when a prayer's time ends, so a read that acts on it asks here first. The settings sync answers
// (`features/settings/prefsSync.ts`); apart from it, so that a feature does not have to load it.

type Ask = (uid: string) => Promise<boolean>;
let ask: Ask = () => Promise.resolve(false);

export function answerSettingsFresh(by: Ask): void {
  ask = by;
}

/** Reads `uid`'s settings when they may be old, and waits for them. False when that failed: do not rely on them. */
export const settingsFresh: Ask = async (uid) => {
  try {
    return await ask(uid);
  } catch {
    return false;
  }
};
