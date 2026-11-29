import type { SyncClock, ZikrSyncRepo } from './data/sync';

// One sync at a time: queue what is unsent, send the queue, then read the server's counts. Because taps only
// ever add unsent rows, nothing can move between the send and the read.

export interface SyncerDeps {
  repo: () => ZikrSyncRepo;
  /** The account whose counts may be sent now, or null. */
  account: () => string | null;
  clock: () => SyncClock;
  flush: () => Promise<void>;
  fetchToday: (
    uid: string,
    today: string,
    offset: number
  ) => Promise<Record<string, number> | null>;
  /** The counts in the database changed. */
  onChanged: () => void;
}

export function createZikrSyncer(deps: SyncerDeps) {
  let running: Promise<void> | null = null;
  let again = false;

  async function once(): Promise<void> {
    const uid = deps.account();
    if (!uid) return;
    const repo = deps.repo();
    repo.redateFuture(uid, deps.clock());
    repo.stage(uid, deps.clock());
    deps.onChanged();
    await deps.flush();
    deps.onChanged();
    if (deps.account() !== uid || repo.queued(uid) > 0) return;
    const { today, timezoneOffset } = deps.clock();
    let perType: Record<string, number> | null;
    try {
      perType = await deps.fetchToday(uid, today, timezoneOffset);
    } catch {
      return; // the phone's own counts stand
    }
    const after = deps.clock();
    if (!perType || deps.account() !== uid || after.today !== today || repo.queued(uid) > 0) return;
    if (repo.refusedOn(uid, today)) return;
    repo.applyServerDay(uid, today, perType, after.now);
    deps.onChanged();
  }

  return {
    sync(): Promise<void> {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            await once();
          } while (again);
        } finally {
          running = null;
        }
      })();
      return running;
    },
  };
}
