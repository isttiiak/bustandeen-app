// What our server says about app versions (`GET /api/app/config`, contract WEB-06), read leniently: this code stays on
// phones for years, so anything missing or odd means "nothing to say", never a locked app.

/** The only address the app opens for an update, whatever the server sends. */
export const STORE_URL = 'https://play.google.com/store/apps/details?id=com.bustandeen.app';

const MAX_MESSAGE = 300;

export interface AppConfig {
  /** Builds below this one can no longer be used; 0 = no such limit. */
  minBuild: number;
  /** The newest build in the store; 0 = unknown. */
  latestBuild: number;
  /** For showing only, '' when unknown. Build numbers are compared, never this text. */
  latestVersion: string;
  maintenance: boolean;
  /** Our words about the maintenance; '' = the app's own text. */
  message: { en: string; bn: string };
}

const object = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
const build = (v: unknown): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0;
const words = (v: unknown): string =>
  typeof v === 'string' ? v.trim().slice(0, MAX_MESSAGE).trim() : '';

/** Null when the answer says nothing about Android (there is no iOS app yet). */
export function parseConfig(answer: unknown): AppConfig | null {
  const raw = object(answer).android;
  if (typeof raw !== 'object' || raw === null) return null;
  const a = object(raw);
  const version = words(a.latestVersion);
  const message = object(a.message);
  return {
    minBuild: build(a.minBuild),
    latestBuild: build(a.latestBuild),
    latestVersion: /^\d[\w.-]{0,19}$/.test(version) ? version : '',
    maintenance: a.maintenance === true,
    message: { en: words(message.en), bn: words(message.bn) },
  };
}

/** Too old to be used. Not when the store has no build that would be new enough: nobody could get in again. */
export const isTooOld = (c: AppConfig, installed: number): boolean =>
  installed > 0 && installed < c.minBuild && c.minBuild <= c.latestBuild;

export const hasNewer = (c: AppConfig, installed: number): boolean =>
  installed > 0 && installed < c.latestBuild;

/** The build the check compares. A development build has none of its own (0: never asked to update), unless one is
 *  given to try the screens. */
export function checkedBuild(dev: boolean, installed: number, pretend: string | undefined): number {
  return dev ? build(Number(pretend)) : installed;
}
