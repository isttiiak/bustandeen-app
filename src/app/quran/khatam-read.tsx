import { KhatamReader } from '@/features/quran/screens/KhatamReader';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function KhatamReadRoute() {
  const go = useQuranNav();
  return <KhatamReader onBack={go.back} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
