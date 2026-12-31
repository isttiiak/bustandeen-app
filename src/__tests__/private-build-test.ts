import type { ConfigContext } from 'expo/config';

import appConfig from '../../app.config';

type Manifest = { manifest: { application: { $: Record<string, string> }[] } };
const { makePrivate, FILES } = jest.requireActual<{
  makePrivate: (manifest: Manifest) => Manifest;
  FILES: Record<string, string>;
}>('../../plugins/withPrivateBuild');

// What a store build lets out of the phone (doc 05): no backup, no copy to another phone, no plain HTTP.
describe('private Android build', () => {
  it('points Android at our own backup rules and turns plain HTTP off', () => {
    const app = {
      'android:name': '.MainApplication',
      'android:fullBackupContent': '@xml/secure_store_backup_rules',
    };
    const out = makePrivate({ manifest: { application: [{ $: app }] } });
    expect(out.manifest.application[0]!.$).toEqual({
      'android:name': '.MainApplication',
      'android:fullBackupContent': '@xml/no_backup_rules',
      'android:dataExtractionRules': '@xml/no_data_extraction_rules',
      'android:usesCleartextTraffic': 'false',
    });
  });

  it('excludes every kind of file, for a backup and for another phone', () => {
    const old = FILES['no_backup_rules.xml']!;
    const [cloud, transfer] = FILES['no_data_extraction_rules.xml']!.split('<device-transfer>');
    for (const rules of [old, cloud, transfer]) {
      expect(rules).not.toContain('<include');
      for (const domain of ['root', 'file', 'database', 'sharedpref', 'external']) {
        expect(rules).toContain(`<exclude domain="${domain}" path="."/>`);
      }
      for (const domain of ['root', 'file', 'database', 'sharedpref']) {
        expect(rules).toContain(`<exclude domain="device_${domain}" path="."/>`);
      }
    }
  });

  it('builds the database with SQLCipher', () => {
    const { plugins } = appConfig({ config: {} } as ConfigContext);
    expect(plugins).toContainEqual(['expo-sqlite', { useSQLCipher: true }]);
  });

  it('is part of the app, without other backup rules or a development link name', () => {
    const { plugins, android } = appConfig({ config: {} } as ConfigContext);
    expect(android?.allowBackup).toBe(false);
    expect(plugins).toContain('./plugins/withPrivateBuild');
    expect(plugins).toContainEqual(['expo-secure-store', { configureAndroidBackup: false }]);
    expect(plugins).toContainEqual(['expo-dev-client', { addGeneratedScheme: false }]);
  });

  it('tells iOS users where the location can go, in English and Bangla', () => {
    const { plugins, locales } = appConfig({ config: {} } as ConfigContext);
    const location = plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-location');
    const en = (Array.isArray(location) ? location[1] : {}).locationWhenInUsePermission as string;
    const bn = (locales?.bn as { ios: Record<string, string> }).ios
      .NSLocationWhenInUseUsageDescription;
    for (const text of [en, bn]) {
      expect(text).toContain('OpenStreetMap');
      expect(text).not.toMatch(/never sent anywhere/);
    }
    expect(bn).toMatch(/[\u0980-\u09ff]/);
  });
});
