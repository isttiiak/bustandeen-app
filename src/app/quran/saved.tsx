import { SavedScreen } from '@/features/quran/screens/SavedScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function SavedRoute() {
  const go = useQuranNav();
  return <SavedScreen onBack={go.back} onBrowse={go.surahs} onDuas={go.duas} onOpen={go.open} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
