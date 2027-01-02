// A hadith or Quran citation written out for Bangla readers (the website's `utils/localeReference.ts`, same maps):
// collection names and grade words in Bangla, digits in Bangla numerals. Display only: the citation itself stays
// as verified (English, sunnah.com numbering).

// Longest names first so "Ṣaḥīḥ al-Bukhārī" matches before bare "Bukhārī".
const COLLECTION_BN: [string, string][] = [
  ['Ṣaḥīḥ al-Bukhārī', 'সহীহ বুখারী'],
  ['Ṣaḥīḥ Muslim', 'সহীহ মুসলিম'],
  ['Jāmiʿ al-Tirmidhī', 'জামিʼ আত-তিরমিযী'],
  ['Jāmiʿ at-Tirmidhī', 'জামিʼ আত-তিরমিযী'],
  ['Sunan Abī Dāwūd', 'সুনান আবু দাউদ'],
  ['Sunan Abū Dāwūd', 'সুনান আবু দাউদ'],
  ['Sunan Ibn Mājah', 'সুনান ইবনে মাজাহ'],
  ['Sunan an-Nasā’ī', 'সুনান আন-নাসাঈ'],
  ['Musnad Aḥmad', 'মুসনাদ আহমাদ'],
  ['Ibn Khuzaymah', 'ইবনে খুযাইমাহ'],
  ['Ibn Ḥibbān', 'ইবনে হিব্বান'],
  ['Ṣaḥīḥ at-Targhīb', 'সহীহ আত-তারগীব'],
  ['at-Targhīb', 'আত-তারগীব'],
  ['al-Mustadrak', 'আল-মুস্তাদরাক'],
  ['al-Ḥākim', 'আল-হাকিম'],
  ['al-Bayhaqī', 'আল-বায়হাকী'],
  ['Shuʿab al-Īmān', 'শুআবুল ঈমান'],
  ['Bukhārī', 'বুখারী'],
  ['Muslim', 'মুসলিম'],
  ['Tirmidhī', 'তিরমিযী'],
  ['Ibn Mājah', 'ইবনে মাজাহ'],
  ['an-Nasā’ī', 'আন-নাসাঈ'],
  ['Aḥmad', 'আহমাদ'],
  ['Quran', 'কুরআন'],
  ['Tirmidhi', 'তিরমিযী'],
  ['Bukhari', 'বুখারী'],
];

const GRADE_BN: [string, string][] = [
  ['ṣaḥīḥ li-ghairihi', 'সহীহ লিগাইরিহি'],
  ['ḥasan li-ghairihi', 'হাসান লিগাইরিহি'],
  ['ṣaḥīḥ', 'সহীহ'],
  ['ḥasan', 'হাসান'],
  ['ḍaʿīf', 'যঈফ'],
  ['gharīb', 'গরীব'],
  ['mawḍūʿ', 'জাল'],
  ['sahih', 'সহীহ'],
];

// Who graded it: apart from the grades so a grader's name is never read as a grade word.
const GRADER_BN: [string, string][] = [
  // The collection map has already turned the name itself into Bangla.
  ['al-তিরমিযী', 'তিরমিযী'],
  ['al-Albānī', 'আলবানী'],
  ['Darussalam', 'দারুসসালাম'],
];

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function applyMap(s: string, map: [string, string][]): string {
  let out = s;
  for (const [en, bn] of map) out = out.replace(new RegExp(escapeRegex(en), 'gi'), bn);
  return out;
}

/** "Ṣaḥīḥ al-Bukhārī 998" as "সহীহ বুখারী ৯৯৮" in Bangla; unchanged in any other language. */
export function translateReference(text: string, lang: string): string {
  if (lang !== 'bn' || !text) return text;
  const out = applyMap(applyMap(applyMap(text, COLLECTION_BN), GRADE_BN), GRADER_BN);
  return out.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}
