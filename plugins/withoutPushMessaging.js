// expo-notifications brings Firebase Cloud Messaging and a badge library with it. The app sends local reminders only,
// never remote push (CLAUDE.md rule 8, D40). Removing FCM's services and its Firebase component from the merged
// manifest makes that a property of the build: FirebaseMessaging cannot be created, so no push token is ever asked for.
// The badge library's launcher permissions are dropped too: the app shows no badge count. So is the install referrer's
// (it comes with expo-application): the app never asks where an install came from.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SERVICES = [
  'expo.modules.notifications.service.ExpoFirebaseMessagingService',
  'com.google.firebase.messaging.FirebaseMessagingService',
  // Google's log upload, here only because of FCM.
  'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery',
  'com.google.android.datatransport.runtime.scheduling.jobscheduling.JobInfoSchedulerService',
];
const RECEIVERS = [
  'com.google.firebase.iid.FirebaseInstanceIdReceiver',
  'com.google.android.datatransport.runtime.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver',
];
const DISCOVERY = 'com.google.firebase.components.ComponentDiscoveryService';
const REGISTRARS = [
  'com.google.firebase.components:com.google.firebase.messaging.FirebaseMessagingRegistrar',
  'com.google.firebase.components:com.google.firebase.messaging.FirebaseMessagingKtxRegistrar',
  'com.google.firebase.components:com.google.firebase.installations.FirebaseInstallationsRegistrar',
  'com.google.firebase.components:com.google.firebase.installations.FirebaseInstallationsKtxRegistrar',
  'com.google.firebase.components:com.google.firebase.datatransport.TransportRegistrar',
];
const PERMISSIONS = [
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
  'com.google.android.c2dm.permission.RECEIVE',
  'android.permission.READ_APP_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.android.launcher.permission.INSTALL_SHORTCUT',
  'com.android.launcher.permission.READ_SETTINGS',
  'com.android.launcher.permission.UNINSTALL_SHORTCUT',
  'com.android.launcher.permission.WRITE_SETTINGS',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

const removed = (name) => ({ $: { 'android:name': name, 'tools:node': 'remove' } });
const without = (list, names) => [
  ...(list ?? []).filter((x) => !names.includes(x.$['android:name'])),
  ...names.map(removed),
];

module.exports = function withoutPushMessaging(config) {
  return withAndroidManifest(
    AndroidConfig.Permissions.withBlockedPermissions(config, PERMISSIONS),
    (cfg) => {
      const manifest = cfg.modResults.manifest;
      manifest.$ = { ...manifest.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
      const app = manifest.application?.[0];
      if (!app) return cfg;
      app.service = [
        ...without(app.service, SERVICES).filter((s) => s.$['android:name'] !== DISCOVERY),
        { $: { 'android:name': DISCOVERY }, 'meta-data': REGISTRARS.map(removed) },
      ];
      app.receiver = without(app.receiver, RECEIVERS);
      return cfg;
    }
  );
};
