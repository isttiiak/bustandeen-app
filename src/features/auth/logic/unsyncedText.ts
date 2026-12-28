import type { TFunction } from 'i18next';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

import type { Unsynced } from './signOutSync';

/** "3 zikr counts, 2 other changes". */
export function unsyncedText(t: TFunction, lang: Lang, unsynced: Unsynced): string {
  const part = (key: string, count: number) =>
    count > 0 ? [t(key, { count, n: digits(count, lang) })] : [];
  return [
    ...part('nav.unsyncedZikr', unsynced.zikrCounts),
    ...part('nav.unsyncedOther', unsynced.changes),
  ].join(', ');
}
