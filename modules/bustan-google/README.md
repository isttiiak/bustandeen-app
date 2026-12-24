# bustan-google

"Sign in with Google" on Android, over Android Credential Manager (decision D44). It returns Google's ID token to
`src/platform/googleSignIn.ts`, which gives it to the Firebase SDK. Nothing is stored or logged.

The Google button only shows when the build has a `default_web_client_id` resource, which Firebase's config file
generates once Google is enabled as a sign-in provider and the app's signing fingerprints are registered.
