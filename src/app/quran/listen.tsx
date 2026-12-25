import { ListenScreen } from '@/features/quran/screens/ListenScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function ListenRoute() {
  const go = useQuranNav();
  return <ListenScreen onBack={go.back} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
