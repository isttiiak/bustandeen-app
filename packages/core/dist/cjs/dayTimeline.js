"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dayTimeline = dayTimeline;
const prayerTimes_js_1 = require("./prayerTimes.js");
function entryTime(e) {
    return e.kind === 'prayer' || e.kind === 'event' ? e.time.getTime() : e.start.getTime();
}
/**
 * The day timeline for `times` (the saved place's day) at the instant `now`.
 *
 * - Ishrāq/Ḍuḥā: from the end of the sunrise window (sunrise + 20 min) to the start of the Istiwāʾ window.
 * - Forbidden windows: exactly `getForbiddenWindows` (sunrise to +20 min, 10 min before Ẓuhr to Ẓuhr, the 17 min
 *   before sunset), so Home and this timeline cannot drift apart.
 * - Awwābīn: Maghrib to ʿIshāʾ.
 * - The night is `getNight` (the one helper Home uses too): before Fajr the night that is ending, from yesterday's
 *   ʿIshāʾ at the place to today's Fajr, with ʿIshāʾ's `finalEndTime` that Fajr; after Fajr tonight's, from today's
 *   ʿIshāʾ to tomorrow's Fajr at the place. Without a place it is tonight's night with tomorrow's Fajr taken as
 *   today's + 24 h, as before 0.9.0.
 * - Tahajjud: the last third of that night, counted from sunset, but never before ʿIshāʾ. ʿIshāʾ's `endTime`: the
 *   middle of that night.
 *
 * Entries are sorted by start (prayers and events by their time); equal times keep the order above.
 */
function dayTimeline(times, place, now) {
    // Before today's Fajr we are still in last night's ʿIshāʾ/Tahajjud window.
    const isBeforeFajr = now < times.fajr;
    // Without a place (released apps' calls), tonight's night as before 0.9.0, even before Fajr.
    const night = place ? (0, prayerTimes_js_1.getNight)(times, place, now) : (0, prayerTimes_js_1.getNight)(times, null);
    const ishaTime = night.start;
    const nightEnd = night.end; // the Fajr that closes this night
    const tahajjudStart = (0, prayerTimes_js_1.getTahajjudStart)(night);
    const [sunriseWindow, zenithWindow, sunsetWindow] = (0, prayerTimes_js_1.getForbiddenWindows)(times);
    const entries = [
        { kind: 'prayer', id: 'fajr', time: times.fajr, endTime: (0, prayerTimes_js_1.getPrayerEndTime)('fajr', times) },
        {
            kind: 'forbidden',
            id: 'forbidden-sunrise',
            start: sunriseWindow.start,
            end: sunriseWindow.end,
        },
        { kind: 'nafl', id: 'ishraq-duha', start: sunriseWindow.end, end: zenithWindow.start },
        {
            kind: 'forbidden',
            id: 'forbidden-zenith',
            start: zenithWindow.start,
            end: zenithWindow.end,
        },
        { kind: 'prayer', id: 'dhuhr', time: times.dhuhr, endTime: (0, prayerTimes_js_1.getPrayerEndTime)('dhuhr', times) },
        { kind: 'prayer', id: 'asr', time: times.asr, endTime: (0, prayerTimes_js_1.getPrayerEndTime)('asr', times) },
        {
            kind: 'forbidden',
            id: 'forbidden-sunset',
            start: sunsetWindow.start,
            end: sunsetWindow.end,
        },
        { kind: 'event', id: 'sunset', time: times.sunset },
        {
            kind: 'prayer',
            id: 'maghrib',
            time: times.maghrib,
            endTime: (0, prayerTimes_js_1.getPrayerEndTime)('maghrib', times),
        },
        { kind: 'nafl', id: 'awwabin', start: times.maghrib, end: times.isha },
        {
            kind: 'prayer',
            id: 'isha',
            time: ishaTime,
            endTime: (0, prayerTimes_js_1.getIshaEarlyEnd)(night),
            ...(isBeforeFajr ? { finalEndTime: nightEnd } : {}),
        },
        { kind: 'nafl', id: 'tahajjud', start: tahajjudStart, end: nightEnd },
    ];
    return entries.sort((a, b) => entryTime(a) - entryTime(b));
}
