// expo-location's library manifest declares two location services (background tasks and a foreground service).
// The app never starts them: one foreground fix only, no background location ever (CLAUDE.md rule 6, D31). Removing
// them from the merged manifest makes that a property of the build, not only of the missing permissions.
const { withAndroidManifest } = require('expo/config-plugins');

const SERVICES = [
  'expo.modules.location.services.LocationTaskService',
  'expo.modules.location.next.locationForegroundService.LocationForegroundService',
];

module.exports = function withoutLocationServices(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = { ...manifest.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
    const app = manifest.application?.[0];
    if (!app) return cfg;
    const kept = (app.service ?? []).filter((s) => !SERVICES.includes(s.$['android:name']));
    app.service = [
      ...kept,
      ...SERVICES.map((name) => ({ $: { 'android:name': name, 'tools:node': 'remove' } })),
    ];
    return cfg;
  });
};
