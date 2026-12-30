// iOS: starts Firebase when the app opens. @react-native-firebase/app 26 looks for a line that Expo SDK 58 has moved
// out of AppDelegate.swift, and then leaves the start out with only a warning. Without it every sign-in call fails.
// Remove this plugin when the library adds the line itself: a prebuild then no longer prints that warning.
const { withAppDelegate } = require('expo/config-plugins');

const START = 'FirebaseApp.configure()';
const IMPORT = 'import FirebaseCore';
const OPENING = /didFinishLaunchingWithOptions launchOptions:[^{]*\{\n/;

function addFirebaseStart(source) {
  if (source.includes(START)) return source;
  // Better no build than an app in which nobody can sign in.
  if (!OPENING.test(source)) throw new Error('withFirebaseStart: AppDelegate.swift has changed');
  const started = source.replace(OPENING, (opening) => `${opening}    ${START}\n`);
  return started.includes(IMPORT) ? started : `${IMPORT}\n${started}`;
}

module.exports = (config) =>
  withAppDelegate(config, (mod) => {
    mod.modResults.contents = addFirebaseStart(mod.modResults.contents);
    return mod;
  });
module.exports.addFirebaseStart = addFirebaseStart;
