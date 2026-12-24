"use strict";
// The Bangladesh national calendar (Bangabda), as revised by Bangla Academy in 2019: 1 Boishakh is always 14 April;
// Boishakh to Ashwin have 31 days, Kartik to Magh 30, Falgun 29 (30 when that February is a Gregorian leap year),
// Chaitra 30. Sources (checked 2026-10-15): Wikipedia "Bangladeshi national calendar"; Dhaka Tribune, "Ashshin in 31
// days in revised Bangla calendar" (16 Oct 2019). West Bengal's calendar can differ by a day; it is not this one.
//
// Moved from the website's frontend/src/utils/bengaliCalendar.ts in core 0.14.0, rule unchanged
// (fixtures/calendar.json, `bengali`). Month names and Bangla digits stay with each client.
Object.defineProperty(exports, "__esModule", { value: true });
exports.bengaliDate = bengaliDate;
exports.bengaliMonthLength = bengaliMonthLength;
const DAY = 86400000;
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** Days in a Bengali month; `gregorianStartYear` is the year of its 14 April. */
function monthLengths(gregorianStartYear) {
    const falgun = isLeap(gregorianStartYear + 1) ? 30 : 29;
    return [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgun, 30];
}
/** The Bengali date of a civil day (YYYY-MM-DD). */
function bengaliDate(ymd) {
    const [y = 1970, m = 1, d = 1] = ymd.split('-').map(Number);
    const t = Date.UTC(y, m - 1, d);
    const startYear = t >= Date.UTC(y, 3, 14) ? y : y - 1;
    let rest = Math.round((t - Date.UTC(startYear, 3, 14)) / DAY);
    const lengths = monthLengths(startYear);
    let month = 0;
    while (rest >= lengths[month])
        rest -= lengths[month++];
    return { year: startYear - 593, month: month + 1, day: rest + 1 };
}
/** Days in a Bengali month (29 to 31). */
function bengaliMonthLength(year, month) {
    return monthLengths(year + 593)[month - 1];
}
