/** The profile's country list (the website's Country select, the only place a
 * user picks one), English name → ISO 3166-1 alpha-2 code. The website builds
 * its select and flags from this table, so a name it saves always maps. */
export declare const PROFILE_COUNTRY_CODES: Readonly<Record<string, string>>;
/** ISO code for an English country name from the profile (e.g. "Bangladesh" →
 * "BD"), case and space insensitive; null for a name outside the table. The
 * same answer on every engine: no Intl. */
export declare function countryCodeFromName(name: string | undefined | null): string | null;
/** The country whose moon-sighting records apply on Automatic: the profile
 * country, else the saved place's (its zone), else the phone's zone. The place
 * comes before the phone so a far-zone guest (London phone, Dhaka saved)
 * follows Bangladesh's committee, like the rest of the app (v5.159.5). */
export declare function autoHijriCountry(profileCountry: string | undefined | null): string | null;
