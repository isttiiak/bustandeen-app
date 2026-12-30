import type { TFunction } from 'i18next';

import type { ThemeMode } from '@/theme/resolve';

/** The themes a person can choose, with their names. */
export function themeModes(t: TFunction): { value: ThemeMode; label: string }[] {
  return [
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'night', label: t('app.themeNight') },
    { value: 'sand', label: t('app.themeSand') },
    { value: 'light', label: t('settings.themeLight') },
    { value: 'system', label: t('app.themeSystem') },
    { value: 'daylight', label: t('app.themeDaylight') },
  ];
}
