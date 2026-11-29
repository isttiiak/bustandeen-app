import { SignInScreen } from '@/features/auth/screens/SignInScreen';

export default function SignInRoute() {
  return <SignInScreen />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
