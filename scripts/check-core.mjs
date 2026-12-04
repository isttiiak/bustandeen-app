// Fails when anything under packages/core differs from what sync-core.mjs wrote (docs/12-REPO-GIT.md
// section 2). Core changes only by syncing from the web repo, never by hand.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION_FILE, hashCore } from './core-hash.mjs';

const coreDir =
  process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'core');
const versionPath = join(coreDir, VERSION_FILE);

if (!existsSync(versionPath)) {
  console.error(`check:core: ${versionPath} is missing. Run node scripts/sync-core.mjs.`);
  process.exit(1);
}

const recorded = JSON.parse(readFileSync(versionPath, 'utf8'));
const actual = hashCore(coreDir);

if (actual !== recorded.sha256) {
  console.error(
    `check:core: packages/core differs from core ${recorded.coreVersion} (web ${recorded.webCommit}).\n` +
      'Core is never edited here: change it in the web repo, then run node scripts/sync-core.mjs.'
  );
  process.exit(1);
}

process.stdout.write(
  `check:core: core ${recorded.coreVersion} (web ${recorded.webCommit}) matches.\n`
);
