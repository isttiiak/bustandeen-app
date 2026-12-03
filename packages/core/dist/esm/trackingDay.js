// The Bustandeen TRACKING DAY — the app's day boundary, by default, is FAJR, not
// midnight (Istiak's spec, 2026-07-18). A new worship day begins at the local
// Fajr time: Isha prayed at 1 AM and tahajjud/suhoor before dawn belong to the
// CLOSING day, matching the rhythm of ibadah.
//
// As of the P7 international-readiness pass (2026-09-10), this boundary is a
// user preference (`dayStartMode`, synced server-side on User like
// hijriOffset — see the website's Settings.tsx) with three options:
//   - 'fajr'     (default) — day starts at local Fajr, as above.
//   - 'midnight' — plain civil-midnight boundary.
//   - 'maghrib'  — the Hijri day: the Islamic day, which starts at Maghrib and is
//                  named after the daylight that follows, so from Maghrib it already
//                  carries the next date (until v5.196.0 it kept the date of the sunset).
//
// This is the COUNTER day (dayModel.ts): zikr, Quran, adhkar, hifz and Noor send it
// as "today". Prayers do not use it since the time audit (2026-11-29): they are stored
// by prayer date, whatever this setting says (the website's utils/salatDay.ts). Nor does fasting: a
// fast is dawn-to-sunset of a fixed calendar date (dayModel.ts fastDate).
//
// Fallback: 'fajr'/'maghrib' need coordinates. Users who haven't set a
// location (localStorage `bustandeen_location`) keep the civil-midnight boundary
// until they do, same as always.
//
// The day is the saved PLACE's day (far-zone fix, 2026-10-12): with Dhaka saved
// and the phone on London time, the day still starts at Fajr in Dhaka and is
// named by Dhaka's calendar (see placeClock.ts).
//
// Moved from the website's frontend/src/utils/trackingDay.ts; the mode is read through the host's storage
// (CoreEnv.kv) under its web key, which prefs sync carries between devices.
import { counterDay } from './dayModel.js';
import { coreEnv } from './env.js';
import { addDaysYmd, placeNoonTs, readSavedPlace } from './placeClock.js';
import { calcPrayerTimes } from './prayerTimes.js';
const DAY_START_MODE_KEY = 'bustandeen_day_start_mode';
const readLocation = readSavedPlace;
export function getDayStartMode() {
    const kv = coreEnv().kv;
    try {
        const v = kv.getItem(DAY_START_MODE_KEY);
        if (v === 'fajr' || v === 'midnight' || v === 'maghrib')
            return v;
    }
    catch {
        // ignore
    }
    return 'fajr';
}
/** Persists the mode locally (mirrors the server value — on the website, App.tsx's
 * sync on sign-in and Settings.tsx's PATCH on change). */
export function setDayStartModeLocal(mode) {
    const kv = coreEnv().kv;
    try {
        kv.setItem(DAY_START_MODE_KEY, mode);
    }
    catch {
        // ignore
    }
}
/** Local Fajr time for the civil date of `date`, or null without a location. */
export function getFajrTime(date = new Date()) {
    const loc = readLocation();
    if (!loc)
        return null;
    try {
        return calcPrayerTimes(loc.latitude, loc.longitude, date).fajr;
    }
    catch {
        return null;
    }
}
/** Local Maghrib time for the civil date of `date`, or null without a location. */
export function getMaghribTime(date = new Date()) {
    const loc = readLocation();
    if (!loc)
        return null;
    try {
        return calcPrayerTimes(loc.latitude, loc.longitude, date).maghrib;
    }
    catch {
        return null;
    }
}
/**
 * The current tracking day as YYYY-MM-DD, per the user's dayStartMode:
 * - 'midnight' → the calendar date at the saved place.
 * - 'fajr'     → the place's day of the latest Fajr that has begun: before
 *                today's Fajr it is still yesterday's tracking day.
 * - 'maghrib'  → the Islamic day: from Maghrib the next date.
 * Without a saved location there is no place: the phone's civil date.
 */
export function getTrackingDay(now = new Date()) {
    return counterDay(getDayStartMode(), now);
}
/**
 * A timestamp safely INSIDE the current tracking day for server-side day
 * bucketing (12:00 of the tracking day on the saved place's clock). Zikr
 * flushes anchor increments with this so a 1 AM tap lands in the closing
 * day's bucket, not the next civil day's.
 */
export function getTrackingDayMiddayTs(now = new Date()) {
    return placeNoonTs(getTrackingDay(now));
}
/** The tracking day `daysBack` days before the current one (0 = today). */
export function getTrackingDayDaysBack(daysBack, now = new Date()) {
    return addDaysYmd(getTrackingDay(now), -daysBack);
}
/**
 * Midday of the tracking day `daysBack` days before the current one (0 =
 * today). "Log missed counts" anchors backfills here AND labels them from it:
 * deriving the label from the civil date showed the wrong day whenever the two
 * differ (before Fajr, or from Maghrib in 'maghrib' mode).
 */
export function getTrackingDayMiddayTsDaysBack(daysBack, now = new Date()) {
    return placeNoonTs(getTrackingDayDaysBack(daysBack, now));
}
export function isNewTrackingDay(lastDateString) {
    return getTrackingDay() !== lastDateString;
}
