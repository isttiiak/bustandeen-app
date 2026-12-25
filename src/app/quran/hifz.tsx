import { HifzScreen } from '@/features/hifz/screens/HifzScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function HifzRoute() {
  const go = useQuranNav();
  return <HifzScreen onBack={go.back} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
