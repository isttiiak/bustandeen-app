import { CAUTION_REFS } from '@/features/fasting/content/refs';
import { translateReference } from '@/lib/reference';
import bn from '@/locales/bn/common.json';
import en from '@/locales/en/common.json';

// Religious texts the website corrected on 2026-12-27 (v5.235.0), word for word. A change goes into the website first (rule 3).

it.each([
  [
    'en',
    en.prayerTimes.ishraqDuhaNote,
    "2–8 voluntary rak'ahs. Best time is when the sun has risen well (Ishraq = 20 min after sunrise). Duha can continue until just before the solar zenith. A hadith reports a reward like Hajj and 'Umrah; scholars differ on its grade (see below).",
  ],
  [
    'en',
    en.prayerTimes.awwabinNote,
    "2–6 voluntary rak'ahs between Maghrib and Isha. Voluntary salat here is good; the hadith about its special reward is very weak.",
  ],
  [
    'en',
    en.quranListen.listeningVirtue,
    '"So when the Qur\'ān is recited, then listen to it and pay attention that you may receive mercy."',
  ],
  [
    'bn',
    bn.prayerTimes.ishraqDuhaNote,
    '২–৮ রাকাত নফল। সর্বোত্তম সময় হলো সূর্য ভালোভাবে উদিত হওয়ার পর (ইশরাক = সূর্যোদয়ের ২০ মিনিট পর)। সূর্য মাথার উপর আসার ঠিক আগ পর্যন্ত দুহা পড়া যায়। একটি হাদীসে হজ্জ ও উমরাহর মতো সওয়াবের কথা এসেছে; এর মান নিয়ে আলেমদের মতভেদ আছে (নিচে দেখুন)।',
  ],
  [
    'bn',
    bn.prayerTimes.awwabinNote,
    'মাগরিব ও এশার মধ্যে ২–৬ রাকাত নফল। এ সময়ে নফল পড়া ভালো, তবে এর বিশেষ সওয়াবের হাদীসটি অত্যন্ত দুর্বল।',
  ],
  [
    'bn',
    bn.quranListen.listeningVirtue,
    '"আর যখন কুরআন পাঠ করা হয়, তখন তা মনোযোগ দিয়ে শোন এবং চুপ থাক, যাতে তোমরা রহমত লাভ কর।"',
  ],
  [
    'bn',
    bn.fastingRules.prohibitedDetail.eid_fitr,
    'ইদুল ফিতরের দিন রোজা রাখা হারাম: এই দিন রোজা শেষ করে খাওয়া ও আনন্দ করার দিন।',
  ],
])("%s: a text is the website's", (_lang, app, website) => {
  expect(app).toBe(website);
});

// Website v5.255.1: sunnah.com/tirmidhi:686 (Darussalam) and sunnah.com/abudawud:2334, the same report (al-Albānī).
it('the day of doubt names both graders of Tirmidhi 686', () => {
  const { grade = '' } = CAUTION_REFS.day_of_doubt;
  expect(translateReference(grade, 'en')).toBe('Ṣaḥīḥ (al-Albānī); ḍaʿīf (Darussalam)');
  expect(translateReference(grade, 'bn')).toBe('সহীহ (আলবানী); যঈফ (দারুসসালাম)');
});
