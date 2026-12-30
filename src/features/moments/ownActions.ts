import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

// What the person has just done themselves, for the small lights on Home and the Quran tab. A number on a card rolls, and
// a goal gets its light, only when it is in here: a change from the server or another phone, or simply opening the app,
// leaves no note and moves nothing. The notes are kept in memory only. The phone keeps one thing: the day on which each
// goal's light was seen, so it is shown once a day.

export type OwnTopic = 'salat' | 'zikr' | 'quran';
export type GoalTopic = 'zikr' | 'quran';

export function createOwnActions(prefs: PrefStore) {
  const listeners = new Set<() => void>();
  const revs: Record<OwnTopic, number> = { salat: 0, zikr: 0, quran: 0 };
  const waiting = new Map<GoalTopic, { owner: string | null; day: string }>();
  let goalRev = 0;
  const emit = () => listeners.forEach((l) => l());

  /** The days on which each goal's light was seen, for this account only. */
  const seen = (owner: string | null): Partial<Record<GoalTopic, string>> => {
    try {
      const v = JSON.parse(prefs.getString(PREF_KEYS.goalLight) ?? '') as {
        uid?: string | null;
        days?: Partial<Record<GoalTopic, string>>;
      };
      return (v.uid ?? null) === owner && v.days ? v.days : {};
    } catch {
      return {};
    }
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    rev: (topic: OwnTopic) => revs[topic],
    goalRev: () => goalRev,

    /** The person changed today's number of this topic. The answer takes the note back (the change was not saved). */
    note(topic: OwnTopic): () => void {
      revs[topic] += 1;
      emit();
      let undone = false;
      return () => {
        if (undone) return;
        undone = true;
        revs[topic] -= 1;
        emit();
      };
    },

    /** The person's own reading or counting has just reached the day's goal. */
    goalReached(topic: GoalTopic, owner: string | null, day: string): void {
      if (seen(owner)[topic] === day) return;
      waiting.set(topic, { owner, day });
      goalRev += 1;
      emit();
    },

    /** True once: the light of this goal has not been seen on this day, and is being shown now. */
    takeGoal(topic: GoalTopic, owner: string | null, day: string): boolean {
      const w = waiting.get(topic);
      if (!w) return false;
      waiting.delete(topic);
      if (w.owner !== owner || w.day !== day) return false;
      const days = { ...seen(owner), [topic]: day };
      prefs.setString(PREF_KEYS.goalLight, JSON.stringify({ uid: owner, days }));
      return true;
    },
  };
}

export const ownActions = createOwnActions(prefStore);
