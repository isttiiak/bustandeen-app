"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRAYER_META = void 0;
exports.calcPrayerTimesForDay = calcPrayerTimesForDay;
exports.calcPrayerTimes = calcPrayerTimes;
exports.asrBySchool = asrBySchool;
exports.getIstiwaStart = getIstiwaStart;
exports.getForbiddenWindows = getForbiddenWindows;
exports.formatTime = formatTime;
exports.translateSalatName = translateSalatName;
exports.getNight = getNight;
exports.getTahajjudStart = getTahajjudStart;
exports.getIshaEarlyEnd = getIshaEarlyEnd;
exports.getCurrentNaflWindow = getCurrentNaflWindow;
exports.getPrayerEndTime = getPrayerEndTime;
exports.getPrayerFinalEndTime = getPrayerFinalEndTime;
exports.getAsrPhase = getAsrPhase;
exports.getIshaPhase = getIshaPhase;
exports.getMandatoryWidget = getMandatoryWidget;
exports.getCurrentAndNextPrayer = getCurrentAndNextPrayer;
// Prayer times of the saved place, and what the screens derive from them: the forbidden windows, the nafl windows,
// the current and next prayer, ʿIshāʾ's preferred time. Moved from the website's frontend/src/utils/prayerTimes.ts.
// adhan is a peer dependency: the host's copy, so the website's static pages and this file can never disagree.
const adhan = __importStar(require("adhan"));
const countryDefaults_js_1 = require("./countryDefaults.js");
const env_js_1 = require("./env.js");
const placeClock_js_1 = require("./placeClock.js");
const prayerSettings_js_1 = require("./prayerSettings.js");
exports.PRAYER_META = [
    { id: 'fajr', name: 'Fajr', icon: '🌅', isTrackable: true },
    { id: 'sunrise', name: 'Sunrise', icon: '🌄', isTrackable: false },
    { id: 'dhuhr', name: 'Dhuhr', icon: '☀️', isTrackable: true },
    { id: 'asr', name: 'Asr', icon: '🌤️', isTrackable: true },
    { id: 'maghrib', name: 'Maghrib', icon: '🌆', isTrackable: true },
    { id: 'isha', name: 'Isha', icon: '🌙', isTrackable: true },
];
/**
 * adhan's date is the UTC day of solar noon, read off the Date with LOCAL
 * getters (getFullYear/getMonth/getDate). Two things follow:
 * - the day must come from the saved place's clock, not the phone's: a phone
 *   on London time with Dhaka saved would otherwise compute the wrong day's
 *   times for hours every night (far-zone report, 2026-10-12);
 * - where the clock runs far from the sun (Samoa: UTC+13 at longitude -172)
 *   adhan's day N holds the prayers of the civil day N+1.
 * So a civil day of the place is the adhan day whose Dhuhr falls on it there.
 */
function placeDay(lat, lng, ymd, compute) {
    let first = null;
    for (const n of [0, -1, 1]) {
        const day = (0, placeClock_js_1.addDaysYmd)(ymd, n);
        const [y, m, d] = day.split('-').map(Number);
        const times = compute(new Date(y, m - 1, d));
        first ?? (first = times);
        if ((0, placeClock_js_1.placeYmd)(lat, lng, times.dhuhr) === ymd)
            return times;
    }
    return first;
}
/** The place's country calibration (audit R0a, Bangladesh: Islamic
 * Foundation), from the same table as the static pages, so the app and
 * bustandeen.com show the same minute. */
function placeAdjustments(lat, lng, method) {
    return (0, countryDefaults_js_1.countryTimeAdjustments)((0, prayerSettings_js_1.timetableCountryAt)(lat, lng), method);
}
function methodParams(method, adjustments) {
    // Read per call (not cached) so a settings change takes effect on the next
    // minute tick without a reload.
    return (0, countryDefaults_js_1.applyTimeAdjustments)(adhan.CalculationMethod[method](), adjustments);
}
function toResult(times, adjustments) {
    // sunset: adhan exposes it; fall back to maghrib if missing
    const sunset = times.sunset ?? times.maghrib;
    return {
        fajr: times.fajr,
        sehri: (0, countryDefaults_js_1.sehriEnd)(times.fajr, adjustments),
        sunrise: times.sunrise,
        dhuhr: times.dhuhr,
        asr: times.asr,
        maghrib: times.maghrib,
        isha: times.isha,
        sunset,
    };
}
/** Prayer times of one calendar day (YYYY-MM-DD) AT THE PLACE. */
function calcPrayerTimesForDay(lat, lng, ymd) {
    const coords = new adhan.Coordinates(lat, lng);
    const method = (0, prayerSettings_js_1.getCalcMethod)();
    const adjustments = placeAdjustments(lat, lng, method);
    return toResult(placeDay(lat, lng, ymd, (day) => {
        const params = methodParams(method, adjustments);
        // ʿAṣr (and therefore the end of Ẓuhr) differs by school — see
        // prayerSettings.ts. Read per call for the same reason as the method.
        if ((0, prayerSettings_js_1.getAsrMadhab)() === 'hanafi')
            params.madhab = adhan.Madhab.Hanafi;
        return new adhan.PrayerTimes(coords, day, params);
    }), adjustments);
}
/** Prayer times of the place's calendar day that contains the instant `date`. */
function calcPrayerTimes(lat, lng, date = new Date()) {
    return calcPrayerTimesForDay(lat, lng, (0, placeClock_js_1.placeYmd)(lat, lng, date));
}
/**
 * Today's ʿAṣr under each school with the user's calculation method, so the
 * madhab choice (onboarding, FIQH-01) can show what it changes. `method`
 * lets a picker preview a method before it is saved. Only the
 * shadow factor differs: 1 (Shāfiʿī, Mālikī, Ḥanbalī) vs 2 (Ḥanafī).
 */
function asrBySchool(lat, lng, date = new Date(), method = (0, prayerSettings_js_1.getCalcMethod)()) {
    const coords = new adhan.Coordinates(lat, lng);
    const ymd = (0, placeClock_js_1.placeYmd)(lat, lng, date);
    const adjustments = placeAdjustments(lat, lng, method);
    const at = (madhab) => placeDay(lat, lng, ymd, (day) => {
        const params = methodParams(method, adjustments);
        params.madhab = madhab;
        return new adhan.PrayerTimes(coords, day, params);
    }).asr;
    return { standard: at(adhan.Madhab.Shafi), hanafi: at(adhan.Madhab.Hanafi) };
}
/**
 * Start of the Istiwa' (solar zenith) forbidden window, 10 minutes before
 * Dhuhr. Duha runs until here on every screen (Home and Prayer Times), so the
 * two can never show different end times (v5.160.0).
 */
function getIstiwaStart(times) {
    return new Date(times.dhuhr.getTime() - 10 * 60000);
}
/**
 * Returns the three makrooh (forbidden) prayer windows for the day.
 * 1. Around sunrise: from sunrise until 20 minutes after
 * 2. Solar zenith (istiwa): from 10 minutes before Dhuhr until Dhuhr begins
 * 3. At sunset: the 17 minutes before sunset, until sunset
 */
function getForbiddenWindows(times) {
    const MIN = 60000;
    return [
        {
            label: 'Around Sunrise',
            note: 'Do not pray at sunrise itself',
            start: times.sunrise,
            end: new Date(times.sunrise.getTime() + 20 * MIN),
        },
        {
            label: 'Solar Zenith (Istiwa)',
            note: 'Sun directly overhead — just before Dhuhr',
            start: getIstiwaStart(times),
            end: times.dhuhr,
        },
        {
            // The forbidden window is the ~17 minutes when the sun visibly descends and turns yellow.
            // This is the "time of sunset" described in the hadith — not the full period from Asr.
            // Reference: "At three times … when it is about to set." — Ṣaḥīḥ Muslim 831
            label: 'Forbidden — At Sunset',
            note: 'Prayer is forbidden during the ~17 minutes the sun is visibly setting (turning yellow and descending). This is the actual "time of sunset" mentioned in the hadith. You may perform nafl between Asr and this window (Abū Dāwūd 1274). Maghrib begins shortly after sunset.',
            start: new Date(times.sunset.getTime() - 17 * MIN),
            end: times.sunset,
        },
    ];
}
/**
 * A prayer time as people at the saved place read it: on the place's own
 * clock when the phone is set to another zone (see `foreignPlaceZone`; the
 * screens label it "Dhaka time"), else on the phone's clock.
 */
function formatTime(date) {
    const lang = ((0, env_js_1.coreEnv)().language() || 'en').split('-')[0];
    const zone = (0, placeClock_js_1.foreignPlaceZone)(date);
    return date.toLocaleTimeString(lang === 'bn' ? 'bn' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        ...(zone ? { timeZone: zone } : {}),
    });
}
/** English display name → `salatNames.*` locale key, for names that don't
 * carry their own `id` field (NaflWindow below). */
const SALAT_NAME_TO_KEY = {
    Fajr: 'fajr',
    Sunrise: 'sunrise',
    Dhuhr: 'dhuhr',
    Asr: 'asr',
    Maghrib: 'maghrib',
    Isha: 'isha',
    Tahajjud: 'tahajjud',
    Ishraq: 'ishraq',
    Dhuha: 'duha',
    Awabeen: 'awwabin',
};
/** Translate a salat/nafl id (or English display name, via lookup) through
 * the `salatNames.*` namespace, falling back to the given English text. */
function translateSalatName(idOrName, fallback, t) {
    const key = SALAT_NAME_TO_KEY[idOrName] ?? idOrName;
    return t(`salatNames.${key}`, fallback);
}
const DAY_MS = 86400000;
function nightBetween(sunset, isha, end) {
    // Polar night: no sunset, though ʿIshāʾ and Fajr exist. Counted from ʿIshāʾ there, as before 0.20.0.
    const from = Number.isNaN(sunset) ? isha : sunset;
    return {
        start: new Date(isha),
        sunset: new Date(sunset),
        end: new Date(end),
        middle: new Date((from + end) / 2),
        lastThirdStart: new Date(from + ((end - from) * 2) / 3),
    };
}
/**
 * The night at the instant `now`, for `times` (the place's day): before that day's Fajr, the night that is ending
 * (yesterday's sunset to today's Fajr); from Fajr on, and when `now` is left out, tonight's (today's sunset to
 * tomorrow's Fajr).
 *
 * The night is counted from sunset to Fajr, for its middle and its last third (owner, 2027-01-02; core CHANGELOG
 * 0.20.0 names the sources). Until 0.19.0 it was counted from ʿIshāʾ. ʿIshāʾ itself did not move.
 *
 * With the saved `place`, yesterday's and tomorrow's times are the real ones of the place's neighbouring days (the
 * day of `times` is the day its Ẓuhr falls on at the place, as in `calcPrayerTimesForDay`). Without a place they are
 * today's - 24 h and + 24 h. The two differ by how far the times move in a day: seconds in Dhaka, up to about a
 * minute on a clock-change night, more far north (core CHANGELOG 0.9.0).
 */
function getNight(times, place, now) {
    const beforeFajr = now !== undefined && now < times.fajr;
    const night = (evening, shift, end) => nightBetween(evening.sunset.getTime() + shift, evening.isha.getTime() + shift, end);
    if (!place) {
        return beforeFajr
            ? night(times, -DAY_MS, times.fajr.getTime())
            : night(times, 0, times.fajr.getTime() + DAY_MS);
    }
    const { latitude: lat, longitude: lng } = place;
    const day = (0, placeClock_js_1.placeYmd)(lat, lng, times.dhuhr);
    return beforeFajr
        ? night(calcPrayerTimesForDay(lat, lng, (0, placeClock_js_1.addDaysYmd)(day, -1)), 0, times.fajr.getTime())
        : night(times, 0, calcPrayerTimesForDay(lat, lng, (0, placeClock_js_1.addDaysYmd)(day, 1)).fajr.getTime());
}
/** Tahajjud's window opens with the last third, but never before ʿIshāʾ: far north in summer the last third can begin
 * while it is still Maghrib. */
function getTahajjudStart(night) {
    return night.lastThirdStart < night.start ? night.start : night.lastThirdStart;
}
/** ʿIshāʾ's earlier end, the middle of the night. Far north in summer ʿIshāʾ can begin after it: then only Fajr is
 * left. */
function getIshaEarlyEnd(night) {
    return night.middle <= night.start ? night.end : night.middle;
}
/**
 * Returns the currently active nafl (voluntary) prayer window, if any.
 * Windows (non-overlapping, in daily order):
 *  1. Tahajjud — last third of the night until Fajr (`getNight`, `getTahajjudStart`)
 *  2. Ishraq   — 20–45 min after sunrise
 *  3. Dhuha    — 45 min after sunrise until the Istiwa' window (10 min before Dhuhr)
 *  4. Awabeen  — after Maghrib until Isha
 *
 * `place` (the saved place, optional): the night from the place's real neighbouring days; without it, ±24 h.
 */
function getCurrentNaflWindow(times, now = new Date(), place) {
    const MIN = 60000;
    const { sunrise, maghrib, isha } = times;
    // ── Tahajjud: last third of night → Fajr ───────────────────────────────────
    // Before Fajr: the night that is ending; after Fajr: tonight's.
    const night = getNight(times, place, now);
    const tahajjudStart = getTahajjudStart(night);
    if (now >= tahajjudStart) {
        return {
            id: 'tahajjud',
            name: 'Tahajjud',
            icon: '🌙',
            start: tahajjudStart,
            end: night.end,
        };
    }
    // Ishraq: 20–45 min after sunrise
    const ishraakStart = new Date(sunrise.getTime() + 20 * MIN);
    const ishraakEnd = new Date(sunrise.getTime() + 45 * MIN);
    if (now >= ishraakStart && now < ishraakEnd) {
        return { id: 'ishraq', name: 'Ishraq', icon: '🌅', start: ishraakStart, end: ishraakEnd };
    }
    // Dhuha: 45 min after sunrise → start of the Istiwa' forbidden window
    const dhuhaStart = new Date(sunrise.getTime() + 45 * MIN);
    const dhuhaEnd = getIstiwaStart(times);
    if (now >= dhuhaStart && now < dhuhaEnd) {
        return { id: 'duha', name: 'Dhuha', icon: '☀️', start: dhuhaStart, end: dhuhaEnd };
    }
    // Awabeen: 5 min after Maghrib → Isha
    const awabeenStart = new Date(maghrib.getTime() + 5 * MIN);
    if (now >= awabeenStart && now < isha) {
        return { id: 'awwabin', name: 'Awabeen', icon: '🌆', start: awabeenStart, end: isha };
    }
    return null;
}
// ── Mandatory prayer widget helpers ─────────────────────────────────────────
/** End time of each mandatory prayer period. Two prayers have a preferred end and a later final one
 * (`getPrayerFinalEndTime`), and this is the preferred: ʿAṣr, 17 minutes before sunset (our estimate of when the sun
 * turns yellow); ʿIshāʾ, the middle of tonight (`getNight`, with the saved `place` when given), or Fajr when ʿIshāʾ
 * begins after it. */
function getPrayerEndTime(prayer, times, place) {
    const MIN = 60000;
    switch (prayer) {
        case 'fajr':
            return times.sunrise;
        case 'dhuhr':
            return times.asr;
        case 'asr':
            return new Date(times.sunset.getTime() - 17 * MIN);
        case 'maghrib':
            return times.isha;
        case 'isha':
            return getIshaEarlyEnd(getNight(times, place));
        default:
            return times.fajr;
    }
}
/**
 * When a prayer's own time is really over. ʿAṣr: sunset ("whoever could get one rakʿah of the ʿAṣr prayer before
 * sunset, he has got the prayer", Sahih al-Bukhari 579). ʿIshāʾ: the next Fajr (`getNight`, with the saved `place`
 * when given). The others: as `getPrayerEndTime`.
 */
function getPrayerFinalEndTime(prayer, times, place) {
    if (prayer === 'asr')
        return times.sunset;
    if (prayer === 'isha')
        return getNight(times, place).end;
    return getPrayerEndTime(prayer, times, place);
}
/**
 * Where we are inside ʿAṣr; null outside it. Its best time runs until the sun turns pale (Sahih Muslim 612d); after
 * that it is still on time until sunset (Sahih al-Bukhari 579), though waiting for it is blamed (Sahih Muslim 622).
 * The hadith name the sun's colour, not a number of minutes: the 17 minutes are our estimate.
 */
function getAsrPhase(times, now) {
    const end = getPrayerFinalEndTime('asr', times);
    if (!(now >= times.asr && now < end))
        return null;
    const bestEnd = getPrayerEndTime('asr', times);
    return { best: now < bestEnd, bestEnd, end };
}
/**
 * Where we are inside ʿIshāʾ: before the middle of the night (Sahih Muslim 612a/612d, ʿAbdullāh ibn ʿAmr: "the time
 * of ʿIshāʾ is up to the middle of the night"), the midpoint between sunset and the next Fajr (`getNight`, with the
 * saved `place` when given), or after it, when it is still ʿIshāʾ until Fajr. Works on both sides of civil midnight.
 */
function getIshaPhase(times, now, place) {
    const night = getNight(times, place, now);
    // Far north in summer ʿIshāʾ can begin after the middle: then there is no time before it.
    const middle = night.middle > night.start ? night.middle : null;
    return middle && now < middle
        ? { best: true, end: middle, middle }
        : { best: false, end: night.end, middle };
}
/**
 * Before today's Fajr but also before last night's ʿIshāʾ began: still
 * Maghrib. Far north in summer ʿIshāʾ can begin after midnight (London, June,
 * with an 18° method: ʿIshāʾ 00:50, Fajr 01:15). Last night's ʿIshāʾ is the
 * start of `getNight` (the place's real yesterday with a place, else −24 h).
 */
function beforeLastNightsIsha(times, now, place) {
    return now < times.fajr && now < getNight(times, place, now).start;
}
/** Current mandatory prayer period (null if between periods or in a forbidden window). ʿAṣr only until its best end:
 * released apps read it so; `getAsrPhase` covers it until sunset. */
function getCurrentMandatoryPeriod(times, now, place) {
    if (beforeLastNightsIsha(times, now, place))
        return 'maghrib';
    // Before today's Fajr → we are in last night's Isha period (valid until Fajr)
    if (now < times.fajr)
        return 'isha';
    const asrEnd = getPrayerEndTime('asr', times);
    if (now >= times.fajr && now < times.sunrise)
        return 'fajr';
    if (now >= times.dhuhr && now < times.asr)
        return 'dhuhr';
    if (now >= times.asr && now < asrEnd)
        return 'asr';
    if (now >= times.maghrib && now < times.isha)
        return 'maghrib';
    if (now >= times.isha)
        return 'isha';
    return null;
}
/** Next mandatory prayer (fajr/dhuhr/asr/maghrib/isha), wraps to tomorrow's fajr */
function getNextMandatoryPrayer(times, now, place) {
    if (beforeLastNightsIsha(times, now, place)) {
        return { id: 'isha', time: getNight(times, place, now).start };
    }
    const ordered = [
        { id: 'fajr', time: times.fajr },
        { id: 'dhuhr', time: times.dhuhr },
        { id: 'asr', time: times.asr },
        { id: 'maghrib', time: times.maghrib },
        { id: 'isha', time: times.isha },
    ];
    for (const p of ordered) {
        if (now < p.time)
            return p;
    }
    return { id: 'fajr', time: getNight(times, place).end };
}
/** All data needed by the compact prayer widget on the Home page. `place` (the saved place, optional): the night
 * from the place's real neighbouring days (`getNight`); without it, ±24 h. */
function getMandatoryWidget(times, now = new Date(), place) {
    const forbidden = getForbiddenWindows(times);
    const forbiddenWindow = forbidden.find((w) => now >= w.start && now < w.end) ?? null;
    const currentMandatory = getCurrentMandatoryPeriod(times, now, place);
    // ʿIshāʾ counts down to the middle of the night, then to Fajr.
    const isha = currentMandatory === 'isha' ? getIshaPhase(times, now, place) : null;
    const currentMandatoryEnd = currentMandatory
        ? (isha?.end ??
            (beforeLastNightsIsha(times, now, place)
                ? getNight(times, place, now).start
                : getPrayerEndTime(currentMandatory, times, place)))
        : null;
    const naflWindow = getCurrentNaflWindow(times, now, place);
    const next = getNextMandatoryPrayer(times, now, place);
    const ms = Math.max(0, next.time.getTime() - now.getTime());
    const totalSec = Math.floor(ms / 1000);
    return {
        forbiddenWindow,
        currentMandatory,
        currentMandatoryEnd,
        ishaBest: isha ? isha.best : null,
        isha,
        asr: getAsrPhase(times, now),
        naflWindow,
        nextMandatory: next.id,
        nextMandatoryTime: next.time,
        nextHh: Math.floor(totalSec / 3600),
        nextMm: Math.floor((totalSec % 3600) / 60),
        nextSs: totalSec % 60,
    };
}
/** Returns the current prayer period and the next upcoming prayer. `place` (the saved place, optional): tomorrow's
 * Fajr and last night's ʿIshāʾ from the place's real days (`getNight`); without it, ±24 h. */
function getCurrentAndNextPrayer(times, now = new Date(), place) {
    const ordered = [
        { id: 'fajr', time: times.fajr },
        { id: 'sunrise', time: times.sunrise },
        { id: 'dhuhr', time: times.dhuhr },
        { id: 'asr', time: times.asr },
        { id: 'maghrib', time: times.maghrib },
        { id: 'isha', time: times.isha },
    ];
    let current = 'isha'; // default: after isha, still "isha time"
    let nextIdx = 0;
    for (let i = 0; i < ordered.length; i++) {
        if (now >= ordered[i].time) {
            current = ordered[i].id;
        }
        else {
            nextIdx = i;
            break;
        }
        if (i === ordered.length - 1) {
            // Past isha — next prayer is tomorrow's fajr
            nextIdx = -1;
        }
    }
    let next = nextIdx === -1
        ? { id: 'fajr', time: getNight(times, place).end }
        : ordered[nextIdx];
    if (beforeLastNightsIsha(times, now, place)) {
        current = 'maghrib';
        next = { id: 'isha', time: getNight(times, place, now).start };
    }
    // The ~17 min before sunset (the sun-setting forbidden window), past ʿAṣr's best end, and on until Maghrib.
    // ʿAṣr itself is over only at sunset: that is `currentEnded`.
    const inForbiddenGap = current === 'asr' && now >= getPrayerEndTime('asr', times);
    // Maghrib can begin a few minutes after sunset: in between, ʿAṣr is over and nothing is current.
    const currentEnded = current === 'asr' && now >= getPrayerFinalEndTime('asr', times);
    const msUntilNext = next.time.getTime() - now.getTime();
    const totalSec = Math.max(0, Math.floor(msUntilNext / 1000));
    const hh = Math.floor(totalSec / 3600);
    const mm = Math.floor((totalSec % 3600) / 60);
    const ss = totalSec % 60;
    return { current, next: next.id, nextTime: next.time, hh, mm, ss, inForbiddenGap, currentEnded };
}
