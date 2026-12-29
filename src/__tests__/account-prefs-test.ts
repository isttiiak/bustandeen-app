import { PREF_KEYS, forgetAccountPrefs, type PrefStore } from '@/lib/prefs';

// P4-13 security review: leaving an account leaves none of its profile or note marks on the phone.

function fakeStore(init: Record<string, string>): PrefStore & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getString: (k) => data[k],
    setString: (k, v) => {
      data[k] = v;
    },
    remove: (k) => {
      delete data[k];
    },
  };
}

describe('forgetAccountPrefs', () => {
  it("removes the account's profile and its note mark, keeps others", () => {
    const s = fakeStore({
      [PREF_KEYS.profile]: JSON.stringify({ uid: 'A', gender: 'female' }),
      [PREF_KEYS.kazaNoteSeen]: JSON.stringify(['A', 'B']),
      [PREF_KEYS.lang]: 'bn',
    });
    forgetAccountPrefs('A', s);
    expect(s.data[PREF_KEYS.profile]).toBeUndefined();
    expect(s.data[PREF_KEYS.kazaNoteSeen]).toBe('["B"]');
    expect(s.data[PREF_KEYS.lang]).toBe('bn');
  });

  it("another account's profile stays; an empty list is removed", () => {
    const s = fakeStore({
      [PREF_KEYS.profile]: JSON.stringify({ uid: 'B', gender: 'male' }),
      [PREF_KEYS.kazaNoteSeen]: JSON.stringify(['A']),
    });
    forgetAccountPrefs('A', s);
    expect(s.data[PREF_KEYS.profile]).toContain('"B"');
    expect(s.data[PREF_KEYS.kazaNoteSeen]).toBeUndefined();
  });

  it('her choices leave with the account', () => {
    const s = fakeStore({
      [PREF_KEYS.discreetMode]: '1',
      [PREF_KEYS.calendarFlowers]: '1',
      [PREF_KEYS.fertileDays]: '1',
    });
    forgetAccountPrefs('A', s);
    expect(s.data).toEqual({});
  });
});
