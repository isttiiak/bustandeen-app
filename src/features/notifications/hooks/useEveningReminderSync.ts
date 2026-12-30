import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { setReminders } from '@/platform/reminders';

import { useEveningReminder } from '../store';

/**
 * Keeps the evening reminder to fill in the trackers right (owner, 2026-12-31). Mounted once at the root. One alarm that
 * repeats by itself, so it also comes when the app is not opened for long. It says the same to everyone on every day: nothing
 * about what is filled in, and nothing that tells a Rayhanah day (rule 7).
 */
export function EveningReminder(): null {
  const { t } = useTranslation();
  const { on, at } = useEveningReminder();
  useEffect(() => {
    setReminders(
      'evening',
      on
        ? [
            {
              id: 'daily',
              fireAt: { hour: Math.floor(at / 60), minute: at % 60 },
              title: t('app.eveningReminder.title'),
              body: t('app.eveningReminder.body'),
            },
          ]
        : [],
      { channelName: t('app.eveningReminder.name') }
    ).catch((e: unknown) =>
      console.error('Evening reminder not set', e instanceof Error ? e.name : 'unknown')
    );
  }, [on, at, t]);
  return null;
}
