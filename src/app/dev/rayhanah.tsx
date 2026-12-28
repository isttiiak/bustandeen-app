import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Development only (task P8-04). Same dead-branch rule as the gallery: not in a production bundle.
const Preview: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay a dead branch in production
    require('@/features/rayhanah/dev/RayhanahPreview').RayhanahPreview
  : null;

export default function RayhanahPreviewRoute() {
  return Preview ? <Preview /> : <Redirect href="/" />;
}
