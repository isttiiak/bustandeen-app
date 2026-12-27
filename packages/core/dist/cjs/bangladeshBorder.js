"use strict";
// The zone of a place near the border of Bangladesh (WEB-12, 2026-12-27).
//
// The host's zone map is coarse: it gave Asia/Kolkata or Asia/Yangon up to 59 km inside Bangladesh (Kurigram,
// Khagrachhari, Rangamati), and Asia/Dhaka in parts of India and Myanmar. The times were then shown on the
// neighbour's clock, 30 minutes off, with the neighbour's rules. An outline of Bangladesh decides instead, on the
// device. Every other zone, and every place away from this border, keeps the map's answer.
//
// Close to the line the phone's own zone decides, when it is one of the two countries': the outline and a GPS fix
// are only good to a few hundred metres, and the clock shown is then the one the person reads. The phone decides the
// clock only: Bangladesh's minutes of care for suhoor and iftar stay on there, on both sides (`nearBangladeshBorder`).
Object.defineProperty(exports, "__esModule", { value: true });
exports.nearBangladeshBorder = nearBangladeshBorder;
exports.correctBorderZone = correctBorderZone;
const bangladeshBorder_generated_js_1 = require("./bangladeshBorder.generated.js");
const BANGLADESH = 'Asia/Dhaka';
const INDIA = 'Asia/Kolkata';
const MYANMAR = 'Asia/Yangon';
/** The old names some phones still give these zones. */
const OLD_NAMES = {
    'Asia/Dacca': BANGLADESH,
    'Asia/Calcutta': INDIA,
    'Asia/Rangoon': MYANMAR,
};
/** How close to the line the phone decides. The outline is within about 0.3 km of the border it was made from. */
const PHONE_DECIDES_KM = 0.5;
const KM_PER_DEGREE = 111.195;
// The rings are in thousandths of a degree. One scale for east-west is right to 2% over the whole country.
const KM_Y = KM_PER_DEGREE / 1000;
const KM_X = KM_Y * Math.cos((23.8 * Math.PI) / 180);
/** [x, y, x, y, ...] per ring, in thousandths of a degree. */
let rings = null;
function outline() {
    rings ?? (rings = bangladeshBorder_generated_js_1.BANGLADESH_RINGS.map((ring) => {
        const points = [];
        let x = 0;
        let y = 0;
        for (const step of ring.split(' ')) {
            const [dx, dy] = step.split(',').map(Number);
            x += dx;
            y += dy;
            points.push(x, y);
        }
        return points;
    }));
    return rings;
}
function sideOf(lat, lng) {
    const px = lng * 1000;
    const py = lat * 1000;
    let inside = false;
    let close = false;
    for (const ring of outline()) {
        let x1 = ring[ring.length - 2];
        let y1 = ring[ring.length - 1];
        for (let i = 0; i < ring.length; i += 2) {
            const x2 = ring[i];
            const y2 = ring[i + 1];
            if (y1 > py !== y2 > py && px < x1 + ((py - y1) * (x2 - x1)) / (y2 - y1))
                inside = !inside;
            if (!close) {
                const ax = (px - x1) * KM_X;
                const ay = (py - y1) * KM_Y;
                const bx = (x2 - x1) * KM_X;
                const by = (y2 - y1) * KM_Y;
                const length2 = bx * bx + by * by;
                const t = length2 ? Math.max(0, Math.min(1, (ax * bx + ay * by) / length2)) : 0;
                close = Math.hypot(ax - t * bx, ay - t * by) <= PHONE_DECIDES_KM;
            }
            x1 = x2;
            y1 = y2;
        }
    }
    return { inside, close };
}
// The screens ask for the same place many times a second.
let last = null;
/** Null away from Bangladesh: further than the outline and the map's error reach (at most 26.7 km outside). */
function sideAt(lat, lng) {
    if (!(lat > 20.2 && lat < 26.9 && lng > 87.8 && lng < 93))
        return null;
    if (last?.lat !== lat || last.lng !== lng)
        last = { lat, lng, side: sideOf(lat, lng) };
    return last.side;
}
/** Whether a place is so close to the border that its side is not certain, and the phone decides the clock. */
function nearBangladeshBorder(lat, lng) {
    return sideAt(lat, lng)?.close ?? false;
}
/** The country just outside the outline, for a place the map wrongly gives to Bangladesh. Null at sea. */
function neighbourAt(lat, lng) {
    if (lat < 21.45 && lng > 89.05 && lng < 92.15)
        return null;
    if (lng < 92.2)
        return INDIA;
    // India and Myanmar meet Bangladesh near 21.99 N; from there their border climbs to 22.15 N and falls again.
    const line = lng < 92.65 ? 21.99 : Math.min(22.02 + (lng - 92.65) * 2.6, 22.155 - (lng - 92.7) * 0.5);
    return lat < line ? MYANMAR : INDIA;
}
/**
 * The map's `zone` for a place, corrected near the border of Bangladesh. `phoneZone` is asked only close to the
 * line. A zone other than Bangladesh's, India's or Myanmar's is returned as it is.
 */
function correctBorderZone(zone, lat, lng, phoneZone) {
    if (zone !== BANGLADESH && zone !== INDIA && zone !== MYANMAR)
        return zone;
    const side = sideAt(lat, lng);
    if (!side)
        return zone;
    const { inside, close } = side;
    const neighbour = zone === BANGLADESH ? neighbourAt(lat, lng) : zone;
    if (close) {
        const phone = phoneZone();
        const named = OLD_NAMES[phone] ?? phone;
        if (named === BANGLADESH || named === neighbour)
            return named;
    }
    return inside ? BANGLADESH : (neighbour ?? zone);
}
