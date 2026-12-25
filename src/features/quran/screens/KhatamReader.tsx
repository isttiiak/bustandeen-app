import { useState } from 'react';

import type { AyahSpot } from '@/content/quran/text';
import { useCacheOwner } from '@/lib/query';

import { useQuranSummary } from '../hooks/useQuranSummary';
import { khatamAt } from '../logic/khatam';
import { KhatamScreen } from './KhatamScreen';
import { ReaderScreen } from './ReaderScreen';

/** The reader at the khatam's own place. Only a khatam that was begun can be read in; otherwise its page is shown. */
export function KhatamReader({ onBack }: { onBack: () => void }) {
  // Another account has a khatam of its own, or none.
  const owner = useCacheOwner();
  return <AtItsPlace key={owner ?? 'guest'} onBack={onBack} />;
}

function AtItsPlace({ onBack }: { onBack: () => void }) {
  const { data } = useQuranSummary();
  // Taken once: the khatam moves on with the reading, and the reader must not be opened anew.
  const [spot, setSpot] = useState<AyahSpot | null>(null);
  const at = data ? khatamAt(data.profile) : null;
  if (!spot && at?.started) setSpot(at.next);
  if (spot) return <ReaderScreen khatam spot={spot} onBack={onBack} />;
  // Once it is begun there, the summary says so, and the reader opens.
  return <KhatamScreen onBack={onBack} onRead={() => undefined} />;
}
