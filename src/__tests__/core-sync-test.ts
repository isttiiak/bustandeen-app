import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CORE_VERSION, getDayStartMode } from '@bustandeen/core';

import { calendarDay, counterDay, islamicDay } from '@/lib/days';
import { prefStore } from '@/lib/prefs';

// P2-08: core is a synced, hashed, read-only copy, bound to the phone in src/platform/coreEnv.ts.

const root = join(__dirname, '..', '..');
const checkCore = (dir: string) =>
  execFileSync(process.execPath, [join(root, 'scripts', 'check-core.mjs'), dir], {
    encoding: 'utf8',
    stdio: 'pipe',
  });

describe('check:core', () => {
  let copy: string;
  beforeEach(() => {
    copy = join(mkdtempSync(join(tmpdir(), 'core-')), 'core');
    cpSync(join(root, 'packages', 'core'), copy, { recursive: true });
  });
  afterEach(() => rmSync(join(copy, '..'), { recursive: true, force: true }));

  it('passes on the synced copy', () => {
    expect(checkCore(copy)).toContain('matches');
  });

  it('fails when a core file is edited', () => {
    const file = join(copy, 'dist', 'esm', 'dayModel.js');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\n// edited\n`);
    expect(() => checkCore(copy)).toThrow();
  });

  it('fails when a core file is added', () => {
    writeFileSync(join(copy, 'dist', 'esm', 'extra.js'), 'export {};\n');
    expect(() => checkCore(copy)).toThrow();
  });

  it('records the version the app imports', () => {
    const record = JSON.parse(readFileSync(join(copy, 'CORE_VERSION.json'), 'utf8'));
    expect(record.coreVersion).toBe(CORE_VERSION);
  });
});

describe('days come from core', () => {
  const two = (n: number) => String(n).padStart(2, '0');
  const phoneDate = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  afterEach(() => prefStore.remove('bustandeen_day_start_mode'));

  it('with no saved place every day is the phone date, as on the website', () => {
    for (const hour of [1, 5, 12, 19, 23]) {
      const now = new Date(2026, 11, 4, hour, 30);
      expect(islamicDay(now)).toBe(phoneDate(now));
      expect(calendarDay(now)).toBe(phoneDate(now));
      expect(counterDay(now)).toBe(phoneDate(now));
    }
  });

  it('reads the day setting from the web key in the phone store', () => {
    expect(getDayStartMode()).toBe('fajr');
    prefStore.setString('bustandeen_day_start_mode', 'midnight');
    expect(getDayStartMode()).toBe('midnight');
  });
});
