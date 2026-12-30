import { SettingsSectionScreen } from '@/features/settings/screens/SettingsSectionScreen';

export default SettingsSectionScreen;

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
