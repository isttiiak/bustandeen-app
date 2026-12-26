// Made-up tafsir and transliteration on this computer, in the shape our server answers with (tasks/P6-13-server-contract.md):
// Quran Foundation's texts may not be kept in this repository. Every sentence has a number, so a lost or moved one is seen.
//   [API=http://localhost:5021] node e2e/local-texts.mjs      (port 5031)
// Everything else goes on to API, when it is given (`local-auth.mjs` or `local-api.mjs`). The app: Metro with
// EXPO_PUBLIC_API_URL=http://10.0.2.2:5031/api
// Surah 1: the long text without paragraphs (edition 164). 18:1 to 18:5 share one text. Edition 817 has no text for surah 2.
// Surah 114: the server does not answer (503). POST /down and /up: nothing answers, as without a connection. POST /slow: the
// transliteration takes six seconds, until /up.
import { createServer, request } from 'node:http';

const EDITIONS = [
  [169, 'Sample Tafsir One (Abridged)', 'Sample Author', 'en'],
  [168, 'Sample Tafsir Two', 'Second Sample Author', 'en'],
  [817, 'Sample Tafsir Three', 'Third Sample Author', 'en'],
  [164, 'নমুনা তাফসীর এক', 'Sample Publication', 'bn'],
  [165, 'নমুনা তাফসীর দুই', 'Sample Foundation', 'bn'],
  [166, 'নমুনা তাফসীর তিন', 'Sample Printing Complex', 'bn'],
].map(([id, name, author, language]) => ({ id, name, author, language }));

const AYAT = { 1: 7, 2: 286, 7: 206, 18: 110, 112: 4 };
const bnDigits = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const sentence = (n, language) =>
  language === 'bn'
    ? `এটি ${bnDigits(n)} নম্বর নমুনা বাক্য, আসল তাফসীর নয়, শুধু লেখার আকার আর স্ক্রল দেখার জন্য।`
    : `This is sample sentence ${n}, not a real tafsir, written only to try the size and the scrolling.`;
const sentences = (from, count, language) =>
  Array.from({ length: count }, (_, i) => sentence(from + i, language)).join(' ');

function tafsir(surah, ayah, { id, name, author, language }) {
  const bn = language === 'bn';
  let paragraphs;
  let headings = [];
  if (id === 817 && surah === 2) paragraphs = [];
  else if (id === 164) {
    const one = sentence(100, 'bn').length + 1;
    paragraphs = [sentences(1, surah === 1 ? Math.ceil(78_000 / one) : 40, 'bn')];
  } else {
    headings = [0, 4];
    paragraphs = [
      bn ? 'নমুনা শিরোনাম এক' : 'Sample heading one',
      sentences(1, 4, language),
      `${sentence(5, language)}\n${sentence(6, language)}`,
      sentences(7, 6, language),
      bn ? 'নমুনা শিরোনাম দুই' : 'Sample heading two',
      ...Array.from({ length: 12 }, (_, p) => sentences(13 + p * 5, 5, language)),
    ];
  }
  const shared = surah === 18 && ayah <= 5;
  return {
    ok: true,
    text: paragraphs.join('\n\n') || 'No tafsir text is available for this āyah in this edition.',
    resourceName: name,
    editionId: id,
    language,
    url: `https://quran.com/${surah}:${ayah}/tafsirs/sample`,
    available: paragraphs.length > 0,
    cut: false,
    headings,
    verses: shared ? [1, 2, 3, 4, 5].map((a) => `18:${a}`) : [`${surah}:${ayah}`],
    author,
    provider: 'Quran Foundation',
  };
}

/** About as long as a real āyah's line, with the letters such a line has. */
const latin = (surah, ayah) =>
  Array.from(
    { length: 5 + ((ayah * 7) % 14) },
    (_, i) => ['sāmple', 'wọrds-ḥ', 'ṣample', 'līne', `n${i + 1}`][i % 5]
  ).join(' ') + ` ${surah}-${ayah}`;

let down = false;
let slow = false;
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && ['/down', '/up', '/slow'].includes(url.pathname)) {
    down = url.pathname === '/down';
    slow = url.pathname === '/slow';
    return res.end('ok\n');
  }
  if (down) return req.socket.destroy();
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const n = (k) => Number(url.searchParams.get(k));
  const path = url.pathname;
  if (path === '/api/quran/tafsir/editions') return send(200, { ok: true, editions: EDITIONS });
  if (path === '/api/quran/tafsir' || path === '/api/quran/transliteration') {
    if (n('surah') === 114) {
      const code = path.endsWith('tafsir') ? 'tafsir_unavailable' : 'transliteration_unavailable';
      return send(503, { ok: false, error: 'Unavailable', code });
    }
  }
  if (path === '/api/quran/tafsir') {
    const edition = EDITIONS.find((e) => e.id === n('editionId'));
    if (!edition) return send(400, { ok: false, error: 'Unknown edition' });
    return send(200, tafsir(n('surah'), n('ayah'), edition));
  }
  if (path === '/api/quran/transliteration') {
    const count = AYAT[n('surah')];
    if (!count)
      return send(503, { ok: false, error: 'Unavailable', code: 'transliteration_unavailable' });
    const answer = {
      ok: true,
      surah: n('surah'),
      ayat: Array.from({ length: count }, (_, i) => latin(n('surah'), i + 1)),
      name: 'Word-by-word transliteration',
      author: null,
      url: `https://quran.com/${n('surah')}`,
      provider: 'Quran Foundation',
    };
    return void setTimeout(() => send(200, answer), slow ? 6000 : 0);
  }
  if (!process.env.API) return send(503, { ok: false, error: 'Only sample texts here' });
  const on = request(new URL(req.url, process.env.API), {
    method: req.method,
    headers: req.headers,
  });
  on.on('response', (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  on.on('error', () => send(502, { ok: false, error: 'No server behind this one' }));
  req.pipe(on);
});
server.listen(5031, '127.0.0.1', () => process.stdout.write('Sample texts on 5031\n'));
