import { useEffect, useSyncExternalStore } from 'react';

import type { DownloadItem, Downloads } from '../logic/downloads';
import type { ReciterId } from '../logic/reciters';

// Development only (P6-17): made-up downloads for the design. Nothing is fetched and nothing is written to the phone.

/** al-Dossari's real sizes, in MB (2026-12-26); the other reciters' are scaled from them. */
const MB = [
  0.6, 86.9, 52.4, 53.0, 41.0, 43.4, 51.0, 18.5, 37.4, 26.1, 28.3, 25.5, 11.6, 13.0, 9.7, 25.2,
  21.6, 20.8, 13.6, 23.1, 16.9, 17.5, 15.0, 18.7, 12.5, 18.5, 16.7, 19.2, 14.1, 11.4, 7.3, 7.9,
  24.4, 16.7, 11.8, 10.9, 16.3, 10.1, 16.5, 17.2, 11.4, 11.6, 11.8, 5.1, 7.4, 9.0, 10.6, 7.8, 5.4,
  8.0, 4.8, 4.3, 4.6, 4.8, 6.3, 6.4, 8.6, 6.4, 6.7, 5.2, 3.0, 2.3, 2.5, 3.5, 4.2, 3.6, 4.5, 4.1,
  4.9, 3.5, 3.2, 3.6, 3.5, 3.4, 2.3, 4.1, 2.8, 3.0, 2.7, 2.2, 1.5, 1.5, 2.3, 1.4, 1.5, 0.8, 0.9,
  1.3, 2.0, 1.1, 0.7, 1.1, 0.6, 0.3, 0.4, 0.8, 0.6, 1.5, 0.7, 0.6, 0.6, 0.5, 0.2, 0.5, 0.3, 0.2,
  0.3, 0.2, 0.4, 0.2, 0.3, 0.1, 0.2, 0.4,
];
const SCALE: Partial<Record<ReciterId, number>> = { abdulbasit: 1.58, sudais: 1.4, husary: 0.75 };
const sizeOf = (r: ReciterId, n: number) => Math.round(MB[n - 1]! * (SCALE[r] ?? 1) * 1e6);

export type SampleKind = 'empty' | 'some' | 'busy' | 'wifi' | 'full' | 'offline';

type Made = Pick<Downloads, 'free' | 'wifiOnly' | 'held'> & {
  items: Record<string, Pick<DownloadItem, 'phase' | 'got'>>;
};
const key = (r: ReciterId, n: number) => `${r}:${n}`;

function make(kind: SampleKind): Made {
  const items: Made['items'] = {};
  const done = (r: ReciterId, ns: number[]) =>
    ns.forEach((n) => (items[key(r, n)] = { phase: 'done', got: sizeOf(r, n) }));
  if (kind !== 'empty') {
    done('abdulbasit', [1, 18, 36, 55, 56, 67, ...Array.from({ length: 37 }, (_, i) => 78 + i)]);
    done('minshawi', [1, 12, 19]);
  }
  if (kind !== 'empty' && kind !== 'some') {
    const phase = kind === 'busy' ? 'running' : 'paused';
    items[key('abdulbasit', 2)] = { phase, got: 46e6 };
    items[key('abdulbasit', 3)] = { phase: 'waiting', got: 0 };
    items[key('abdulbasit', 4)] = { phase: 'failed', got: 12e6 };
    items[key('abdulbasit', 5)] = { phase: 'paused', got: 30e6 };
  }
  const held = kind === 'wifi' || kind === 'full' || kind === 'offline' ? kind : null;
  return { items, held, wifiOnly: true, free: kind === 'full' ? 38e6 : 23.4e9 };
}

let made = make('some');
let kindNow: SampleKind = 'some';
const listeners = new Set<() => void>();
const set = (next: Partial<Made>) => {
  made = { ...made, ...next };
  listeners.forEach((l) => l());
};

export function setSample(kind: SampleKind): void {
  if (kind === kindNow) return;
  kindNow = kind;
  set(make(kind));
}

/** One file at a time, a few MB at each step. */
function step(): void {
  if (made.held) return;
  const items = { ...made.items };
  const names = Object.keys(items);
  const now =
    names.find((k) => items[k]!.phase === 'running') ??
    names.find((k) => items[k]!.phase === 'waiting');
  if (!now) return;
  const [r, n] = now.split(':') as [ReciterId, string];
  const size = sizeOf(r, Number(n));
  const got = Math.min(size, items[now]!.got + 3e6);
  items[now] = { phase: got === size ? 'done' : 'running', got };
  set({ items, free: made.free - (got - made.items[now]!.got) });
}

function change(
  r: ReciterId,
  ns: readonly number[],
  to: (at: Pick<DownloadItem, 'phase' | 'got'>) => Pick<DownloadItem, 'phase' | 'got'>
): void {
  const items = { ...made.items };
  let free = made.free;
  for (const n of ns) {
    const at = items[key(r, n)] ?? { phase: 'none', got: 0 };
    items[key(r, n)] = to(at);
    free += at.got - items[key(r, n)]!.got;
  }
  set({ items, free });
}

export function useSampleDownloads(): Downloads {
  const at = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => made
  );
  useEffect(() => {
    const timer = setInterval(step, 400);
    return () => clearInterval(timer);
  }, []);
  return {
    free: at.free,
    wifiOnly: at.wifiOnly,
    held: at.held,
    item: (r, n) => ({ ...(at.items[key(r, n)] ?? { phase: 'none', got: 0 }), size: sizeOf(r, n) }),
    setWifiOnly: (wifiOnly) => set({ wifiOnly }),
    start: (r, ns) => change(r, ns, ({ got }) => ({ phase: 'waiting', got })),
    pause: (r, ns) => change(r, ns, ({ got }) => ({ phase: got ? 'paused' : 'none', got })),
    remove: (r, ns) => change(r, ns, () => ({ phase: 'none', got: 0 })),
  };
}
