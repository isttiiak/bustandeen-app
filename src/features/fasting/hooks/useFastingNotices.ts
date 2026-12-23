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
    if (haramRefused.length > 0) {
      toast.show(t('fasting.toast.haramDay'), 'warning');
      fastingWrites().dismissHaramRefused();
    }
    if (dropped > 0) {
      toast.show(t('fasting.toast.saveFail'), 'warning');
      fastingWrites().dismissDropped();
    }
  }, [haramRefused, dropped, toast, t]);
}
