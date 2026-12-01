import { counterDay } from '@/lib/days';

export { addDays } from '@/lib/days';

/** The day a zikr tap belongs to: the counter day. All zikr code reads the day through this file only. */
export const zikrToday = (now: Date = new Date()): string => counterDay(now);
