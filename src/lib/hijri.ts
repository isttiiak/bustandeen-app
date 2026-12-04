import type { Lang } from './i18n';

/** Hijri date from the platform calendar; null when the runtime has no Islamic calendar (the screen then shows a
 *  labelled placeholder). Real Hijri comes from core later (Home and the Prayer Times page share this). */
export function hijriText(d: Date, lang: Lang): string | null {
  try {
    const s = new Intl.DateTimeFormat(`${lang === 'bn' ? 'bn-BD' : 'en'}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(d)
      .replace(/\s*যুগ$/, '');
    return s.includes(String(d.getFullYear())) ? null : s;
  } catch {
    return null;
  }
}
