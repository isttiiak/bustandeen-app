import { useLocalSearchParams } from 'expo-router';

import { ShareScreen } from '@/features/quran/screens/ShareScreen';
import { spotFrom, useQuranNav } from '@/features/quran/useQuranNav';

export default function ShareRoute() {
  const go = useQuranNav();
  const { surah, ayah } = useLocalSearchParams<{ surah: string; ayah?: string }>();
  const spot = spotFrom({ surah, start: ayah });
  return <ShareScreen spot={{ surah: spot.surah, ayah: spot.ayah ?? 1 }} onBack={go.back} />;
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
