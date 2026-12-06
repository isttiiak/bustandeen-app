// Pure helpers for the Qibla compass (F-22). The bearing itself is core's `calcQiblaBearing`; nothing here
// works out a direction to the Kaaba. A heading is degrees clockwise from north, as the phone reports it.

/** What `expo-location`'s heading watch sends: `trueHeading` is -1 until the phone knows its declination. */
export interface HeadingReading {
  trueHeading: number;
  magHeading: number;
  /** 0-3 on both platforms (expo-location normalises iOS degrees to Android's sensor status). */
  accuracy: number;
}

/** The phone's heading to use: true north when the phone has it, else magnetic; null for no usable value. */
export function headingOf(r: HeadingReading): number | null {
  const pick = Number.isFinite(r.trueHeading) && r.trueHeading >= 0 ? r.trueHeading : r.magHeading;
  if (!Number.isFinite(pick) || pick < 0) return null;
  return pick % 360;
}

export type AccuracyLevel = 'low' | 'medium' | 'high';

/** 3 high, 2 medium, 0-1 low (Android SENSOR_STATUS_*; iOS: 3 is within 20 degrees, 2 within 35). */
export function accuracyLevel(accuracy: number): AccuracyLevel {
  if (accuracy >= 3) return 'high';
  if (accuracy === 2) return 'medium';
  return 'low';
}

/**
 * The website's unwrapping (`QiblaCompass.tsx`): the dial angle keeps counting past 360 so it always turns the
 * short way (359 -> 1 is +2, not -358). `prev` is null for the first reading.
 */
export function unwrap(prev: { raw: number; unwrapped: number } | null, raw: number) {
  if (!prev) return { raw, unwrapped: raw };
  let delta = raw - prev.raw;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return { raw, unwrapped: prev.unwrapped + delta };
}

/** Degrees to turn to face the Qibla: positive = turn right (clockwise), in -180..180. */
export function turnToQibla(bearing: number, heading: number): number {
  const d = ((((bearing - heading) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

/** Within this many degrees the phone faces the Qibla. */
export const ALIGNED_DEG = 5;
/** Once aligned, it stays aligned until this far off, so the haptic does not buzz on sensor jitter. */
export const RELEASE_DEG = 10;

/** The aligned state with hysteresis: enter within ALIGNED_DEG, leave beyond RELEASE_DEG. */
export function nextAligned(wasAligned: boolean, turn: number): boolean {
  const off = Math.abs(turn);
  return wasAligned ? off <= RELEASE_DEG : off <= ALIGNED_DEG;
}
