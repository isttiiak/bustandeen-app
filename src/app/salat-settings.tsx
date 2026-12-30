import { SalatSettingsScreen } from '@/features/salat/screens/SalatSettingsScreen';

export default SalatSettingsScreen;

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
