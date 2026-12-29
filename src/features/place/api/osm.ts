// OpenStreetMap's Nominatim, only when the person chose it for place names (D32, the website's
// `utils/geocode.ts`). Coordinates are rounded to two decimals (about 1 km) before they leave the phone; a
// search sends only the typed text. Never called for prayer times, never logged (rule 6).

import { clientName } from '@/platform/appInfo';

const HOST = 'https://nominatim.openstreetmap.org';

/** Two decimals ≈ 1 km: enough to name the town, not to find a house. */
export const roundForOsm = (n: number): number => Math.round(n * 100) / 100;

// Nominatim's usage policy asks for an identifying User-Agent; this one names the app only (doc 05 section 7).
const headers = (): Record<string, string> => ({
  Accept: 'application/json',
  'User-Agent': clientName(),
});

/** A name from an outside server, kept short before it is stored and shown. */
const MAX_NAME = 100;
const cap = (name: string) => name.slice(0, MAX_NAME);

const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** The saved name is always the English one (`logic/placeLabel.ts`). Without this the answer comes in the place's own
 *  language: "ঢাকা, বাংলাদেশ" while the app is in English. */
const ENGLISH = 'accept-language=en';

/** "City, Country" for a fix, or null. Never throws. */
export async function osmReverse(lat: number, lon: number): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(
        `${HOST}/reverse?lat=${roundForOsm(lat)}&lon=${roundForOsm(lon)}&format=json&zoom=10&${ENGLISH}`,
        { headers: headers() }
      );
      if (!r.ok) throw new Error('osm');
      const d = (await r.json()) as {
        address?: { city?: string; town?: string; village?: string; country?: string };
      };
      const city = d.address?.city ?? d.address?.town ?? d.address?.village;
      const country = d.address?.country;
      if (city || country) return cap([city, country].filter(Boolean).join(', '));
      return null;
    } catch {
      // Nominatim occasionally rate-limits or blips: retry once, as the website does.
      if (attempt === 0) await wait(800);
    }
  }
  return null;
}

/** City search by name (max 5). Throws on a network failure, so the picker can say so. */
export async function osmSearch(
  query: string
): Promise<{ latitude: number; longitude: number; name: string }[]> {
  let r: Response;
  try {
    r = await fetch(
      `${HOST}/search?q=${encodeURIComponent(query)}&format=json&limit=5&${ENGLISH}`,
      {
        headers: headers(),
      }
    );
  } catch {
    // A plain error: the request's URL (the typed place) never reaches an error report.
    throw new Error('osm search failed');
  }
  if (!r.ok) throw new Error('osm search failed');
  const results = (await r.json()) as { lat: string; lon: string; display_name: string }[];
  return results
    .map((s) => ({
      latitude: parseFloat(s.lat),
      longitude: parseFloat(s.lon),
      name: cap(s.display_name.split(',').slice(0, 2).join(',').trim()),
    }))
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
}
