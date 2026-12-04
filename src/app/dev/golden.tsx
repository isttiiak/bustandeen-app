import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Development only (task P2-09). Same dead-branch rule as the gallery: not in a production bundle.
const Golden: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a dead branch in production
    require('@/features/dev/golden/GoldenScreen').GoldenScreen
  : null;

export default function GoldenRoute() {
  return Golden ? <Golden /> : <Redirect href="/" />;
}
