import { useLocalSearchParams } from 'expo-router';

import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { spotFrom, useQuranNav } from '@/features/quran/useQuranNav';

export default function ReadRoute() {
  const go = useQuranNav();
  const params = useLocalSearchParams<{ surah: string; start?: string; dua?: string }>();
  return (
    <ReaderScreen
      key={`${params.surah}:${params.start ?? ''}:${params.dua ?? ''}`}
      spot={spotFrom(params)}
      onBack={go.back}
    />
  );
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
