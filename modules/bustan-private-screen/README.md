# bustan-private-screen

Keeps a page out of screenshots, screen recordings and the recent-apps picture on Android (`FLAG_SECURE`). Used through
`src/platform/privateScreen.ts`. React Native's modals copy the flag when they open, so sheets over the page are covered.
It is not a lock: whoever holds the unlocked phone can still open the page.

iOS has no such switch, so there is no iOS part.
