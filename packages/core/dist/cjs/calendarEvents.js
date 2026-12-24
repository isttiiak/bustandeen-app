"use strict";
// What happens on a calendar day: Islamic days, government holidays and national days, in that priority order (a day
// box shows the first ones, a month's list shows them all). Pure: the country's holiday lists and national days are
// passed in, because they are curated content that stays with each client, and so do all names; an Islamic day is its id.
//
// Moved from the website's frontend/src/utils/calendarEvents.ts in core 0.14.0, rule unchanged
// (fixtures/calendar.json, `events`).
Object.defineProperty(exports, "__esModule", { value: true });
exports.dayEvents = dayEvents;
exports.upcomingEvents = upcomingEvents;
const specialDays_js_1 = require("./specialDays.js");
// Fridays and Monday/Thursday fasts are weekly: as events they would mark most days, so they are left out unless
// asked for (CalendarEventFilters.fridays / monThu).
const shown = (id, f) => id === 'friday'
    ? !!f.fridays
    : id === 'fast_mon_thu'
        ? !!f.monThu
        : id === 'ayyam_al_bid'
            ? f.whiteDays !== false
            : true;
/**
 * A day's events, Islamic first (yearly days before the ones that come every
 * month or week), then government holidays, then national days. `local` is the
 * country's curated days; null without a country or when it has none.
 */
function dayEvents(day, filters, local) {
    const out = [];
    if (filters.islamic) {
        const ids = (0, specialDays_js_1.specialDayIds)(day.hijri, day.weekday).filter((id) => shown(id, filters));
        const yearly = ids.filter((id) => !specialDays_js_1.RECURRING_SPECIAL_DAYS.has(id));
        for (const id of [...yearly, ...ids.filter((id) => specialDays_js_1.RECURRING_SPECIAL_DAYS.has(id)).reverse()]) {
            out.push({
                type: 'islamic',
                id,
                night: specialDays_js_1.NIGHT_SPECIAL_DAYS.has(id),
                recurring: specialDays_js_1.RECURRING_SPECIAL_DAYS.has(id),
            });
        }
    }
    if (local && filters.holidays) {
        const year = local.holidays.find((y) => y.year === Number(day.ymd.slice(0, 4)));
        for (const holiday of year?.holidays ?? []) {
            if (holiday.date === day.ymd)
                out.push({ type: 'holiday', holiday });
        }
    }
    if (local && filters.national) {
        const md = day.ymd.slice(5);
        for (const nd of local.national)
            if (nd.monthDay === md)
                out.push({ type: 'national', day: nd });
    }
    return out;
}
/**
 * Events in the `days` given (e.g. the next 30), without the ones that come
 * every week or month (Ayyam al-Bid); the first ten days of Dhul Hijjah count
 * once, on the 1st.
 */
function upcomingEvents(days, filters, local) {
    const out = [];
    for (const day of days) {
        for (const event of dayEvents(day, filters, local)) {
            if (event.type === 'islamic' && event.recurring)
                continue;
            if (event.type === 'islamic' && event.id === 'dhul_hijjah_first10' && day.hijri.day !== 1) {
                continue;
            }
            out.push({ day, event });
        }
    }
    return out;
}
