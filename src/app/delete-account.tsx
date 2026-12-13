import { DeleteAccountScreen } from '@/features/auth/screens/DeleteAccountScreen';

export default function DeleteAccountRoute() {
  return <DeleteAccountScreen />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
