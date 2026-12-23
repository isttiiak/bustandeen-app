import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/ui/Overlays';

import { fastingWrites } from '../store';
import { useFastingWrites } from './useFastingWrites';

/** A fasting change the server refused for good: say so once; a ḥarām day is told as that. */
export function useFastingNotices(): void {
  const { t } = useTranslation();
  const toast = useToast();
  const { dropped, haramRefused } = useFastingWrites();
  useEffect(() => {
    // Home stays mounted under the Fasting page: the first screen to run says it, the other finds it dismissed.
    const left = fastingWrites().get();
    if (haramRefused.length > 0 && left.haramRefused.length > 0) {
      toast.show(t('fasting.toast.haramDay'), 'warning');
      fastingWrites().dismissHaramRefused();
    }
    if (dropped > 0 && left.dropped > 0) {
      toast.show(t('fasting.toast.saveFail'), 'warning');
      fastingWrites().dismissDropped();
    }
  }, [haramRefused, dropped, toast, t]);
}
