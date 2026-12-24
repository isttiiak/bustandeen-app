import { SignUpScreen } from '@/features/auth/screens/SignUpScreen';

export default function SignUpRoute() {
  return <SignUpScreen />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
