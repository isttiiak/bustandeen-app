import { useLocalSearchParams } from 'expo-router';

import { partFrom, SpecialScreen } from '@/features/quran/screens/SpecialScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function SpecialRoute() {
  const go = useQuranNav();
  const { part } = useLocalSearchParams<{ part?: string }>();
  return <SpecialScreen onBack={go.back} onOpen={go.open} first={partFrom(part)} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
