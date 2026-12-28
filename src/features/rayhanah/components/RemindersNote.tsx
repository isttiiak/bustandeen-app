import { useTranslation } from 'react-i18next';

import { useAccountGender } from '@/features/auth/profile';
import { Text } from '@/ui/Text';

import { useDiscreet } from '../hooks/useRayhanahExcuse';

/** Beside the suhoor and iftar reminders, for a sister: they come on her days too. The reminders themselves know nothing
 *  of her days (rule 7), so the settings screens pass this in. Not in discreet mode: the line would be a hint. */
export function RemindersNote() {
  return useAccountGender() === 'female' ? <Note /> : null;
}

/** Her setting is read for a sister only. */
function Note() {
  const { t } = useTranslation();
  if (useDiscreet()) return null;
  return (
    <Text variant="small" tone="muted" fullWidth testID="reminders-her-days">
      {t('app.reminders.herDays')}
    </Text>
  );
}
