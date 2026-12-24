// A calendar's months: the days of a Gregorian, Hijri or Bengali month with all three dates for each day. Pure: the
// Hijri inputs (own offset, country, moon-sighting records) are passed in, read once per render, not per cell.
//
// Days are civil dates (YYYY-MM-DD) and each shows its daytime Hijri date: a Hijri date begins at the previous
// Maghrib, which the screens say.
//
// Moved from the website's frontend/src/utils/calendarMonth.ts in core 0.14.0, rule unchanged (fixtures/calendar.json,
// `cases` and `months`).
import { bengaliDate } from './bengaliCalendar.js';
import { addDays, resolveHijriDay, } from './hijriOffset.js';
/** One resolver per set of inputs; it remembers each day it built. */
export function calendarDays(inputs) {
    const cache = new Map();
    return (ymd) => {
        const hit = cache.get(ymd);
        if (hit)
            return hit;
        const src = resolveHijriDay({ ...inputs, day: ymd });
        const day = {
            ymd,
            weekday: new Date(`${ymd}T12:00:00Z`).getUTCDay(),
            hijri: src.hijri,
            hijriSource: src.source,
            record: src.record,
            certain: src.certain,
            bengali: bengaliDate(ymd),
        };
        cache.set(ymd, day);
        return day;
    };
}
/** The month a day belongs to in a calendar, as a comparable key. */
function monthKey(day, kind) {
    if (kind === 'greg')
        return day.ymd.slice(0, 7);
    if (kind === 'hijri')
        return `${day.hijri.year}-${day.hijri.month}`;
    return `${day.bengali.year}-${day.bengali.month}`;
}
/** Every day of the month that `anchor` falls in, first to last. */
export function monthDays(anchor, kind, day) {
    const key = monthKey(day(anchor), kind);
    let first = anchor;
    // A month has at most 31 days; the bound guards against bad input.
    for (let i = 0; i < 31 && monthKey(day(addDays(first, -1)), kind) === key; i++) {
        first = addDays(first, -1);
    }
    const out = [];
    for (let d = first, i = 0; i < 31 && monthKey(day(d), kind) === key; d = addDays(d, 1), i++) {
        out.push(day(d));
    }
    return out;
}
/** The first day of the month before (-1) or after (+1) the one `anchor` is in. */
export function stepMonth(anchor, kind, step, day) {
    const days = monthDays(anchor, kind, day);
    const edge = step === 1 ? addDays(days[days.length - 1].ymd, 1) : addDays(days[0].ymd, -1);
    return monthDays(edge, kind, day)[0].ymd;
}
/** Weekdays in grid order for a week starting on `weekStart` (0 = Sunday). */
export function weekdayOrder(weekStart) {
    return [0, 1, 2, 3, 4, 5, 6].map((i) => (i + weekStart) % 7);
}
/** Empty cells before the 1st in a grid whose week starts on `weekStart`. */
export function leadingBlanks(firstWeekday, weekStart) {
    return (firstWeekday - weekStart + 7) % 7;
}
/**
 * The years the calendar shows and downloads: last year, this year and next
 * year (Istiak, 2026-10-15). Further out, Hijri dates are only Umm al-Qura
 * estimates and no holiday list exists yet.
 */
export function calendarWindow(today) {
    const y = Number(today.slice(0, 4));
    return { from: `${y - 1}-01-01`, to: `${y + 1}-12-31` };
}
/** Whether a month overlaps the window (a Hijri month at the edge still counts). */
export function monthInWindow(days, w) {
    if (!days.length)
        return false;
    return days[0].ymd <= w.to && days[days.length - 1].ymd >= w.from;
}
