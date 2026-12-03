"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prayerDate = prayerDate;
exports.openPrayerDate = openPrayerDate;
exports.fastDate = fastDate;
exports.nightDate = nightDate;
exports.counterDay = counterDay;
exports.counterDayRange = counterDayRange;
exports.getIslamicDay = getIslamicDay;
// The day model: one moment belongs to several different days, and no single "today"
// may answer for all of them (time audit 2026-11-29). Everything here is a moment at
// the saved place turned into a YYYY-MM-DD. None of it reads the day setting, except
// `counterDay`, which is told the mode.
//
//  - prayer date: the five prayers, kaza, Jumu'ah. The date of the latest Fajr: Isha
//    keeps the date of its evening even when prayed after midnight.
//  - fast date: fasting and Ramadan days. The civil date at the place.
//  - night: tarawih and the odd nights. Named after the daylight that follows it, so it is
//    the Islamic day: from Maghrib it carries the next date.
//  - Islamic day: events, the Hijri date. From Maghrib (getIslamicDay below).
//  - counter day: zikr, Quran, adhkar, hifz. The only day that follows the setting:
//    prayer date, midnight at the place, or the Islamic day ("Hijri day").
//
// Without a saved place there is no Fajr to ask, so days are the phone's civil dates.
//
// Moved from the website's frontend/src/utils/dayModel.ts, with getIslamicDay from its utils/islamicCalendar.ts.
const prayerTimes_js_1 = require("./prayerTimes.js");
const placeClock_js_1 = require("./placeClock.js");
/**
 * The place's date of the latest Fajr that has begun. Checked by instants, not by
 * clock dates, so it holds wherever the phone's clock is set. Tomorrow first: far north
 * in summer the next day's Fajr can come before midnight on the place's clock. When the
 * place has no such time (polar day or night): its calendar date.
 */
function dateOfLatestFajr(now) {
    const loc = (0, placeClock_js_1.readSavedPlace)();
    if (!loc)
        return (0, placeClock_js_1.deviceYmd)(now);
    try {
        const today = (0, placeClock_js_1.placeYmd)(loc.latitude, loc.longitude, now);
        for (const n of [1, 0]) {
            const day = (0, placeClock_js_1.addDaysYmd)(today, n);
            const begins = (0, prayerTimes_js_1.calcPrayerTimesForDay)(loc.latitude, loc.longitude, day).fajr;
            if (Number.isNaN(begins.getTime()))
                return today;
            if (begins <= now)
                return day;
        }
        return (0, placeClock_js_1.addDaysYmd)(today, -1);
    }
    catch {
        return (0, placeClock_js_1.deviceYmd)(now);
    }
}
/** The date the prayers of this moment belong to (see the top of the file). */
function prayerDate(now = new Date()) {
    return dateOfLatestFajr(now);
}
/**
 * The earliest prayer date whose prayers are not over: every date before it may be
 * counted as missed. With a place it is the prayer date. Without one, yesterday stays
 * open until noon on the phone (owner, 2026-11-29: later than any Fajr).
 */
function openPrayerDate(now = new Date()) {
    const day = prayerDate(now);
    return (0, placeClock_js_1.readSavedPlace)() || now.getHours() >= 12 ? day : (0, placeClock_js_1.addDaysYmd)(day, -1);
}
/** The fast of this moment, and its Ramadan day: the civil date at the place. */
function fastDate(now = new Date()) {
    return (0, placeClock_js_1.placeToday)(now);
}
/** The night of this moment, named after the fast that follows it: from Maghrib the next
 * date; from midnight to Maghrib today's date, whose night was last night. */
function nightDate(now = new Date()) {
    return getIslamicDay(now);
}
/** The day zikr, Quran, adhkar and hifz are counted under, in the person's mode. */
function counterDay(mode, now = new Date()) {
    if (mode === 'fajr')
        return dateOfLatestFajr(now);
    if (mode === 'maghrib')
        return getIslamicDay(now);
    const loc = (0, placeClock_js_1.readSavedPlace)();
    if (!loc)
        return (0, placeClock_js_1.deviceYmd)(now);
    try {
        return (0, placeClock_js_1.placeYmd)(loc.latitude, loc.longitude, now);
    }
    catch {
        return (0, placeClock_js_1.deviceYmd)(now);
    }
}
/** The first moment of the counter day `day`, and the first moment after it. */
function counterDayRange(mode, day) {
    const begins = (ymd) => {
        const loc = (0, placeClock_js_1.readSavedPlace)();
        if (!loc || mode === 'midnight')
            return (0, placeClock_js_1.placeMidnight)(ymd);
        const t = mode === 'fajr'
            ? (0, prayerTimes_js_1.calcPrayerTimesForDay)(loc.latitude, loc.longitude, ymd).fajr
            : (0, prayerTimes_js_1.calcPrayerTimesForDay)(loc.latitude, loc.longitude, (0, placeClock_js_1.addDaysYmd)(ymd, -1)).maghrib;
        return Number.isNaN(t.getTime()) ? (0, placeClock_js_1.placeMidnight)(ymd) : t;
    };
    const [start, end] = [begins(day), begins((0, placeClock_js_1.addDaysYmd)(day, 1))];
    // Where the sun begins or stops setting, two such moments need not be a day apart
    const hours = (end.getTime() - start.getTime()) / 3600000;
    return hours > 0 && hours <= 36
        ? { start, end }
        : { start: (0, placeClock_js_1.placeMidnight)(day), end: (0, placeClock_js_1.placeMidnight)((0, placeClock_js_1.addDaysYmd)(day, 1)) };
}
/**
 * The calendar date (YYYY-MM-DD) whose Hijri date is the current ISLAMIC day:
 * the day after the latest Maghrib at the saved place. Found by instants and
 * named on the place's calendar, so it holds whatever zone the phone is on,
 * and it moves by a calendar day, not 24 h (adding 24 h at a DST change
 * skipped a day: London, the night of 28-29 March). Without a saved location:
 * the phone's date.
 */
function getIslamicDay(now = new Date()) {
    const loc = (0, placeClock_js_1.readSavedPlace)();
    if (!loc)
        return (0, placeClock_js_1.deviceYmd)(now);
    try {
        const today = (0, placeClock_js_1.placeYmd)(loc.latitude, loc.longitude, now);
        for (const n of [1, 0, -1]) {
            const day = (0, placeClock_js_1.addDaysYmd)(today, n);
            const maghrib = (0, prayerTimes_js_1.calcPrayerTimesForDay)(loc.latitude, loc.longitude, day).maghrib;
            if (Number.isNaN(maghrib.getTime()))
                return today;
            if (maghrib <= now)
                return (0, placeClock_js_1.addDaysYmd)(day, 1);
        }
        return today;
    }
    catch {
        return (0, placeClock_js_1.deviceYmd)(now);
    }
}
