import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext } from 'expo/config';

import appConfig from '../../app.config';

type Property = { type: string; key?: string; value: string };
const { turnOff } = jest.requireActual<{ turnOff: (p: Property[]) => Property[] }>(
  '../../plugins/withoutImageDecoders'
);

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? filesIn(join(dir, f.name)) : [join(dir, f.name)]
  );

// Android cannot show a GIF or a WebP in this app: the libraries for them are left out to keep it small.
describe('Android without GIF and WebP', () => {
  it('turns both off and leaves the other settings as they are', () => {
    const other = { type: 'property', key: 'hermesEnabled', value: 'true' };
    const out = turnOff([other, { type: 'property', key: 'expo.gif.enabled', value: 'true' }]);
    expect(out).toEqual([
      other,
      { type: 'property', key: 'expo.gif.enabled', value: 'false' },
      { type: 'property', key: 'expo.webp.enabled', value: 'false' },
      { type: 'property', key: 'expo.webp.animated', value: 'false' },
    ]);
  });

  it('is part of the app, and the app uses no such picture', () => {
    expect(appConfig({ config: {} } as ConfigContext).plugins).toContain(
      './plugins/withoutImageDecoders'
    );
    const root = join(__dirname, '../..');
    const pictures = /\.(gif|webp)\b/i;
    expect(filesIn(join(root, 'assets')).filter((f) => pictures.test(f))).toEqual([]);
    const code = filesIn(join(root, 'src')).filter(
      (f) => /\.tsx?$/.test(f) && !f.includes('__tests__')
    );
    expect(
      code.filter((f) => /['"`][^'"`\n]*\.(gif|webp)['"`]/i.test(readFileSync(f, 'utf8')))
    ).toEqual([]);
  });
});
