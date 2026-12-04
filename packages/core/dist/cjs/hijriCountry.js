"use strict";
// The country whose moon-sighting records apply when the Hijri date is on
// Automatic (T4.1). On-device: nothing about the user is sent. Moved from the
// website's frontend/src/utils/hijriCountry.ts in core 0.10.0.
//
// Since 0.11.0 the name-to-code map is a static table, not the engine's region
// names (Intl.DisplayNames): Hermes has none, so the app mapped no name at all,
// and Node named the reserved code UK "United Kingdom" over GB. Records use ISO
// 3166-1 codes (the admin form asks for "ISO, e.g. BD"), so the UK is GB, as
// the zone fallback already said.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROFILE_COUNTRY_CODES = void 0;
exports.countryCodeFromName = countryCodeFromName;
exports.autoHijriCountry = autoHijriCountry;
const prayerSettings_js_1 = require("./prayerSettings.js");
/** The profile's country list (the website's Country select, the only place a
 * user picks one), English name → ISO 3166-1 alpha-2 code. The website builds
 * its select and flags from this table, so a name it saves always maps. */
exports.PROFILE_COUNTRY_CODES = {
    Afghanistan: 'AF',
    Algeria: 'DZ',
    Australia: 'AU',
    Azerbaijan: 'AZ',
    Bangladesh: 'BD',
    Belgium: 'BE',
    'Bosnia and Herzegovina': 'BA',
    Brazil: 'BR',
    Brunei: 'BN',
    Canada: 'CA',
    China: 'CN',
    Egypt: 'EG',
    France: 'FR',
    Germany: 'DE',
    Ghana: 'GH',
    India: 'IN',
    Indonesia: 'ID',
    Iran: 'IR',
    Iraq: 'IQ',
    Jordan: 'JO',
    Kazakhstan: 'KZ',
    Kenya: 'KE',
    Kuwait: 'KW',
    Kyrgyzstan: 'KG',
    Lebanon: 'LB',
    Libya: 'LY',
    Malaysia: 'MY',
    Maldives: 'MV',
    Mali: 'ML',
    Mauritania: 'MR',
    Morocco: 'MA',
    Netherlands: 'NL',
    Niger: 'NE',
    Nigeria: 'NG',
    Oman: 'OM',
    Pakistan: 'PK',
    Palestine: 'PS',
    Philippines: 'PH',
    Qatar: 'QA',
    Russia: 'RU',
    'Saudi Arabia': 'SA',
    Senegal: 'SN',
    'Sierra Leone': 'SL',
    Somalia: 'SO',
    'South Africa': 'ZA',
    Spain: 'ES',
    Sudan: 'SD',
    Syria: 'SY',
    Tajikistan: 'TJ',
    Tanzania: 'TZ',
    Tunisia: 'TN',
    Turkey: 'TR',
    Turkmenistan: 'TM',
    Uganda: 'UG',
    'United Arab Emirates': 'AE',
    'United Kingdom': 'GB',
    'United States': 'US',
    Uzbekistan: 'UZ',
    Yemen: 'YE',
};
/** Other spellings of the same countries a profile can hold without the select:
 * the website pre-fills an empty profile from the saved place's name ("City,
 * Country"), whose country is the browser's English region name. Those differ
 * from the list for three of its countries. */
const OTHER_NAMES = {
    'Bosnia & Herzegovina': 'BA',
    'Palestinian Territories': 'PS',
    Türkiye: 'TR',
};
let nameToCode = null;
/** ISO code for an English country name from the profile (e.g. "Bangladesh" →
 * "BD"), case and space insensitive; null for a name outside the table. The
 * same answer on every engine: no Intl. */
function countryCodeFromName(name) {
    if (!name)
        return null;
    if (!nameToCode) {
        nameToCode = new Map();
        for (const table of [exports.PROFILE_COUNTRY_CODES, OTHER_NAMES]) {
            for (const [n, code] of Object.entries(table))
                nameToCode.set(n.toLowerCase(), code);
        }
    }
    return nameToCode.get(name.trim().toLowerCase()) ?? null;
}
/** The country whose moon-sighting records apply on Automatic: the profile
 * country, else the saved place's (its zone), else the phone's zone. The place
 * comes before the phone so a far-zone guest (London phone, Dhaka saved)
 * follows Bangladesh's committee, like the rest of the app (v5.159.5). */
function autoHijriCountry(profileCountry) {
    return countryCodeFromName(profileCountry) ?? (0, prayerSettings_js_1.regionCountry)();
}
