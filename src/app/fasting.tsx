import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Development only while the page is a prototype on sample data (task P7-05). Same dead-branch rule as the
// gallery: not in a production bundle. The real page replaces this in P7-06 / P7-07.
const Page: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a dead branch in production
    require('@/features/fasting/screens/FastingScreen').FastingScreen
  : null;

export default function FastingRoute() {
  return Page ? <Page /> : <Redirect href="/" />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
