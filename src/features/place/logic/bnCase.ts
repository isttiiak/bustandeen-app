// The Bangla ending "of" on a place name, as the website's `frontend/src/utils/bnCase.ts`: a name in Bangla script takes the
// real ending (ঢাকার, সিলেটের); a name in Latin script keeps the hyphenated form (London-এর).
/** Does the name end in Bangla script? */
const BN_SCRIPT = /[ঀ-৿]$/;
// A final chandrabindu (নওগাঁ) does not change the ending.
const bnBase = (name: string) => name.replace(/ঁ$/, '');
const BN_VOWEL_SIGN = /[া-ৌ]$/; // া ি ী ু ূ ৃ ে ৈ ো ৌ
const BN_VOWEL_LETTER = /[অ-ঔ]$/; // অ ... ঔ
/** Genitive: ঢাকার, সিলেটের, ঠাকুরগাঁওয়ের, Dhaka-এর. */
export function bnOf(name: string): string {
  if (!BN_SCRIPT.test(name)) return `${name}-এর`;
  const base = bnBase(name);
  if (BN_VOWEL_SIGN.test(base)) return `${name}র`;
  if (BN_VOWEL_LETTER.test(base)) return `${name}য়ের`;
  return `${name}ের`;
}
