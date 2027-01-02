import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

// What the person has just done themselves, for the small lights on Home and the Quran tab. A number on a card rolls, and
// a goal gets its light, only when it is in here: a change from the server or another phone, or simply opening the app,
// leaves no note and moves nothing. The notes are kept in memory only. The phone keeps two things: the day on which the person
// reached each goal, until its light is seen (they may come back hours later, after Android has closed the app), and the day
// on which it was seen, so it is shown once a day.

export type OwnTopic = 'salat' | 'zikr' | 'quran';
/** For salat the goal is all five of the prayer date, the last one by Done. */
export type GoalTopic = OwnTopic;

type Days = Partial<Record<GoalTopic, string>>;

export function createOwnActions(prefs: PrefStore) {
  const listeners = new Set<() => void>();
  const revs: Record<OwnTopic, number> = { salat: 0, zikr: 0, quran: 0 };
  /** The goals reached since the app was started. */
  const now = new Set<GoalTopic>();
  let goalRev = 0;
  const emit = () => listeners.forEach((l) => l());

  /** The days on which each goal's light was seen, and those whose light still waits, for this account only. */
  const saved = (owner: string | null): { days: Days; waiting: Days } => {
    try {
      const v = JSON.parse(prefs.getString(PREF_KEYS.goalLight) ?? '') as {
        uid?: string | null;
        days?: Days;
        waiting?: Days;
      };
      if ((v.uid ?? null) === owner) return { days: v.days ?? {}, waiting: v.waiting ?? {} };
    } catch {
      // Nothing saved yet, or not readable: as on the first day.
    }
    return { days: {}, waiting: {} };
  };
  const save = (owner: string | null, days: Days, waiting: Days) =>
    prefs.setString(PREF_KEYS.goalLight, JSON.stringify({ uid: owner, days, waiting }));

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
      const { days, waiting } = saved(owner);
      if (days[topic] === day) return;
      save(owner, days, { ...waiting, [topic]: day });
      now.add(topic);
      goalRev += 1;
      emit();
    },

    /** It is no longer so: a prayer was taken back, or the mark could not be saved. */
    goalLost(topic: GoalTopic, owner: string | null, day: string): void {
      const { days, waiting } = saved(owner);
      if (waiting[topic] !== day) return;
      const { [topic]: _lost, ...left } = waiting;
      now.delete(topic);
      save(owner, days, left);
    },

    /** The page showed this light itself, as the answer to the person's tap there: it does not come again that day. */
    goalShown(topic: GoalTopic, owner: string | null, day: string): void {
      const { days, waiting } = saved(owner);
      const { [topic]: _shown, ...left } = waiting;
      now.delete(topic);
      save(owner, { ...days, [topic]: day }, left);
    },

    /** True once: the light of this goal has not been seen on this day, and is being shown now. `quiet`: on a Rayhanah day
     *  and in discreet mode no light comes by itself when the app is opened again, only right after the person's own
     *  reading or counting. */
    takeGoal(topic: GoalTopic, owner: string | null, day: string, quiet = false): boolean {
      // Asked again and again, also before the account is known: what does not match stays as it is.
      const { days, waiting } = saved(owner);
      if (waiting[topic] !== day || (quiet && !now.has(topic))) return false;
      now.delete(topic);
      const { [topic]: _shown, ...left } = waiting;
      save(owner, { ...days, [topic]: day }, left);
      return true;
    },
  };
}

export const ownActions = createOwnActions(prefStore);
