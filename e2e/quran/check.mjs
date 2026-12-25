// What the local server holds for the TEST account, asked as the app asks (the website shows the same answers).
//   EMAIL=… PASSWORD=… node e2e/quran/check.mjs before|after        This computer only, never the live server.
import assert from 'node:assert/strict';

const API = 'http://localhost:5021/api';
const AUTH =
  'http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local';
const email = process.env.EMAIL;
const password = process.env.PASSWORD;
const { idToken } = await (
  await fetch(AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
).json();
const day = process.env.DAY ?? new Date().toLocaleDateString('en-CA');
const q = `today=${day}&timezoneOffset=${new Date().getTimezoneOffset()}`;
const get = async (path) => {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${idToken}` } });
  assert.equal(res.status, 200, path);
  return res.json();
};
const [s, n, h] = await Promise.all([
  get(`/quran/summary?${q}`),
  get('/quran/notes'),
  get(`/hifz/summary?${q}`),
]);
const seen = {
  goal: s.profile.dailyGoalAyat,
  khatam: s.profile.currentAyah,
  today: s.todayAyat,
  tracks: { khatam: s.todayByTrack.khatam, read: s.todayByTrack.read },
  met: s.goalMet,
  streak: s.streak,
  saved: s.bookmarks.map((b) => `${b.surah}:${b.ayah}`),
  notes: n.notes.map((x) => `${x.surah}:${x.ayah} ${x.text}`),
  hifz: { total: h.totals.total, today: h.today.newCount },
};
process.stdout.write(`${JSON.stringify(seen)}\n`);
const online = { goal: 5, khatam: 3, today: 3, tracks: { khatam: 3, read: 0 }, met: false };
const want =
  process.argv[2] === 'after'
    ? {
        ...online,
        today: 7,
        tracks: { khatam: 3, read: 4 },
        met: true,
        saved: ['112:1'],
        notes: ['112:1 A test note'],
        hifz: { total: 1, today: 1 },
      }
    : { ...online, saved: [], notes: [], hifz: { total: 0, today: 0 } };
assert.deepEqual({ ...seen, streak: undefined }, { ...want, streak: undefined });
