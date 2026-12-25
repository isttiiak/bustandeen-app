import { useTranslation } from 'react-i18next';

import type { Lang } from '@/lib/i18n';
import { copyText } from '@/platform/clipboard';
import { useToast } from '@/ui/Overlays';

import { nameOf } from '../logic/names';
import { copyOf } from '../logic/readerText';

/** Copies an āyah with its reference, and says so. */
export function useCopyAyah(): (surah: number, ayah: number) => void {
  const { t, i18n } = useTranslation();
  const { show } = useToast();
  return (surah, ayah) => {
    copyText(copyOf({ surah, ayah }, nameOf(surah, i18n.language as Lang)));
    show(t('shareAyah.copied'), 'success');
  };
}
