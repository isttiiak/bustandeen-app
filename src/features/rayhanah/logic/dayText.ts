import { civil } from '@/features/events/logic/text';
import type { Lang } from '@/lib/i18n';

/** "15 Feb", and in Bangla the whole month's name, as in the approved pictures. */
export const dayText = (ymd: string, lang: Lang, year = false): string =>
  civil(ymd, lang, {
    day: 'numeric',
    month: lang === 'bn' ? 'long' : 'short',
    ...(year ? { year: 'numeric' } : {}),
  });
