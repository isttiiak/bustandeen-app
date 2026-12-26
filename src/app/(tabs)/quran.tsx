import { QuranHomeScreen } from '@/features/quran/screens/QuranHomeScreen';
import { useQuranNav } from '@/features/quran/useQuranNav';

export default function QuranTab() {
  const go = useQuranNav();
  return (
    <QuranHomeScreen
      onBrowse={go.surahs}
      onSaved={go.saved}
      onSpecial={go.special}
      onHifz={go.hifz}
      onListen={go.listen}
      onOpen={go.open}
      onKhatam={go.khatam}
      onReadKhatam={go.readKhatam}
    />
  );
}

// A crash on this screen shows the error screen here, keeping the rest of the app around it.
export { ErrorScreen as ErrorBoundary } from '@/features/errors/ErrorScreen';
