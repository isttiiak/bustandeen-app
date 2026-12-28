import { RayhanahScreen } from '@/features/rayhanah/screens/RayhanahScreen';

export default RayhanahScreen;

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
