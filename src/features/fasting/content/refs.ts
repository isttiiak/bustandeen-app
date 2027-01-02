import type { FastCautionId, HaramFastId } from '@bustandeen/core';

import type { VoluntaryKind } from '../types';

// Sources of the fasting rules, copied from the website (`frontend/src/utils/fastingRules.ts`, checked there against
// sunnah.com and quran.com; the register is the website's `data/references/registry.ts`). Nothing is added here: a
// new or changed source goes into the website first (CLAUDE.md rule 3). The texts are in the locale files.

export interface FastRef {
  source: string;
  url: string;
  grade?: string;
}

const SAHIH = 'Ṣaḥīḥ';

export const VOLUNTARY_REFS: Record<VoluntaryKind, FastRef> = {
  mon_thu: {
    source: 'Jāmiʿ al-Tirmidhī 747',
    url: 'https://sunnah.com/tirmidhi:747',
    grade: 'Ḥasan (Ṣaḥīḥ li-ghairihi — al-Albānī)',
  },
  ayyam_bid: {
    source: 'Sunan Abī Dāwūd 2449',
    url: 'https://sunnah.com/abudawud:2449',
    grade: SAHIH,
  },
  arafah: {
    source: 'Ṣaḥīḥ Muslim 1162b',
    url: 'https://sunnah.com/muslim:1162b',
    grade: SAHIH,
  },
  ashura: {
    source: 'Ṣaḥīḥ Muslim 1162 · 1134',
    url: 'https://sunnah.com/muslim:1162',
    grade: SAHIH,
  },
  shawwal_six: {
    source: 'Ṣaḥīḥ Muslim 1164',
    url: 'https://sunnah.com/muslim:1164a',
    grade: SAHIH,
  },
  muharram: { source: 'Ṣaḥīḥ Muslim 1163', url: 'https://sunnah.com/muslim:1163', grade: SAHIH },
  shaban: {
    source: 'Ṣaḥīḥ al-Bukhārī 1969',
    url: 'https://sunnah.com/bukhari:1969',
    grade: SAHIH,
  },
  dhul_hijjah: {
    source: 'Jāmiʿ al-Tirmidhī 757',
    url: 'https://sunnah.com/tirmidhi:757',
    grade: SAHIH,
  },
  dawud: { source: 'Ṣaḥīḥ Muslim 1159', url: 'https://sunnah.com/muslim:1159a', grade: SAHIH },
  general: {
    source: 'Ṣaḥīḥ al-Bukhārī 2840',
    url: 'https://sunnah.com/bukhari:2840',
    grade: SAHIH,
  },
};

const TWO_EIDS: FastRef = {
  source: 'Ṣaḥīḥ al-Bukhārī 1991',
  url: 'https://sunnah.com/bukhari:1991',
  grade: SAHIH,
};
export const HARAM_REFS: Record<HaramFastId, FastRef> = {
  eid_fitr: TWO_EIDS,
  eid_adha: TWO_EIDS,
  tashriq: { source: 'Ṣaḥīḥ Muslim 1141', url: 'https://sunnah.com/muslim:1141b', grade: SAHIH },
};

export const CAUTION_REFS: Record<FastCautionId, FastRef> = {
  friday_alone: {
    source: 'Ṣaḥīḥ al-Bukhārī 1985',
    url: 'https://sunnah.com/bukhari:1985',
    grade: SAHIH,
  },
  saturday_alone: {
    source: 'Jāmiʿ al-Tirmidhī 744',
    url: 'https://sunnah.com/tirmidhi:744',
    grade: 'Ḥasan (al-Tirmidhī) — graded differently by other scholars',
  },
  day_of_doubt: {
    source: 'Jāmiʿ al-Tirmidhī 686',
    url: 'https://sunnah.com/tirmidhi:686',
    grade: 'Ṣaḥīḥ (al-Albānī); ḍaʿīf (Darussalam)',
  },
};

/** Kaffarah (web `OBLIGATORY_META`). */
export const KAFFARAH_REFS = {
  ramadan: {
    source: 'Ṣaḥīḥ al-Bukhārī 1936',
    url: 'https://sunnah.com/bukhari:1936',
    grade: SAHIH,
  },
  oath: { source: 'Quran 5:89', url: 'https://quran.com/5/89' },
} as const satisfies Record<string, FastRef>;

/** Where the schools' views on the 3 days of an oath are read (web `OATH_SCHOOL_REFS`). */
export const OATH_SCHOOL_REFS: readonly FastRef[] = [
  { source: 'Tafsir al-Qurtubi', url: 'https://quran.com/en/5:89/tafsirs/90' },
  { source: 'IslamQA 426546', url: 'https://islamqa.info/ar/answers/426546' },
  { source: 'Dar al-Ifta (Egypt)', url: 'https://www.dar-alifta.org/ar/fatwa/details/22025/' },
];

/** The Ramadan page's sources (web `components/ramadan/*`). */
export const RAMADAN_REFS = {
  suhoor: { source: 'Bukhārī 1923', url: 'https://sunnah.com/bukhari:1923' },
  iftar: { source: 'Bukhārī 1957', url: 'https://sunnah.com/bukhari:1957' },
  gates: { source: 'Ṣaḥīḥ Muslim 1079a', url: 'https://sunnah.com/muslim:1079a' },
  decree: { source: 'Quran 97:3', url: 'https://quran.com/97/3' },
  standing: { source: 'Bukhārī 1901', url: 'https://sunnah.com/bukhari:1901' },
  oddNights: { source: 'Bukhārī 2017', url: 'https://sunnah.com/bukhari:2017' },
  nightDua: { source: 'Tirmidhī 3513', url: 'https://sunnah.com/tirmidhi:3513' },
  shaban: { source: 'Bukhārī 1969', url: 'https://sunnah.com/bukhari:1969' },
  excusedQada: { source: 'Muslim 335', url: 'https://sunnah.com/muslim:335' },
  naflWeak: { source: 'Ibn Khuzaymah 1887', url: 'https://islamqa.info/en/answers/21364' },
  naflVirtue: { source: 'Bukhārī 1899', url: 'https://sunnah.com/bukhari:1899' },
  prescribed: { source: 'Quran 2:185', url: 'https://quran.com/2/185' },
} as const satisfies Record<string, FastRef>;
