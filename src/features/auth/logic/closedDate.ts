import type { Lang } from '@/lib/i18n';

/** "27 January 2027", as on the website. */
export const closedDate = (iso: string, lang: Lang): string =>
  new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export const TEAM_EMAIL = 'ansar@bustandeen.com';
