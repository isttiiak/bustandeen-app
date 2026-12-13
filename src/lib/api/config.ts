// Where the API lives. `EXPO_PUBLIC_API_URL` comes from the production profile in `eas.json` (the public address),
// from the EAS environment of the other profiles, or from an untracked `.env.local`: the staging address is never in
// a tracked file. There is no default: a build without it makes no calls at all.

const PRODUCTION_HOST = /(^|\.)bustandeen\.com$/;

/**
 * The base URL without a trailing slash, or null when this build may not use it:
 * - a development build never talks to production (CLAUDE.md rule 9, D10);
 * - a release build never uses plain HTTP.
 */
export function resolveBaseUrl(raw: string | undefined, dev: boolean): string | null {
  const value = raw?.trim().replace(/\/+$/, '');
  if (!value) return null;
  const m = /^(https?):\/\/([^/:?#@\s]+)(:\d+)?(\/[^?#\s]*)?$/i.exec(value);
  if (!m) return null;
  const scheme = m[1]!.toLowerCase();
  const host = m[2]!.toLowerCase();
  if (dev && PRODUCTION_HOST.test(host)) return null;
  if (!dev && scheme !== 'https') return null;
  return value;
}
