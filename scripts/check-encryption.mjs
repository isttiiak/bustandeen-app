// Proves that the phone's database cannot be opened without its key (doc 05): builds the SQLCipher source that expo-sqlite
// puts in the app, with the app's own key statement, writes a file, and tries to read it with no key and with a wrong one.
// Needs a C compiler; on Linux also OpenSSL's headers. Development and CI only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { keyPragma } from '../src/db/key.ts';

const source = new URL('../node_modules/expo-sqlite/vendor/sqlcipher/', import.meta.url).pathname;
const mac = process.platform === 'darwin';
// As expo-sqlite's android/build.gradle and ios/ExpoSQLite.podspec set them.
const flags = [
  '-DSQLITE_TEMP_STORE=2',
  '-DSQLITE_HAS_CODEC=1',
  '-DSQLITE_EXTRA_INIT=sqlcipher_extra_init',
  '-DSQLITE_EXTRA_SHUTDOWN=sqlcipher_extra_shutdown',
  '-DNDEBUG',
  mac ? '-DSQLCIPHER_CRYPTO_CC' : '-DSQLCIPHER_CRYPTO_OPENSSL',
];
const libraries = mac
  ? ['-framework', 'Security', '-framework', 'CoreFoundation']
  : ['-lcrypto', '-lpthread', '-ldl', '-lm'];

// Expo gives every SQLite function the prefix `ex`.
const c = (sql) => JSON.stringify(sql);
const program = `
#include <stdio.h>
#include <string.h>
#include "sqlite3.h"
static int run(const char *file, const char *key, const char *sql) {
  sqlite3 *db;
  int rc = exsqlite3_open(file, &db);
  if (rc == SQLITE_OK && key) rc = exsqlite3_exec(db, key, 0, 0, 0);
  if (rc == SQLITE_OK) rc = exsqlite3_exec(db, sql, 0, 0, 0);
  exsqlite3_close(db);
  return rc;
}
int main(int argc, char **argv) {
  const char *file = argv[1], *read = "SELECT count(*) FROM sqlite_master;";
  const char *right = ${c(keyPragma('5a'.repeat(32)))}, *wrong = ${c(keyPragma('0'.repeat(64)))};
  char head[16] = {0};
  if (run(file, right, "CREATE TABLE t (x); INSERT INTO t VALUES ('private');")) return puts("could not write"), 1;
  if (run(file, right, read)) return puts("the right key does not open it"), 1;
  if (run(file, 0, read) != SQLITE_NOTADB) return puts("it opens WITHOUT a key"), 1;
  if (run(file, wrong, read) != SQLITE_NOTADB) return puts("it opens with a WRONG key"), 1;
  FILE *f = fopen(file, "rb");
  if (!f || fread(head, 1, 15, f) != 15) return puts("could not read the file"), 1;
  fclose(f);
  if (!strncmp(head, "SQLite format 3", 15)) return puts("the file is plain SQLite"), 1;
  return 0;
}
`;

const folder = mkdtempSync(join(tmpdir(), 'bustandeen-encryption-'));
try {
  const main = join(folder, 'main.c');
  const binary = join(folder, 'check');
  writeFileSync(main, program);
  execFileSync(
    'cc',
    [
      '-O0',
      '-w',
      ...flags,
      `-I${source}`,
      main,
      join(source, 'sqlite3.c'),
      '-o',
      binary,
      ...libraries,
    ],
    { stdio: 'inherit' }
  );
  execFileSync(binary, [join(folder, 'test.db')], { stdio: 'inherit' });
  process.stdout.write('OK: the database opens with its key only.\n');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
