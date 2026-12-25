import { SurahListScreen } from '@/features/quran/screens/SurahListScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function SurahsRoute() {
  const go = useQuranNav();
  return <SurahListScreen onBack={go.back} onOpen={go.open} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
