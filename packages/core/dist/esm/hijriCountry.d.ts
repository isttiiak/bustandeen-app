/** ISO code for an English country name from the profile (e.g. "Bangladesh"
 * → "BD"), built once from the engine's own region names (Intl). */
export declare function countryCodeFromName(name: string | undefined | null): string | null;
/** The country whose moon-sighting records apply on Automatic: the profile
 * country, else the saved place's (its zone), else the phone's zone. The place
 * comes before the phone so a far-zone guest (London phone, Dhaka saved)
 * follows Bangladesh's committee, like the rest of the app (v5.159.5). */
export declare function autoHijriCountry(profileCountry: string | undefined | null): string | null;
