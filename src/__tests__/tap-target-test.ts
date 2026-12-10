import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

// NativeWind's rem is 14, so `h-12` renders at 42 dp, below the 48 dp tap target (doc 06 section 4).
// Controls use the `tap` token (`min-h-tap`, `h-tap w-tap`) instead. This guard keeps the 42 dp
// classes out of src/ so a new control cannot pick them up by habit.
const SRC = join(__dirname, '..');
const BANNED = /(?<![\w-])(?:min-h-12|min-w-12|h-12|size-12)(?![\w-])/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('tap targets', () => {
  it('uses no 42 dp size classes (h-12, min-h-12, min-w-12, size-12) in src/', () => {
    const hits = sourceFiles(SRC).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          [...line.matchAll(BANNED)].map((m) => `${relative(SRC, file)}:${i + 1} ${m[0]}`)
        )
    );
    expect(hits).toEqual([]);
  });

  it('defines the tap token as 48 px', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- the config is CommonJS
    const config = require('../../tailwind.config.js') as {
      theme: { extend: { spacing: Record<string, string> } };
    };
    expect(config.theme.extend.spacing.tap).toBe('48px');
  });
});
