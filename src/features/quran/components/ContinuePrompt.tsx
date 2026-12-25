import { useTranslation } from 'react-i18next';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Dialog } from '@/ui/Overlays';

import { nameOf } from '../logic/names';

/** "Continue reading?" (web `ReaderResumePrompt`): from the āyah the surah was left at, or from its start. Closed with the
 *  phone's back button, it keeps the saved place until the reading moves on. */
export function ContinuePrompt({
  surah,
  ayah,
  onContinue,
  onStartOver,
  onClose,
}: {
  surah: number;
  /** Null: nothing to ask. */
  ayah: number | null;
  onContinue: (ayah: number) => void;
  onStartOver: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  if (ayah === null) return null;
  return (
    <Dialog
      visible
      onClose={onClose}
      title={t('quranReader.continueReading')}
      message={t('app.quran.leftAt', { name: nameOf(surah, lang), n: digits(ayah, lang) })}
      actions={[
        {
          label: t('quranReader.continue'),
          variant: 'primary',
          onPress: () => onContinue(ayah),
          testID: 'continue-reading',
        },
        { label: t('quranReader.startOver'), onPress: onStartOver, testID: 'start-over' },
      ]}
    />
  );
}
