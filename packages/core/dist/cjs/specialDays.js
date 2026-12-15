"use strict";
// Which special days fall on a day: the rules behind the website's getTodaySpecialDays
// (frontend/src/utils/islamicCalendar.ts), as a pure function of the Hijri date and the weekday
// so a calendar can ask it for every day of a month. Moved from the website's specialDayRules.ts in
// core 0.12.0, rule unchanged (fixtures/fasting.json, `special`). The day's content (names, rulings,
// references) stays with each client.
Object.defineProperty(exports, "__esModule", { value: true });
exports.NIGHT_SPECIAL_DAYS = exports.RECURRING_SPECIAL_DAYS = void 0;
exports.specialDayIds = specialDayIds;
const fasting_js_1 = require("./fasting.js");
/** Recurring every week or every month (the calendar's "next 30 days" leaves these out). */
exports.RECURRING_SPECIAL_DAYS = new Set([
    'friday',
    'fast_mon_thu',
    'ayyam_al_bid',
]);
/** Days whose event is the night before (it begins at the previous Maghrib). */
exports.NIGHT_SPECIAL_DAYS = new Set([
    'shab_e_barat',
    'laylat_qadr',
]);
/**
 * Days on which fasting is forbidden, so no Sunnah fast is marked on them:
 * the two Eids (Sahih al-Bukhari 1991) and the days of Tashriq, 11 to 13
 * Dhul Hijjah (Sahih Muslim 1141). The same rule as the fasting day (fasting.ts).
 */
const isFastForbidden = (hijri) => (0, fasting_js_1.haramFast)(hijri) !== null;
/**
 * The special days on a day, in this order: weekly, then monthly, then yearly.
 * `hijri` is the day's Hijri date (null when unknown: weekly days only);
 * `weekday` is 0 = Sunday ... 5 = Friday.
 */
function specialDayIds(hijri, weekday) {
    const ids = [];
    // Friday
    if (weekday === 5)
        ids.push('friday');
    // Monday (1) or Thursday (4), never on a day fasting is forbidden
    const noFast = !!hijri && isFastForbidden(hijri);
    if ((weekday === 1 || weekday === 4) && !noFast)
        ids.push('fast_mon_thu');
    if (hijri) {
        const { month, day } = hijri;
        // Ayyam al-Bid: 13th, 14th, 15th of every month (not 13 Dhul Hijjah, a day of Tashriq)
        if ((day === 13 || day === 14 || day === 15) && !noFast)
            ids.push('ayyam_al_bid');
        // Muharram
        if (month === 1) {
            if (day === 1)
                ids.push('islamic_new_year');
            if (day === 9 || day === 10)
                ids.push('ashura');
        }
        // Sha'ban 15th: Laylat al-Bara'ah, the night between 14 and 15 (it begins at 14's Maghrib)
        if (month === 8 && day === 15)
            ids.push('shab_e_barat');
        // Ramadan (month 9): odd nights of last 10 = Laylat al-Qadr
        if (month === 9 && day >= 21 && day % 2 === 1)
            ids.push('laylat_qadr');
        // Shawwal 1st = Eid al-Fitr
        if (month === 10 && day === 1)
            ids.push('eid_fitr');
        // Dhul Hijjah
        if (month === 12) {
            if (day >= 1 && day <= 8)
                ids.push('dhul_hijjah_first10');
            if (day === 9)
                ids.push('arafah');
            if (day === 10)
                ids.push('eid_adha');
        }
    }
    return ids;
}
