import { readFileSync } from 'node:fs';

const { addFirebaseStart } = jest.requireActual<{ addFirebaseStart: (source: string) => string }>(
  '../../plugins/withFirebaseStart'
);

// The start file as Expo SDK 58 writes it, shortened.
const START_FILE = `internal import Expo
import FirebaseCore

class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
  }
}
`;

describe('Firebase start on iOS', () => {
  it('comes first when the app opens, once, also when it runs again', () => {
    const once = addFirebaseStart(START_FILE);
    expect(once).toContain(
      ') -> Bool {\n    FirebaseApp.configure()\n    let delegate = ReactNativeDelegate()'
    );
    expect(addFirebaseStart(once)).toBe(once);
    expect(once.match(/import FirebaseCore/g)).toHaveLength(1);
  });

  it('adds the import when it is missing', () => {
    const source = START_FILE.replace('import FirebaseCore\n', '');
    expect(addFirebaseStart(source)).toMatch(/^import FirebaseCore\n/);
  });

  it('stops the build when the start file has changed, instead of leaving sign-in broken', () => {
    expect(() => addFirebaseStart('class AppDelegate {}')).toThrow('AppDelegate.swift has changed');
  });

  it('is in the app config', () => {
    expect(readFileSync('app.config.ts', 'utf8')).toContain("'./plugins/withFirebaseStart'");
  });
});
