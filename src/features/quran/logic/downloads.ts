import type { TFunction } from 'i18next';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

import type { ReciterId } from './reciters';

// Recitations kept on the phone (P6-17). The screens know only this; what really downloads comes after the design is approved.

export type DownloadPhase = 'none' | 'waiting' | 'running' | 'paused' | 'failed' | 'done';

export interface DownloadItem {
  phase: DownloadPhase;
  /** Bytes of the whole file. */
  size: number;
  /** Bytes on the phone so far. */
  got: number;
}

export interface Downloads {
  item: (reciter: ReciterId, surah: number) => DownloadItem;
  /** Free space on the phone, in bytes. */
  free: number;
  wifiOnly: boolean;
  /** Why nothing moves, if something should: no connection, mobile data while Wi-Fi only is on, or no space. */
  held: 'offline' | 'wifi' | 'full' | null;
  setWifiOnly: (on: boolean) => void;
  start: (reciter: ReciterId, surahs: readonly number[]) => void;
  /** Keeps what is there, to go on later. */
  pause: (reciter: ReciterId, surahs: readonly number[]) => void;
  remove: (reciter: ReciterId, surahs: readonly number[]) => void;
}

const SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

export interface ReciterTotals {
  done: number[];
  /** Not on the phone in full. */
  rest: number[];
  /** Running or waiting its turn. */
  active: number[];
  /** Bytes on the phone, halves included. */
  bytes: number;
  /** Bytes still to come for the rest. */
  toCome: number;
}

export function totalsOf(downloads: Pick<Downloads, 'item'>, reciter: ReciterId): ReciterTotals {
  const sum: ReciterTotals = { done: [], rest: [], active: [], bytes: 0, toCome: 0 };
  for (const n of SURAHS) {
    const { phase, size, got } = downloads.item(reciter, n);
    sum[phase === 'done' ? 'done' : 'rest'].push(n);
    if (phase === 'running' || phase === 'waiting') sum.active.push(n);
    sum.bytes += phase === 'done' ? size : got;
    if (phase !== 'done') sum.toCome += size - got;
  }
  return sum;
}

/** "0.6 MB", "87 MB", "1.1 GB", in the language's digits. */
export function sizeText(bytes: number, lang: Lang, t: TFunction): string {
  const mb = bytes / 1e6;
  if (mb >= 999.5) return t('app.downloads.gb', { n: digits((mb / 1000).toFixed(1), lang) });
  const n = mb > 0 && mb < 9.95 ? Math.max(0.1, mb).toFixed(1) : String(Math.round(mb));
  return t('app.downloads.mb', { n: digits(n, lang) });
}
