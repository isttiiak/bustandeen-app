"use strict";
// Which fasting day a day is, and the Ramadan window: the decisions behind the website's getDayRuling
// (frontend/src/utils/fastingRules.ts) and getRamadanWindow (utils/ramadan.ts), moved here in core 0.12.0 with no
// change in any answer (fixtures/fasting.json, recorded from the website v5.208.0). Ids only: titles, details and
// references stay with each client, which has its own text and the reference register.
//
// Sources (in the website's reference register):
//   - Fasting is ḥarām on the two Eids (Sahih al-Bukhari 1991) and on the days of Tashrīq, 11 to 13 Dhul Ḥijjah
//     (Sahih Muslim 1141). Bustandeen blocks logging a fast on them (owner, 2026-12-06; D36 in the app's decisions).
//   - Disliked, shown as a note with its source and a confirmation, never a block (owner, 2026-12-15): Friday alone
//     (Bukhari 1985), Saturday alone (Tirmidhi 744), 30 Shaʿbān, the day of doubt (Tirmidhi 686).
//   - Recommended: ʿArafah, Tāsūʿāʾ and ʿĀshūrāʾ, al-Ayyām al-Bīḍ (13 to 15), the first eight of Dhul Ḥijjah, six of
//     Shawwāl (from the 2nd), the rest of Muḥarram, Shaʿbān up to the 15th, Mondays and Thursdays. Their sources are
//     on the website's Fasting page (VOLUNTARY_META).
// Ramaḍān itself is logged by the Ramadan tracker, so its days are `ramadan`, never ordinary.
Object.defineProperty(exports, "__esModule", { value: true });
exports.haramFast = haramFast;
exports.announcedHaramDays = announcedHaramDays;
exports.fastingDay = fastingDay;
exports.ramadanWindow = ramadanWindow;
const hijriOffset_js_1 = require("./hijriOffset.js");
/** The ḥarām fast of a Hijri day, or null: 1 Shawwāl, 10 Dhul Ḥijjah, 11 to 13 Dhul Ḥijjah. */
function haramFast(hijri) {
    const { month, day } = hijri;
    if (month === 10 && day === 1)
        return 'eid_fitr';
    if (month === 12 && day === 10)
        return 'eid_adha';
    if (month === 12 && day >= 11 && day <= 13)
        return 'tashriq';
    return null;
}
/**
 * The ḥarām days (YYYY-MM-DD) that the country's own announcements fix, oldest first: 1 Shawwāl of an announced
 * Shawwāl, 10 to 13 Dhul Ḥijjah of an announced Dhul Ḥijjah. A fast logged on one before the announcement does not
 * count. Empty for the person's own offset: it is set for now and says nothing about a past year's Eid.
 */
function announcedHaramDays(inputs) {
    if (inputs.manual)
        return [];
    return inputs.records
        .filter((r) => r.country === inputs.country)
        .flatMap((r) => r.hijriMonth === 10
        ? [r.startDate]
        : r.hijriMonth === 12
            ? [9, 10, 11, 12].map((n) => (0, hijriOffset_js_1.addDays)(r.startDate, n))
            : [])
        .filter((day) => {
        const h = (0, hijriOffset_js_1.resolveHijriDay)({ ...inputs, day });
        return h.certain && haramFast(h.hijri) !== null;
    })
        .sort();
}
/**
 * Which fasting day it is. `hijri`: the day's Hijri date as the person's own settings give it (null when unknown:
 * the weekday rules only); `weekday`: 0 = Sunday ... 5 = Friday, 6 = Saturday.
 */
function fastingDay(hijri, weekday) {
    const recommended = [];
    const cautions = [];
    if (hijri) {
        const { month, day } = hijri;
        if (month === 9)
            return { level: 'ramadan', haram: null, recommended: [], cautions: [] };
        const haram = haramFast(hijri);
        if (haram)
            return { level: 'haram', haram, recommended: [], cautions: [] };
        if (month === 12 && day === 9)
            recommended.push('arafah');
        if (month === 1 && (day === 9 || day === 10))
            recommended.push('ashura');
        if (day >= 13 && day <= 15)
            recommended.push('ayyam_bid');
        if (month === 12 && day >= 1 && day <= 8)
            recommended.push('dhul_hijjah');
        if (month === 10 && day >= 2)
            recommended.push('shawwal_six');
        if (month === 1 && day !== 9 && day !== 10)
            recommended.push('muharram');
        if (month === 8 && day <= 15)
            recommended.push('shaban');
        if (month === 8 && day === 30)
            cautions.push('day_of_doubt');
    }
    if (weekday === 1 || weekday === 4)
        recommended.push('mon_thu');
    if (weekday === 5)
        cautions.push('friday_alone');
    if (weekday === 6)
        cautions.push('saturday_alone');
    return { level: 'normal', haram: null, recommended, cautions };
}
/**
 * The current Ramaḍān, or the next one. `today`: the fast date (core `fastDate`); `hijriOf`: the Hijri date of a
 * date with the person's own settings (null when unknown), for example
 * `(day) => resolveHijriDay({ ...inputs, day }).hijri`. Scans at most about 400 days.
 */
function ramadanWindow(today, hijriOf) {
    const h = hijriOf(today);
    if (!h)
        return { active: false, todayNumber: null, days: [], daysUntil: 0, hijriYear: null };
    let start = today;
    if (h.month === 9) {
        start = (0, hijriOffset_js_1.addDays)(today, -(h.day - 1));
    }
    else {
        for (let i = 0; i < 400; i++) {
            start = (0, hijriOffset_js_1.addDays)(start, 1);
            const hh = hijriOf(start);
            if (hh?.month === 9 && hh.day === 1)
                break;
        }
    }
    const days = [];
    let hijriYear = null;
    let d = start;
    for (let n = 1; n <= 30; n++) {
        const hd = hijriOf(d);
        if (hd?.month !== 9)
            break;
        hijriYear = hd.year;
        days.push({ date: d, dayNumber: n, isOdd: n % 2 === 1, isLastTen: n >= 21 });
        d = (0, hijriOffset_js_1.addDays)(d, 1);
    }
    const active = h.month === 9;
    const first = days[0]?.date ?? today;
    return {
        active,
        todayNumber: active ? h.day : null,
        days,
        daysUntil: active ? 0 : Math.max(0, (0, hijriOffset_js_1.daysBetween)(today, first)),
        hijriYear,
    };
}
