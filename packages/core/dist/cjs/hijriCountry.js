"use strict";
// The country whose moon-sighting records apply when the Hijri date is on
// Automatic (T4.1). On-device: nothing about the user is sent. Moved from the
// website's frontend/src/utils/hijriCountry.ts in core 0.10.0, rule unchanged.
Object.defineProperty(exports, "__esModule", { value: true });
exports.countryCodeFromName = countryCodeFromName;
exports.autoHijriCountry = autoHijriCountry;
const prayerSettings_js_1 = require("./prayerSettings.js");
let nameToCode = null;
/** ISO code for an English country name from the profile (e.g. "Bangladesh"
 * → "BD"), built once from the engine's own region names (Intl). */
function countryCodeFromName(name) {
    if (!name)
        return null;
    if (!nameToCode) {
        nameToCode = new Map();
        try {
            const names = new Intl.DisplayNames(['en'], { type: 'region' });
            const A = 65;
            for (let i = 0; i < 26; i++) {
                for (let j = 0; j < 26; j++) {
                    const code = String.fromCharCode(A + i, A + j);
                    const n = names.of(code);
                    if (n && n !== code)
                        nameToCode.set(n.toLowerCase(), code);
                }
            }
        }
        catch {
            // No Intl.DisplayNames: the time zone fallback still works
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
