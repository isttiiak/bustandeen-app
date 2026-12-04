// The hash of the synced core: every file under packages/core except CORE_VERSION.json, in path order.
// Shared by sync-core.mjs (writes it) and check-core.mjs (compares it), so both hash the same way.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const VERSION_FILE = 'CORE_VERSION.json';

/** Every file under `dir`, as `/`-separated paths relative to it, sorted. */
export function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** sha256 over each file's path and bytes, so a rename changes the hash as well as an edit. */
export function hashCore(coreDir) {
  const hash = createHash('sha256');
  for (const file of listFiles(coreDir)) {
    if (file === VERSION_FILE) continue;
    hash.update(`${file}\0`);
    hash.update(readFileSync(join(coreDir, file)));
    hash.update('\0');
  }
  return hash.digest('hex');
}
