// Two properties of every Android build (doc 05).
// 1. No backup and no copy to another phone. `allowBackup: false` stops Google's backup, but from Android 12 some makers'
//    phone-to-phone transfer ignores it and follows these rules. expo-secure-store's own rules allow all other preferences.
// 2. No plain HTTP. Android 9 and later refuse it by themselves, 7 to 8.1 do not. The debug manifest allows it again for
//    Metro and the local server.
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const DOMAINS = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
];
const excluded = (indent) =>
  DOMAINS.map((domain) => `${indent}<exclude domain="${domain}" path="."/>`).join('\n');
const HEAD = '<?xml version="1.0" encoding="utf-8"?>';

const FILES = {
  // Android 11 and older.
  'no_backup_rules.xml': `${HEAD}
<full-backup-content>
${excluded('  ')}
</full-backup-content>
`,
  // Android 12 and later.
  'no_data_extraction_rules.xml': `${HEAD}
<data-extraction-rules>
  <cloud-backup>
${excluded('    ')}
  </cloud-backup>
  <device-transfer>
${excluded('    ')}
  </device-transfer>
</data-extraction-rules>
`,
};

function makePrivate(manifest) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  app.$['android:fullBackupContent'] = '@xml/no_backup_rules';
  app.$['android:dataExtractionRules'] = '@xml/no_data_extraction_rules';
  app.$['android:usesCleartextTraffic'] = 'false';
  return manifest;
}

module.exports = function withPrivateBuild(config) {
  const withRules = withAndroidManifest(config, (mod) => {
    mod.modResults = makePrivate(mod.modResults);
    return mod;
  });
  return withDangerousMod(withRules, [
    'android',
    (mod) => {
      const folder = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(folder, { recursive: true });
      for (const [name, xml] of Object.entries(FILES)) writeFileSync(join(folder, name), xml);
      return mod;
    },
  ]);
};
module.exports.makePrivate = makePrivate;
module.exports.FILES = FILES;
