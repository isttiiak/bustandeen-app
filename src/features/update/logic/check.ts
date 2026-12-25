import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

import { hasNewer, isTooOld, parseConfig, type AppConfig } from './config';

// When the server is asked, and what its answer means. An answer of this run can block the app or show maintenance; the
// kept one only shows the hint, so a start without a connection always opens the app.

export const ASK_EVERY_MS = 60 * 60_000;
/** After a try without an answer, the next return to the app may ask again. */
export const RETRY_MS = 60_000;
/** While the app is blocked or in maintenance and open: the server's answer is cached for about as long. */
export const HOLD_EVERY_MS = 5 * 60_000;

export interface UpdateView {
  /** This build can no longer be used. */
  needed: boolean;
  /** A newer build is in the store and its hint was not closed. */
  newer: { version: string } | null;
  maintenance: { message: { en: string; bn: string } } | null;
}

export interface UpdateCheckDeps {
  store: PrefStore;
  fetch: () => Promise<unknown>;
  /** 0 = unknown. */
  build: () => number;
  now: () => number;
  /** Stops the outbox from sending; `false` sends what waits. */
  hold: (on: boolean) => void;
}

export function createUpdateCheck(deps: UpdateCheckDeps) {
  const listeners = new Set<() => void>();
  let config: AppConfig | null = null;
  /** `config` was answered in this run, not kept from an earlier one. */
  let fresh = false;
  let view: UpdateView = { needed: false, newer: null, maintenance: null };
  let open = false;
  let askedAt: number | null = null;
  let answeredAt: number | null = null;
  let asking: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stops = (c: AppConfig | null) => c !== null && (c.maintenance || isTooOld(c, deps.build()));

  function draw(): void {
    const installed = deps.build();
    const needed = fresh && config !== null && isTooOld(config, installed);
    const closed = Number(deps.store.getString(PREF_KEYS.updateHintClosed) ?? 0);
    view = {
      needed,
      newer:
        config && !needed && hasNewer(config, installed) && closed !== config.latestBuild
          ? { version: config.latestVersion }
          : null,
      maintenance: fresh && config?.maintenance ? { message: config.message } : null,
    };
    listeners.forEach((l) => l());
  }

  function again(): void {
    clearTimeout(timer);
    if (open && fresh && stops(config)) timer = setTimeout(() => void ask(), HOLD_EVERY_MS);
  }

  function ask(): Promise<void> {
    asking ??= (async () => {
      askedAt = deps.now();
      try {
        const answer = await deps.fetch();
        answeredAt = deps.now();
        config = parseConfig(answer);
        fresh = true;
        if (config) deps.store.setString(PREF_KEYS.appConfig, JSON.stringify({ android: config }));
        else deps.store.remove(PREF_KEYS.appConfig);
        draw();
      } catch {
        // No answer changes nothing: what this run was told stays, and an earlier run's answer never blocks.
      } finally {
        asking = null;
        deps.hold(fresh && stops(config));
        again();
      }
    })();
    return asking;
  }

  /** Whether `since` is at least `ms` ago. A clock set back counts as long ago. */
  const passed = (since: number | null, ms: number) =>
    since === null || deps.now() < since || deps.now() - since >= ms;

  function due(): boolean {
    if (fresh && stops(config)) return true;
    if (answeredAt !== null && !passed(answeredAt, ASK_EVERY_MS)) return false;
    return passed(askedAt, RETRY_MS);
  }

  return {
    get: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** The app opened or came back. */
    onOpen(): void {
      open = true;
      if (!fresh && config === null) {
        config = parseSaved(deps.store.getString(PREF_KEYS.appConfig));
        // Told last time to stop: nothing is sent until the server answered or could not be reached.
        if (stops(config)) deps.hold(true);
        if (config) draw();
      }
      if (due()) void ask();
      else again();
    },

    onLeave(): void {
      open = false;
      clearTimeout(timer);
    },

    /** The hint stays away until the next build. */
    closeHint(): void {
      if (config) deps.store.setString(PREF_KEYS.updateHintClosed, String(config.latestBuild));
      draw();
    },
  };
}

function parseSaved(raw: string | undefined): AppConfig | null {
  try {
    return raw ? parseConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export type UpdateCheck = ReturnType<typeof createUpdateCheck>;
