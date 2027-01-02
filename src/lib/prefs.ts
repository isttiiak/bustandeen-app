import { kv } from './kv';

// Where the user's preferences live on the device (encrypted MMKV). Keys keep their web names so
// preference sync (P2-14, src/sync/prefsSync.ts) can use the same ones. `night` and `sand` are app-only theme modes that the
// website does not know, so they go under their own key and never into the web's `bustandeen_theme_mode`
// (decision O22).
export const PREF_KEYS = {
  themeMode: 'bustandeen_theme_mode',
  appThemeMode: 'bustandeen_app_theme_mode',
  lang: 'bustandeen_lang',
  /** Web key: `'0'` turns haptics off; anything else is on (web `useUiStore.ts`). */
  vibration: 'bustandeen_vibration',
  /** Web key: 'auto' (default), 'on' or 'off' (web `useUiStore.ts`; an old '1' means on). */
  reduceMotion: 'bustandeen_reduce_motion',
  /** Web keys for the zikr target ("tasbih mode"): `'1'` on; the target as a whole number string. */
  tasbihMode: 'bustandeen_tasbih_mode',
  tasbihTarget: 'bustandeen_tasbih_target',
  /** App-only: the zikr the counter last showed (the web keeps it in its zikr store, not synced). */
  zikrSelected: 'bustandeen_app_zikr_selected',
  /** Web key: built-in zikr the user removed, a JSON array of names. */
  zikrHidden: 'bustandeen_zikr_hidden',
  /** App-only until zikr sync: library zikr the user added (server zikr types on the web). */
  zikrAdded: 'bustandeen_app_zikr_added',
  /** App-only until zikr sync: `{ dailyTarget, graceDays }` (server data on the web, `ZikrGoal`). */
  zikrGoal: 'bustandeen_app_zikr_goal',
  /** App-only, this phone: the account zikr counts belong to, and the guest counts it chose to leave here. */
  zikrOwner: 'bustandeen_app_zikr_owner',
  /** App-only, this phone: the signed-in account's zikr list, goal and streak as last read (P5-02), so the
   *  counter works offline. `{ uid, added, goal, streak }`; forgotten with the account. */
  zikrAccount: 'bustandeen_app_zikr_account',
  /** App-only, this phone: '1' once the list and goal kept on the phone before P5-02 went to an account. */
  zikrListMoved: 'bustandeen_app_zikr_list_moved',
  zikrGuestKept: 'bustandeen_app_zikr_guest_kept',
  /** App-only, this phone: the language of zikr meanings, 'app' (follow the app, default), 'bn' or 'en' (P5-04;
   *  the web always follows its language). */
  zikrMeaningLang: 'bustandeen_app_zikr_meaning_lang',
  /** App-only, this phone: '0' lets the screen sleep while counting; anything else keeps it awake (default). */
  zikrKeepAwake: 'bustandeen_app_zikr_keep_awake',
  /** App-only, this phone: profile fields the server sent at sign-in (`/auth/verify`), JSON `{ uid, gender }`.
   *  Gender decides Jumu'ah on a Friday and whether Rayhanah days are read (as on the website). */
  profile: 'bustandeen_app_profile',
  /** App-only, this phone, never sent: the accounts that left "brother or sister?" unanswered, a JSON list of uids. It
   *  outlives the sign-out on purpose, so nobody is asked again; it says nothing about the person. Goes when the account
   *  is deleted (`sync/wipeAccount.ts`). */
  genderSkipped: 'device_gender_skipped',
  /** Web key: the Home sections switched off, a JSON array of habits. */
  homeSectionsOff: 'bustandeen_home_sections_off',
  /** App-only, this phone: what Home shows, JSON `{ fasting, today, verse }` (true or false). */
  appHome: 'device_home',
  /** App-only, this phone: the accounts that closed the one-time "counting can be turned off" note on the
   *  Salat tab, JSON list of uids (P4-08). */
  kazaNoteSeen: 'bustandeen_app_kaza_note_seen',
  /** Web keys: which after-salat tasbih the person prays,
   *  'takbir34' (default) or 'tahlil', and whether a tick adds the counts to the zikr counter ('1'/'0'). Not
   *  `tasbihMode`, the counter's own countdown toggle. */
  tasbihBreakdown: 'bustandeen_tasbih_breakdown',
  salatAutoCount: 'bustandeen_salat_auto_count',
  /** Web key, this phone only: which of today's ticks added counts, JSON `{ date, credited }` (web salatPrefs). */
  salatDhikrCredited: 'bustandeen_salat_dhikr_credited',
  /** Web key: the calendar the month grid follows, 'greg' or 'hijri'. */
  calendarGrid: 'bustandeen_calendar_grid',
  /** Web keys: the calendar's layers, week and what it shows (web `calendarPrefs.ts`). */
  calendarLayers: 'bustandeen_calendar_layers',
  calendarWeekStart: 'bustandeen_calendar_week_start',
  calendarWeekend: 'bustandeen_calendar_weekend',
  calendarShow: 'bustandeen_calendar_show',
  /** Web key, this phone only (not synced on the website either): the saved prayer place, JSON
   *  `{ latitude, longitude, name }`, read by core's readSavedPlace. Never logged or sent (rule 6). */
  location: 'bustandeen_location',
  /** Web key: where place names come from, 'device' (default) or 'osm' (D32). Synced on the website, never here:
   *  agreeing there does not switch it on in the app (D45). */
  placeLookup: 'bustandeen_place_lookup',
  /** Web keys (web `quranPrefs.ts`): how the reader lays out the āyāt, 'one' (default), 'list' or 'page', and the Arabic
   *  size in px. */
  quranView: 'bustandeen_quran_view',
  quranArabicSize: 'bustandeen_qfs_arabic',
  /** Web key: the translation's size in px. */
  quranMeaningSize: 'bustandeen_qfs_translation',
  /** Web keys: the tafsir's size in px and its edition (Quran Foundation's number). */
  quranTafsirSize: 'bustandeen_qfs_tafsir',
  quranTafsirEdition: 'bustandeen_tafsir_edition',
  /** Web keys: the transliteration line ('1': on; off by default here, on by default on the website), and its size in px. */
  quranTranslit: 'bustandeen_quran_translit',
  quranTranslitSize: 'bustandeen_qfs_translit',
  /** App only, this phone: the chosen translations, JSON `["bengali_rwwad"]`; absent = the app's language. Not in the
   *  website's `bustandeen_quran_translations`: the website drops names it does not know, and with them its own choice. */
  quranEditions: 'bustandeen_app_quran_translations',
  /** App-only, this phone: how the last shared āyah card looked, JSON `{ look, colour, shape }`. */
  shareCard: 'device_share_card',
  /** Web key: the last place read in the Quran, JSON `{ surah, ayah }`. Follows the account and leaves with it. */
  quranLast: 'bustandeen_quran_last',
  /** Web key, this phone: where each surah was left, JSON `{ "2": 255 }`. Leaves with the account. */
  quranPos: 'bustandeen_reader_pos',
  /** Web key, this phone: the stretch each of those readings had covered, JSON `{ "2": [1, 255] }`. Leaves with it. */
  quranReach: 'bustandeen_reader_reach',
  /** Web keys: the reciter and the speed of the recitation, and whether listening counts as āyāt ('0': no). */
  quranReciter: 'bustandeen_reciter',
  quranSpeed: 'bustandeen_quran_speed',
  quranListenCounts: 'bustandeen_quran_listen_counts',
  /** Web keys: the reader's own reciter, whether it recites each āyah that is opened ('1': yes), and whether it then moves
   *  on by itself ('0': no). */
  quranAyahReciter: 'bustandeen_ayah_reciter',
  quranAutoPlay: 'bustandeen_quran_autoplay',
  quranAutoNext: 'bustandeen_quran_autonext',
  /** Web keys, this phone: the surah last listened to, and where each was stopped, JSON
   *  `{ "2": { r: reciter, t: seconds, at: ms } }`. Both leave with the account. */
  quranLastSurah: 'bustandeen_last_surah',
  quranListenPos: 'bustandeen_listen_pos',
  /** Web keys (T4.1), this phone: the person's own Hijri offset -2 to +2 and whether they chose it ('1') or
   *  follow Automatic ('0'); copied from the server at sign-in, as on the website. */
  hijriOffset: 'bustandeen_hijri_offset',
  hijriManual: 'bustandeen_hijri_manual',
  /** Web key: the ISO country whose moon-sighting records apply on Automatic (core `autoHijriCountry`). */
  hijriCountry: 'bustandeen_hijri_country',
  /** App-only, this phone, never sent: which country Automatic follows where the saved place is not in the profile's, JSON
   *  by pair `{ "BD-GB": "place" | "profile" }` (hijri `followCountry.ts`). */
  hijriFollow: 'device_hijri_follow',
  /** Web key: the active moon-sighting records, JSON, from the public `/calendar/moon-sighting`. */
  moonSighting: 'bustandeen_moon_sighting',
  /** Web keys, read by core. */
  asrMadhab: 'bustandeen_asr_madhab',
  calcMethod: 'bustandeen_calc_method',
  /** Web key: '1' hides her days on a shared phone. Leaves with the account. */
  discreetMode: 'bustandeen_discreet_mode',
  /** Web key: '0' leaves her excused days unmarked in Salat Analytics; not set: marked (on the website: not). Leaves with the account. */
  calendarFlowers: 'bustandeen_salat_calendar_flowers',
  /** App-only, this phone, never sent: '1' shows the estimated fertile days on her calendar. Leaves with the account. */
  fertileDays: 'device_fertile_days',
  /** Web key, set on the website only: the journey going on, JSON, without its destination and length
   *  (`prefsSync.ts`). Leaves with the account. */
  musafir: 'bustandeen_musafir',
  /** Settings sync, this phone (web names): when each synced setting was last changed, JSON `{ key: ms }`, and the
   *  account they belong to. */
  prefsTs: 'bustandeen_prefs_ts',
  prefsUid: 'bustandeen_prefs_uid',
  /** App-only, this phone: accounts that are closed or came back, JSON by uid (`sync/closedAccounts.ts`). It outlives the
   *  sign-out on purpose: it says when what is left of the account here must go. */
  closedAccounts: 'device_closed_accounts',
  /** App-only, this phone, never synced (doc 07 1.1): the suhoor reminder's minutes before the end ('0' or absent:
   *  off), and '1' for the iftar reminder. */
  notifSuhoor: 'device_notif_suhoor',
  notifIftar: 'device_notif_iftar',
  /** App-only, this phone: the server's last word on app versions (P2-15), JSON as sent, and the newest build whose
   *  hint was closed. */
  appConfig: 'device_app_config',
  updateHintClosed: 'device_update_hint_closed',
  /** App-only, this phone: the Hijri month ("1448-10") whose offer to go back to Automatic was closed on Home. */
  hijriOfferClosed: 'device_hijri_offer_closed',
  /** App-only, this phone, never sent: when months began where the person is, by their own answers, JSON (hijri
   *  `answers.ts`); and the month ("1448-9") whose question was closed on Home. */
  hijriAnswers: 'device_hijri_answers',
  hijriAskClosed: 'device_hijri_ask_closed',
  /** App-only, this phone: '1' to be asked about every month, not only Ramadan and the two Eids; and '1' for the evening
   *  reminder of that question. */
  hijriEveryMonth: 'device_hijri_every_month',
  notifMonth: 'device_notif_month',
  /** App-only, this phone: '1' each for the Monday and Thursday, odd night and Eid reminders. */
  notifMonThu: 'device_notif_mon_thu',
  notifOddNights: 'device_notif_odd_nights',
  notifEid: 'device_notif_eid',
  /** App-only, this phone: '1' for the evening reminder to fill in the trackers; and its time, minutes after midnight. */
  notifEvening: 'device_notif_evening',
  notifEveningAt: 'device_notif_evening_at',
  /** App-only, this phone: '1' for reminders at the prayer times; and the prayers taken out of them, "fajr,isha". */
  notifPrayers: 'device_notif_prayers',
  notifPrayersOff: 'device_notif_prayers_off',
  /** App-only, this phone: the first-start story, 'done' or the page it is on ("place:0"; '1' once the note was read). */
  onboarding: 'device_onboarding',
  /** App-only, this phone: the counter day on which the light of each reached goal was seen, and of the goals whose light
   *  still waits, JSON `{ uid, days, waiting }`, so it shows once a day, also after the app was closed. Forgotten with the account. */
  goalLight: 'device_goal_light',
} as const;

/** The small part of the key-value store the preference code needs; a fake in unit tests. */
export interface PrefStore {
  getString: (key: string) => string | undefined;
  setString: (key: string, value: string) => void;
  remove: (key: string) => void;
}

/** Who changed a preference: the person, or the app itself (a value from the server, a default). */
export type PrefSource = 'person' | 'app';
type PrefListener = (key: string, by: PrefSource) => void;
const listeners = new Set<PrefListener>();
let source: PrefSource = 'person';

/** Called after a saved preference really changed. Returns the unsubscribe. */
export function subscribePrefs(listener: PrefListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What `fn` saves is not the person's choice, so settings sync does not send it as one. */
export function asApp<T>(fn: () => T): T {
  const before = source;
  source = 'app';
  try {
    return fn();
  } finally {
    source = before;
  }
}

const tell = (key: string) => listeners.forEach((l) => l(key, source));

/** The real store. Reads never throw: a storage problem must not stop the app from starting. */
export const prefStore: PrefStore = {
  getString: (key) => {
    try {
      return kv.getString(key);
    } catch {
      return undefined;
    }
  },
  setString: (key, value) => {
    if (prefStore.getString(key) === value) return;
    try {
      kv.setString(key, value);
    } catch {
      // Saving a preference is best effort: the choice still applies for this run.
      return;
    }
    tell(key);
  },
  remove: (key) => {
    try {
      kv.remove(key);
    } catch {
      return; // see above
    }
    tell(key);
  },
};

/** Leaving an account on this phone (sign-out or switch, doc 04: nothing of it stays): its saved profile and its
 *  uid in the one-time note list go. Other accounts' entries and device-wide prefs stay. */
export function forgetAccountPrefs(uid: string, store: PrefStore = prefStore): void {
  for (const key of [PREF_KEYS.zikrAccount, PREF_KEYS.goalLight]) {
    const raw = store.getString(key);
    try {
      if (raw && (JSON.parse(raw) as { uid?: unknown }).uid === uid) store.remove(key);
    } catch {
      store.remove(key);
    }
  }
  // Whether she hides her days says something about her; the next sign-in brings it back.
  asApp(() => {
    store.remove(PREF_KEYS.discreetMode);
    store.remove(PREF_KEYS.calendarFlowers);
    store.remove(PREF_KEYS.fertileDays);
  });
  // So is a journey.
  asApp(() => store.remove(PREF_KEYS.musafir));
  // What the account read is not the next person's to see. The last place also comes back at sign-in.
  asApp(() => {
    store.remove(PREF_KEYS.quranLast);
    store.remove(PREF_KEYS.quranPos);
    store.remove(PREF_KEYS.quranReach);
    store.remove(PREF_KEYS.quranLastSurah);
    store.remove(PREF_KEYS.quranListenPos);
  });
  const profile = store.getString(PREF_KEYS.profile);
  try {
    if (profile && (JSON.parse(profile) as { uid?: unknown }).uid === uid)
      store.remove(PREF_KEYS.profile);
  } catch {
    store.remove(PREF_KEYS.profile);
  }
  const seenRaw = store.getString(PREF_KEYS.kazaNoteSeen);
  if (!seenRaw) return;
  try {
    const seen: unknown = JSON.parse(seenRaw);
    const rest = Array.isArray(seen) ? seen.filter((x) => typeof x === 'string' && x !== uid) : [];
    if (rest.length) store.setString(PREF_KEYS.kazaNoteSeen, JSON.stringify(rest));
    else store.remove(PREF_KEYS.kazaNoteSeen);
  } catch {
    store.remove(PREF_KEYS.kazaNoteSeen);
  }
}
