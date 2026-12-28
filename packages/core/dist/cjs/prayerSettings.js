"use strict";
// The prayer method and ʿAṣr school: the saved choice, else the country's convention, and the one-time offer of that
// convention to someone who had the old worldwide default. Moved from the website's frontend/src/utils/salatPrefs.ts;
// storage comes from the host (CoreEnv.kv) under the web's key names, so the setting syncs between web and app.
Object.defineProperty(exports, "__esModule", { value: true });
exports.CALC_METHODS = exports.DEFAULT_CALC_METHOD = exports.ASR_MADHABS = exports.DEFAULT_ASR_MADHAB = void 0;
exports.getAsrMadhab = getAsrMadhab;
exports.setAsrMadhab = setAsrMadhab;
exports.getCalcMethod = getCalcMethod;
exports.setCalcMethod = setCalcMethod;
exports.regionPrayerDefaults = regionPrayerDefaults;
exports.regionCountry = regionCountry;
exports.countryAt = countryAt;
exports.timetableCountryAt = timetableCountryAt;
exports.migratePrayerDefaultsOnce = migratePrayerDefaultsOnce;
exports.getPrayerDefaultsSuggestion = getPrayerDefaultsSuggestion;
exports.acceptPrayerDefaultsSuggestion = acceptPrayerDefaultsSuggestion;
exports.dismissPrayerDefaultsSuggestion = dismissPrayerDefaultsSuggestion;
const countryDefaults_js_1 = require("./countryDefaults.js");
const env_js_1 = require("./env.js");
const bangladeshBorder_js_1 = require("./bangladeshBorder.js");
const placeClock_js_1 = require("./placeClock.js");
const ASR_KEY = 'bustandeen_asr_madhab';
/** The worldwide fallback (adhan's default). The actual default for someone
 * who has not chosen is their country's (see regionPrayerDefaults below). */
exports.DEFAULT_ASR_MADHAB = countryDefaults_js_1.FALLBACK_PRAYER_DEFAULTS.asr;
exports.ASR_MADHABS = [
    {
        id: 'standard',
        label: 'Standard',
        detail: "Shāfiʿī · Mālikī · Ḥanbalī: ʿAṣr when the shadow equals the object's length. Ẓuhr ends earlier.",
    },
    {
        id: 'hanafi',
        label: 'Ḥanafī',
        detail: "ʿAṣr when the shadow is twice the object's length. ʿAṣr starts later, so Ẓuhr runs longer.",
    },
];
function getAsrMadhab() {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        const v = kv.getItem(ASR_KEY);
        return v === 'hanafi' || v === 'standard' ? v : regionPrayerDefaults().asr;
    }
    catch {
        return regionPrayerDefaults().asr;
    }
}
function setAsrMadhab(m) {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        kv.setItem(ASR_KEY, m);
    }
    catch {
        /* private mode */
    }
}
const CALC_METHOD_KEY = 'bustandeen_calc_method';
/** The worldwide fallback; see regionPrayerDefaults for the real default. */
exports.DEFAULT_CALC_METHOD = countryDefaults_js_1.FALLBACK_PRAYER_DEFAULTS.method;
exports.CALC_METHODS = [
    {
        id: 'MoonsightingCommittee',
        label: 'Moonsighting Committee',
        detail: 'Worldwide fallback, used where no national convention is set. Common in the UK.',
    },
    {
        id: 'MuslimWorldLeague',
        label: 'Muslim World League',
        detail: 'Widely used across Europe, the Far East and parts of the US.',
    },
    {
        id: 'Egyptian',
        label: 'Egyptian General Authority',
        detail: 'Used in Egypt, parts of Africa, Syria, Iraq, Lebanon, Malaysia.',
    },
    {
        id: 'Karachi',
        label: 'University of Islamic Sciences, Karachi',
        detail: 'Used across Pakistan, Bangladesh, India, Afghanistan.',
    },
    {
        id: 'UmmAlQura',
        label: 'Umm al-Qura, Makkah',
        detail: 'Used in Saudi Arabia, with a fixed 90-minute Isha interval.',
    },
    { id: 'Dubai', label: 'Dubai', detail: 'Used in the UAE.' },
    {
        id: 'NorthAmerica',
        label: 'ISNA (North America)',
        detail: 'Islamic Society of North America.',
    },
    { id: 'Kuwait', label: 'Kuwait', detail: 'Used in Kuwait.' },
    { id: 'Qatar', label: 'Qatar', detail: 'Used in Qatar.' },
    { id: 'Singapore', label: 'Singapore', detail: 'Majlis Ugama Islam Singapura (MUIS).' },
    { id: 'Tehran', label: 'Tehran', detail: 'Institute of Geophysics, University of Tehran.' },
    { id: 'Turkey', label: 'Turkey (Diyanet)', detail: 'Presidency of Religious Affairs, Turkey.' },
];
function getCalcMethod() {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        const v = kv.getItem(CALC_METHOD_KEY);
        return exports.CALC_METHODS.some((m) => m.id === v)
            ? v
            : regionPrayerDefaults().method;
    }
    catch {
        return regionPrayerDefaults().method;
    }
}
function setCalcMethod(m) {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        kv.setItem(CALC_METHOD_KEY, m);
    }
    catch {
        /* private mode */
    }
}
// ─── Country-aware defaults (audit T1.9) ─────────────────────────────────────
/** The defaults for someone who has not chosen a method or ʿAṣr school: what
 * most mosques in the saved place's country use, judged from its time zone
 * (placeClock.ts), else from the device's (countryDefaults.ts). Within 500 m of
 * Bangladesh's border they are Bangladesh's, on both sides and on any phone, as
 * its suhoor and iftar minutes are (timetableCountryAt): the minutes only go
 * with its own method (owner, 2026-12-28).
 * A saved choice always wins over this. */
function regionPrayerDefaults() {
    const place = (0, placeClock_js_1.readSavedPlace)();
    return (0, countryDefaults_js_1.prayerDefaultsForCountry)(place ? timetableCountryAt(place.latitude, place.longitude) : (0, countryDefaults_js_1.deviceCountry)());
}
/** The saved place's country (from its zone), else the device's: the one the
 * pickers name, and the country for the Automatic Hijri date when the profile
 * has none. A known zone outside the table gives null (the worldwide fallback), never the
 * phone's country: a Dhaka phone with Garissa, Kenya saved gets what the
 * Kenya pages show, not Bangladesh's convention (countryAt below). */
function regionCountry() {
    const place = (0, placeClock_js_1.readSavedPlace)();
    return place ? countryAt(place.latitude, place.longitude) : (0, countryDefaults_js_1.deviceCountry)();
}
/** The country of the place at `lat`/`lng`, from its zone; the device's only
 * while the place's zone is unknown (zone map not loaded yet). Picks the
 * national timetable calibration in the website's utils/prayerTimes.ts, so a known zone
 * outside the table never borrows the phone's country. */
function countryAt(lat, lng) {
    const zone = (0, placeClock_js_1.placeZone)(lat, lng);
    return zone ? (0, countryDefaults_js_1.countryFromTimeZone)(zone) : (0, countryDefaults_js_1.deviceCountry)();
}
/** The country whose timetable minutes (countryTimeAdjustments) and default method and ʿAṣr school apply at a place:
 * its own, but Bangladesh within 500 m of its border, on both sides and on any phone. Which side a place is on is not
 * certain there, and the minutes are the careful answer for a fast: suhoor ends 3 minutes earlier, iftar is 3 minutes
 * later (owner, 2026-12-27; the defaults: 2026-12-28). */
function timetableCountryAt(lat, lng) {
    return (0, bangladeshBorder_js_1.nearBangladeshBorder)(lat, lng) ? 'BD' : countryAt(lat, lng);
}
const DEFAULTS_MIGRATED_FLAG = 'bustandeen_prayer_defaults_v1';
const SUGGEST_KEY = 'bustandeen_prayer_defaults_suggest';
/**
 * Runs once per device, before the first render (the website: main.tsx).
 *
 * Someone already using prayer times here (a saved location) but who never
 * picked a method or ʿAṣr school has been seeing the old worldwide default.
 * Switching them silently would move ʿAṣr by up to an hour overnight, so
 * their current settings are written down as an explicit choice instead,
 * and, if their country usually does it differently, a one-time card on the
 * Prayer Times page offers the local convention (they decide).
 * New users have no saved location yet, so they simply get the country
 * default from the start.
 */
function migratePrayerDefaultsOnce() {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        if (kv.getItem(DEFAULTS_MIGRATED_FLAG))
            return;
        kv.setItem(DEFAULTS_MIGRATED_FLAG, '1');
        if (!kv.getItem('bustandeen_location'))
            return;
        let pinned = false;
        if (!kv.getItem(CALC_METHOD_KEY)) {
            kv.setItem(CALC_METHOD_KEY, countryDefaults_js_1.FALLBACK_PRAYER_DEFAULTS.method);
            pinned = true;
        }
        if (!kv.getItem(ASR_KEY)) {
            kv.setItem(ASR_KEY, countryDefaults_js_1.FALLBACK_PRAYER_DEFAULTS.asr);
            pinned = true;
        }
        // Only someone who never chose gets the offer; a deliberate choice of
        // both settings is never second-guessed.
        const region = regionPrayerDefaults();
        if (pinned && (getCalcMethod() !== region.method || getAsrMadhab() !== region.asr)) {
            kv.setItem(SUGGEST_KEY, '1');
        }
    }
    catch {
        /* private mode: nothing to migrate */
    }
}
/** The one-time "your country usually uses…" offer, or null. */
function getPrayerDefaultsSuggestion() {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        if (kv.getItem(SUGGEST_KEY) !== '1')
            return null;
    }
    catch {
        return null;
    }
    const countryCode = regionCountry();
    if (!countryCode)
        return null;
    const suggested = regionPrayerDefaults();
    const current = { method: getCalcMethod(), asr: getAsrMadhab() };
    if (current.method === suggested.method && current.asr === suggested.asr)
        return null;
    return { countryCode, suggested, current };
}
function acceptPrayerDefaultsSuggestion() {
    const { method, asr } = regionPrayerDefaults();
    setCalcMethod(method);
    setAsrMadhab(asr);
    dismissPrayerDefaultsSuggestion();
}
function dismissPrayerDefaultsSuggestion() {
    const kv = (0, env_js_1.coreEnv)().kv;
    try {
        kv.removeItem(SUGGEST_KEY);
    }
    catch {
        /* ignore */
    }
}
