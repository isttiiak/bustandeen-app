import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getSurah, JUZ_STARTS, juzOf, loadSurah, PAGE_STARTS, SURAHS } from '@/content/quran/text';

// Tanzil's terms forbid any change to the text (CLAUDE.md rule 2). Arabic is always read from the files, never typed.
const DIR = join(__dirname, '../../assets/quran');
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const file = (n: number) => readFileSync(join(DIR, `uthmani/${n}.json`));
const all = Array.from({ length: 114 }, (_, i) => i + 1);

describe('the Quran text in the app', () => {
  it("is the website's 114 files, byte for byte", () => {
    const source = JSON.parse(readFileSync(join(DIR, 'SOURCE.json'), 'utf8')) as {
      webCommit: string;
      sha256: Record<string, string>;
    };
    expect(source.webCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(readdirSync(join(DIR, 'uthmani'))).toHaveLength(114);
    const hashes = all.map((n) => sha(file(n)));
    expect(hashes).toEqual(all.map((n) => source.sha256[n]));
    // The same digest computed from the website's repository on 2026-12-25 (467f0af5). It changes only when Tanzil's
    // text is replaced on the website: never update it to make this test pass.
    expect(sha(hashes.map((h) => `${h}\n`).join(''))).toBe(
      'c6150033de51801921a514d08e10c57e922830639fe150b855d673e3a291119f'
    );
  });

  it('has 6,236 āyāt, numbered on without a gap, and the count of the surah list', () => {
    let start = 1;
    for (const n of all) {
      const s = loadSurah(n);
      expect(s.surah).toBe(n);
      expect(s.start).toBe(start);
      expect(s.ayahs).toHaveLength(getSurah(n)?.ayahs ?? -1);
      expect(s.ayahs.every((a) => a.length > 0)).toBe(true);
      start += s.ayahs.length;
    }
    expect(start - 1).toBe(6236);
  });

  it('loads exactly what the file says', () => {
    for (const n of all) expect(loadSurah(n)).toEqual(JSON.parse(file(n).toString('utf8')));
  });

  it("keeps Tanzil's notice and link in every file", () => {
    for (const n of all) {
      expect(loadSurah(n).notice).toContain('CHANGING IT IS NOT ALLOWED');
      expect(loadSurah(n).source).toContain('https://tanzil.net');
    }
  });

  it('has a basmala on every surah but al-Fātiḥah (its āyah 1) and at-Tawbah', () => {
    expect(all.filter((n) => !loadSurah(n).bismillah)).toEqual([1, 9]);
  });

  it('refuses a surah that does not exist', () => {
    expect(() => loadSurah(0)).toThrow();
    expect(() => loadSurah(115)).toThrow();
  });
});

describe('the lists', () => {
  it('name every surah in English and Bangla', () => {
    expect(SURAHS.map((s) => s.number)).toEqual(all);
    for (const s of SURAHS) {
      expect(s.name).toMatch(/[A-Za-z]/);
      expect(s.meaning).toMatch(/[A-Za-z]/);
      expect(s.nameBn).toMatch(/^[\u0980-\u09ff -]+$/);
      // The files and the metadata are both Tanzil's: the Arabic name is the same in the two.
      expect(s.arabic).toBe(loadSurah(s.number).name);
    }
  });

  it.each([
    ['juz', JUZ_STARTS, 30],
    ['page', PAGE_STARTS, 604],
  ])('%s starts are real āyāt, in order', (_name, starts, count) => {
    expect(starts).toHaveLength(count);
    expect(starts[0]).toEqual({ surah: 1, ayah: 1 });
    const index = starts.map((s) => loadSurah(s.surah).start + s.ayah);
    expect(index).toEqual([...new Set(index)].sort((a, b) => a - b));
    for (const s of starts) expect(s.ayah).toBeLessThanOrEqual(getSurah(s.surah)?.ayahs ?? 0);
  });

  it('juzOf changes exactly where a juz begins', () => {
    JUZ_STARTS.forEach(({ surah, ayah }, i) => {
      expect(juzOf(surah, ayah)).toBe(i + 1);
      if (ayah > 1) expect(juzOf(surah, ayah - 1)).toBe(i);
      else if (surah > 1) expect(juzOf(surah - 1, getSurah(surah - 1)?.ayahs ?? 0)).toBe(i);
    });
    expect(juzOf(114, 6)).toBe(30);
  });
});
