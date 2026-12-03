// Brings a built copy of @bustandeen/core from the web repo (docs/12-REPO-GIT.md section 2, skill sync-core).
//
//   WEB_REPO=../bustandeen node scripts/sync-core.mjs
//
// Refuses when the web repo has uncommitted changes under packages/core or is on a commit that is not on its
// origin/main. Builds core there, replaces packages/core here with dist/, fixtures/ (when present),
// package.json (without dev tools), CHANGELOG.md, README.md and the web repo's LICENSE, then writes CORE_VERSION.json.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION_FILE, hashCore } from './core-hash.mjs';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const webRepo = resolve(appRoot, process.env.WEB_REPO ?? '../bustandeen');
const webCore = join(webRepo, 'packages', 'core');
const appCore = join(appRoot, 'packages', 'core');

const git = (...args) => execFileSync('git', ['-C', webRepo, ...args], { encoding: 'utf8' }).trim();
const fail = (msg) => {
  console.error(`sync-core: ${msg}`);
  process.exit(1);
};

if (!existsSync(join(webCore, 'package.json'))) fail(`no core at ${webCore}. Set WEB_REPO.`);

if (git('status', '--porcelain', '--', 'packages/core') !== '') {
  fail('the web repo has uncommitted changes under packages/core. Sync only merged core.');
}
git('fetch', '--quiet', 'origin', 'main');
try {
  git('merge-base', '--is-ancestor', 'HEAD', 'origin/main');
} catch {
  fail('the web repo HEAD is not on origin/main. Sync only merged core.');
}
const webCommit = git('rev-parse', '--short=8', 'HEAD');

process.stdout.write(`sync-core: building core at web ${webCommit}\n`);
execFileSync('npm', ['run', '--silent', 'build'], { cwd: webCore, stdio: 'inherit' });

rmSync(appCore, { recursive: true, force: true });
mkdirSync(appCore, { recursive: true });
cpSync(join(webCore, 'dist'), join(appCore, 'dist'), { recursive: true });
if (existsSync(join(webCore, 'fixtures'))) {
  cpSync(join(webCore, 'fixtures'), join(appCore, 'fixtures'), { recursive: true });
}
// package.json as a published package has it: no dev tools or scripts, so installing the app does not install
// core's build tools (or a second adhan) under packages/core/node_modules.
const pkg = JSON.parse(readFileSync(join(webCore, 'package.json'), 'utf8'));
delete pkg.devDependencies;
delete pkg.scripts;
writeFileSync(join(appCore, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
for (const file of ['CHANGELOG.md', 'README.md']) {
  if (existsSync(join(webCore, file))) cpSync(join(webCore, file), join(appCore, file));
}
const license = [join(webCore, 'LICENSE'), join(webRepo, 'LICENSE')].find(existsSync);
if (license) cpSync(license, join(appCore, 'LICENSE'));

const { version: coreVersion } = JSON.parse(readFileSync(join(appCore, 'package.json'), 'utf8'));
const record = {
  webCommit,
  coreVersion,
  sha256: hashCore(appCore),
  syncedAt: new Date().toISOString(),
};
writeFileSync(join(appCore, VERSION_FILE), `${JSON.stringify(record, null, 2)}\n`);
process.stdout.write(`sync-core: core ${coreVersion} from web ${webCommit} is in packages/core\n`);
