// Draws the app's icon files from the website's brand mark (`../bustandeen/brand`), with the Chrome on this computer.
//   node scripts/make-icons.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const brand = join(resolve(process.env.WEB_REPO ?? '../bustandeen'), 'brand');
const out = resolve('assets/images');
const work = mkdtempSync(join(tmpdir(), 'icons-'));
const TILE = '#0f1711'; // the brand tile (profile.svg)

/** The drawing inside a brand file, without its own frame. */
const inner = (file) => {
  const svg = readFileSync(join(brand, file), 'utf8');
  return svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
};
/** One colour for the whole shape: Android tints it, and reads only what is solid. */
const white = (art) =>
  art
    .replace(/<circle[^>]*fill="#ffe38c"\/>/g, '')
    .replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="#fff"');

function draw(name, size, scale, art, tile) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${
    tile ? `<rect width="512" height="512" fill="${tile}"/>` : ''
  }<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g></svg>`;
  const page = join(work, `${name}.html`);
  writeFileSync(page, `<style>html,body{margin:0;overflow:hidden}svg{display:block}</style>${svg}`);
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--user-data-dir=${join(work, 'profile')}`,
      `--window-size=${size},${size}`,
      `--screenshot=${join(out, name)}`,
      page,
    ],
    { stdio: 'ignore', timeout: 30_000 }
  );
  process.stdout.write(`${name}\n`);
}

const mark = inner('mark.svg');
draw('icon.png', 1024, 0.78, mark, TILE);
// Android cuts its icon out of the middle two thirds, in any shape.
draw('android-icon-foreground.png', 1024, 0.56, mark);
draw('android-icon-monochrome.png', 1024, 0.56, white(mark));
// Shown 120 wide (app.config.ts): four times that is enough for the sharpest phone.
draw('splash-icon.png', 480, 1, mark);
draw('notification-icon.png', 512, 1.15, white(inner('mark-small.svg')));
