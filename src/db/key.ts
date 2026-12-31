/** Gives SQLCipher the raw 256-bit key. The first statement on every connection. Also used by scripts/check-encryption.mjs,
 *  so this file imports nothing. */
export const keyPragma = (hexKey: string) => `PRAGMA key = "x'${hexKey}'";`;
