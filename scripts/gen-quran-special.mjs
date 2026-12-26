// Copies the website's special surahs, āyah bundles and duas from the Quran into src/content/quran/special.json: the words,
// numbers and references exactly as the website has them, so the app holds no hand-typed religious text (CLAUDE.md rule 3).
// Left out: the emoji (icons are SVG only).
// Usage: npm run quran:special [-- <web-ref>]   (default origin/main; BUSTANDEEN_WEB=../bustandeen, read-only)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ref = process.argv[2] ?? 'origin/main';
const web = process.env.BUSTANDEEN_WEB ?? '../bustandeen';
const git = (...args) => execFileSync('git', ['-C', web, ...args], { encoding: 'utf8' });
const webCommit = git('rev-parse', ref).trim();
const path = 'frontend/src/utils/quranMeta.ts';

const dir = mkdtempSync(join(tmpdir(), 'quran-special-'));
try {
  const file = join(dir, 'quranMeta.ts');
  writeFileSync(file, git('show', `${webCommit}:${path}`));
  const { SPECIAL_SURAHS, AYAH_BUNDLES, QURANIC_DUAS } = await import(pathToFileURL(file).href);
  const both = (what, en, bn) => {
    if (!en || !bn) throw new Error(`${what}: a text is missing in one language`);
    return { en, bn };
  };
  const surahs = SPECIAL_SURAHS.map(({ surah, note, noteBn, ref: r }) => ({
    surah,
    note: both(`Surah ${surah}`, note, noteBn),
    ...(r ? { ref: r } : {}),
  }));
  const bundles = AYAH_BUNDLES.map((b) => ({
    id: b.id,
    surah: b.surah,
    from: b.fromAyah,
    to: b.toAyah,
    title: both(b.id, b.title, b.titleBn),
    virtue: both(b.id, b.virtue, b.virtueBn),
    ref: b.ref,
  }));
  const duas = QURANIC_DUAS.map((d) => ({
    id: d.id,
    surah: d.surah,
    from: d.fromAyah,
    to: d.toAyah,
    title: both(d.id, d.title, d.titleBn),
    story: both(`${d.id}, story`, d.context?.text, d.context?.textBn),
    ref: d.context.ref,
  }));
  const out = 'src/content/quran/special.json';
  writeFileSync(out, JSON.stringify({ webCommit, path, surahs, bundles, duas }));
  execFileSync('npx', ['prettier', '--write', out], { stdio: 'ignore' });
  process.stdout.write(
    `${surahs.length} surahs, ${bundles.length} bundles, ${duas.length} duas from ${webCommit.slice(0, 8)}\n`
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
