import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import type { School } from '../types';
import { Choice } from './Choice';

export function SchoolChoices({
  value,
  onChange,
}: {
  /** Null: she has not chosen, so none is marked. */
  value: School | null;
  onChange: (school: School) => void;
}) {
  const { t } = useTranslation();
  return (
    <View
      className="gap-2"
      accessibilityRole="radiogroup"
      accessibilityLabel={t('rayhanah.school.ask')}
    >
      <Choice
        title={t('rayhanah.hanafi')}
        detail={t('rayhanah.school.hanafiNote')}
        on={value === 'hanafi'}
        onPress={() => onChange('hanafi')}
        testID="school-hanafi"
      />
      <Choice
        title={t('rayhanah.majority')}
        detail={t('rayhanah.school.majorityNote')}
        on={value === 'majority'}
        onPress={() => onChange('majority')}
        testID="school-majority"
      />
    </View>
  );
}

/** "Which school do you follow?", asked once and with no default before the first period is noted: it decides the longest
 *  days and the questions about the first and last day (web `RayhanahSchoolQuestion`). */
export function SchoolQuestion({ onContinue }: { onContinue: (school: School) => void }) {
  const { t } = useTranslation();
  const [school, setSchool] = useState<School | null>(null);
  return (
    <View className="gap-3" testID="school-question">
      <Text variant="lead" display weight="bold">
        {t('rayhanah.school.ask')}
      </Text>
      <Text variant="small" tone="muted" fullWidth>
        {t('rayhanah.school.why')}
      </Text>
      <SchoolChoices value={school} onChange={setSchool} />
      <Button
        label={t('rayhanah.school.continue')}
        fill
        disabled={school === null}
        onPress={() => {
          if (school) onContinue(school);
        }}
        testID="school-continue"
      />
      <Text variant="small" tone="muted" fullWidth className="text-center">
        {t('rayhanah.school.later')}
      </Text>
    </View>
  );
}
