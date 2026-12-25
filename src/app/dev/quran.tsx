import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Development only (task P6-02). Same dead-branch rule as the gallery: not in a production bundle.
const Prototype: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a dead branch in production
    require('@/features/quran/dev/QuranPrototype').QuranPrototype
  : null;

export default function QuranPrototypeRoute() {
  return Prototype ? <Prototype /> : <Redirect href="/" />;
}
