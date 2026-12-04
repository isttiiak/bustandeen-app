export { configureCore } from './env.js';
export type { CoreEnv, KeyValueStore, ZoneLookup } from './env.js';
export { COUNTRY_PRAYER_DEFAULTS, COUNTRY_TIME_ADJUSTMENTS, FALLBACK_PRAYER_DEFAULTS, applyTimeAdjustments, countryFromTimeZone, countryName, countryTimeAdjustments, deviceCountry, prayerDefaultsForCountry, sehriEnd, } from './countryDefaults.js';
export type { AsrSchool, CalcMethodId, PrayerDefaults, TimeAdjustments, } from './countryDefaults.js';
export { ASR_MADHABS, CALC_METHODS, DEFAULT_ASR_MADHAB, DEFAULT_CALC_METHOD, acceptPrayerDefaultsSuggestion, countryAt, dismissPrayerDefaultsSuggestion, getAsrMadhab, getCalcMethod, getPrayerDefaultsSuggestion, migratePrayerDefaultsOnce, regionCountry, regionPrayerDefaults, setAsrMadhab, setCalcMethod, } from './prayerSettings.js';
export type { AsrMadhab, CalculationMethodId, PrayerDefaultsSuggestion } from './prayerSettings.js';
export { PRAYER_META, asrBySchool, calcPrayerTimes, calcPrayerTimesForDay, formatTime, getCurrentAndNextPrayer, getCurrentNaflWindow, getForbiddenWindows, getIshaPhase, getIstiwaStart, getMandatoryWidget, getNight, getPrayerEndTime, translateSalatName, } from './prayerTimes.js';
export type { ForbiddenWindow, IshaPhase, MandatoryWidgetData, NaflWindow, Night, PrayerInfo, PrayerKey, PrayerTimesResult, } from './prayerTimes.js';
export { counterDay, counterDayRange, fastDate, getIslamicDay, nightDate, openPrayerDate, prayerDate, } from './dayModel.js';
export type { DayStartMode } from './dayModel.js';
export { getDayStartMode, getFajrTime, getMaghribTime, getTrackingDay, getTrackingDayDaysBack, getTrackingDayMiddayTs, getTrackingDayMiddayTsDaysBack, isNewTrackingDay, setDayStartModeLocal, } from './trackingDay.js';
export { dayTimeline } from './dayTimeline.js';
export type { DayTimelineEntry, DayTimelineEvent, DayTimelineEventId, DayTimelineForbidden, DayTimelineForbiddenId, DayTimelineId, DayTimelineNafl, DayTimelineNaflId, DayTimelinePrayer, DayTimelinePrayerId, } from './dayTimeline.js';
export { calcQiblaBearing } from './qibla.js';
export { addDaysYmd, deviceYmd, deviceZone, dismissZoneMismatch, foreignPlaceZone, loadZoneLookup, placeClockOffsetMin, placeMidnight, placeNoonTs, placeOffsetMin, placeShortName, placeToday, placeYmd, placeZone, readSavedPlace, resetZoneLookupForTests, weekdayOfYmd, ymdNoon, zoneMismatch, zoneOffsetMin, } from './placeClock.js';
export type { SavedPlace } from './placeClock.js';
export { getUserTimezoneOffset } from './timezone.js';
/** Core's own version (package.json), not the website's. */
export declare const CORE_VERSION = "0.9.0";
