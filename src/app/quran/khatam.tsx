import { KhatamScreen } from '@/features/quran/screens/KhatamScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function KhatamRoute() {
  const go = useQuranNav();
  return <KhatamScreen onBack={go.back} onRead={go.readKhatam} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
