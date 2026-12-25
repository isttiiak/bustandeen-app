import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { OfflineNote } from '@/ui/Layout';

import type { Downloads } from '../logic/downloads';

/** How much of something is there. The numbers stand beside it, so a screen reader skips it. */
export function DownloadBar({ part }: { part: number }) {
  const width = Math.min(1, Math.max(0, part)) * 100;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-1.5 overflow-hidden rounded-full bg-ink/10"
    >
      <View
        className="h-full rounded-full bg-emerald"
        // A little is still seen.
        style={{ width: `${width > 0 ? Math.max(1.5, width) : 0}%` }}
      />
    </View>
  );
}

/** Why nothing moves. */
export function HeldNote({ held }: { held: Downloads['held'] }) {
  const { t } = useTranslation();
  if (!held) return null;
  return (
    <OfflineNote
      message={t(`app.downloads.held.${held}`)}
      icon={held === 'full' ? 'warning' : 'offline'}
    />
  );
}
