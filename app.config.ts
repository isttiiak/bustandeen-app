import type { ConfigContext, ExpoConfig } from 'expo/config';

// App identity (decision O13, confirmed by the owner on 2026-11-17).
// The Android package and the iOS bundle identifier cannot change after the
// first store release: do not edit them.
export const APP_ID = 'com.bustandeen.app';
export const APP_SCHEME = 'bustandeen';

/** The words iOS shows when the app asks for the location. OpenStreetMap is used only by a person who chose it (promise 1). */
const LOCATION_REASON = {
  en: 'Your location is used on this phone for prayer times and the Qibla compass. It is never sent to Bustandeen. If you chose OpenStreetMap for place names, it gets your location rounded to about 1 km.',
  bn: 'নামাজের সময় ও কিবলা কম্পাসের জন্য এই ফোনেই আপনার অবস্থান ব্যবহার করা হয়। এটি কখনো Bustandeen-এ পাঠানো হয় না। জায়গার নামের জন্য OpenStreetMap বেছে নিলে প্রায় ১ কিমি পর্যন্ত গোল করা অবস্থান সেখানে পাঠানো হয়।',
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Bustandeen',
  slug: 'bustandeen-app',
  version: '1.0.0',
  scheme: APP_SCHEME,
  // Phones are portrait at 1.0 (decision O10). On screens 600dp and wider
  // Android ignores this when targeting API 36, so layouts must still resize.
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  locales: { bn: { ios: { NSLocationWhenInUseUsageDescription: LOCATION_REASON.bn } } },
  ios: {
    bundleIdentifier: APP_ID,
    // Never in git (rule 11), as for Android below.
    googleServicesFile:
      process.env.GOOGLE_SERVICES_PLIST ?? './credentials/GoogleService-Info.plist',
  },
  android: {
    package: APP_ID,
    // Never in git: from an EAS file secret, or in the gitignored `credentials/` folder on a developer's machine
    // (rule 11).
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './credentials/google-services.json',
    adaptiveIcon: {
      // The brand tile. The pictures are drawn from the website's mark by scripts/make-icons.mjs.
      backgroundColor: '#0f1711',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // Predictive back is the default for apps targeting API 36 (doc 06).
    predictiveBackGestureEnabled: true,
    // The encrypted DB, MMKV files and the SecureStore key must not leave the phone through Auto Backup
    // or device transfer (doc 04 section 13, D16). The server is the backup. See also plugins/withPrivateBuild.js.
    allowBackup: false,
    // Suhoor, iftar and prayer reminders on time (D43): the person grants it in Android's settings, or not.
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM'],
    // Prebuild adds these to the main manifest, so release builds would request them (D11).
    // Storage is on doc 05's "never requested" list; the overlay permission is only for the dev menu.
    blockedPermissions: [
      // The app only plays sound (D48).
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      // Added by expo-secure-store for its optional biometric prompt; the app does not use it (D16).
      // Remove from this list when an app lock arrives.
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      // Location is approximate and foreground only (D31): expo-location's plugin adds these too.
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
    ],
  },
  plugins: [
    'expo-router',
    // Its backup rules would allow the other preferences; withPrivateBuild allows nothing.
    ['expo-secure-store', { configureAndroidBackup: false }],
    './plugins/withPrivateBuild',
    // Development builds open with our own scheme, so a store build does not answer `exp+bustandeen-app` links too.
    ['expo-dev-client', { addGeneratedScheme: false }],
    // "Use my location": one approximate fix while the app is open (D31). No background location, ever (rule 6).
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION_REASON.en,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
        isIosBackgroundLocationEnabled: false,
        // Never "always": these false values keep the background texts out of Info.plist.
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        motionUsagePermission: false,
        // Approximate is enough (city level); no request for precise location.
        locationFullAccuracyPermission: false,
        isIosReducedAccuracyByDefault: true,
      },
    ],
    // ... and its two background location services are removed from the Android manifest (D31).
    './plugins/withoutLocationServices',
    // Local reminders only (D40): no remote push, so Firebase Messaging is taken out again.
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        // iOS: no push entitlement.
        enableRemoteNotifications: false,
      },
    ],
    './plugins/withoutPushMessaging',
    // The app shows PNG and SVG only.
    './plugins/withoutImageDecoders',
    // Recitation that goes on with the screen off (D48). It never records: no microphone permission.
    [
      'expo-audio',
      {
        microphonePermission: false,
        recordAudioAndroid: false,
        enableBackgroundPlayback: true,
        enableBackgroundRecording: false,
      },
    ],
    // iOS: Firebase from CocoaPods. Its Swift packages need dynamic frameworks; the iOS build uses static ones
    // (USE_FRAMEWORKS=static for `pod install`).
    ['@react-native-firebase/app', { ios: { disableSPM: true } }],
    './plugins/withFirebaseStart',
    // English and Bangla: lets Android 13+ list the app in the per-app language settings (task P2-06).
    ['expo-localization', { supportedLocales: { ios: ['en', 'bn'], android: ['en', 'bn'] } }],
    // SQLCipher build: without `useSQLCipher` PRAGMA key does nothing and raises no error (doc 05).
    ['expo-sqlite', { useSQLCipher: true }],
    // Fonts embedded at build time (decision D12). Sources and licences: assets/fonts/LICENSES/.
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Noto Sans Bengali',
              fontDefinitions: [
                { path: './assets/fonts/NotoSansBengali-Regular.ttf', weight: 400 },
                { path: './assets/fonts/NotoSansBengali-Medium.ttf', weight: 500 },
                { path: './assets/fonts/NotoSansBengali-SemiBold.ttf', weight: 600 },
                { path: './assets/fonts/NotoSansBengali-Bold.ttf', weight: 700 },
              ],
            },
            {
              fontFamily: 'Plus Jakarta Sans',
              path: './assets/fonts/PlusJakartaSans-Variable.ttf',
              fontDefinitions: [{ weight: 400 }, { weight: 500 }, { weight: 600 }, { weight: 700 }],
            },
            {
              fontFamily: 'El Messiri',
              path: './assets/fonts/ElMessiri-Variable.ttf',
              fontDefinitions: [{ weight: 400 }, { weight: 500 }, { weight: 600 }, { weight: 700 }],
            },
            // All Arabic: one weight, never synthesised bold.
            {
              fontFamily: 'Bustandeen Naskh',
              fontDefinitions: [
                { path: './assets/fonts/BustandeenNaskh-Regular.ttf', weight: 400 },
              ],
            },
          ],
        },
        ios: {
          fonts: [
            './assets/fonts/NotoSansBengali-Regular.ttf',
            './assets/fonts/NotoSansBengali-Medium.ttf',
            './assets/fonts/NotoSansBengali-SemiBold.ttf',
            './assets/fonts/NotoSansBengali-Bold.ttf',
            './assets/fonts/PlusJakartaSans-Variable.ttf',
            './assets/fonts/ElMessiri-Variable.ttf',
            './assets/fonts/BustandeenNaskh-Regular.ttf',
          ],
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        // Splash background = the theme's `void` token in each theme, so there is no colour flash
        // when the app draws its first frame (task P2-02). Literals because Expo's config loader
        // cannot import src/theme/tokens.ts; a test keeps them equal to the tokens.
        backgroundColor: '#EDEFE2',
        image: './assets/images/splash-icon.png',
        imageWidth: 120,
        dark: {
          // The same picture as above, so it is not packed a second time.
          backgroundColor: '#0A0907',
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
