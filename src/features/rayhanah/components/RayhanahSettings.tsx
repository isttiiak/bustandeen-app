import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  SettingSheet,
  SettingsGroup,
  SettingsRow,
  SwitchSetting,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { Button } from '@/ui/Button';
import { OfflineNote } from '@/ui/Layout';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import type { CycleRecord, School } from '../types';
import { DateField } from './DayField';
import { SchoolChoices } from './School';

export interface RayhanahSettingsProps {
  record: CycleRecord;
  today: string;
  discreet: boolean;
  flowers: boolean;
  /** Pregnancy mode needs a connection. */
  offline: boolean;
  busy: boolean;
  onBack: () => void;
  onSchool: (school: School) => void;
  onDiscreet: (on: boolean) => void;
  onFlowers: (on: boolean) => void;
  /** The expected date, or null to turn it off. */
  onPregnancy: (dueDate: string | null) => void;
}

/** Rayhanah settings (P8-07), with pregnancy mode (owner, 2026-12-28), in the order of Fasting settings: what others
 *  can see first (owner, 2026-12-30). */
export function RayhanahSettings({ record, today, discreet, ...p }: RayhanahSettingsProps) {
  const { t } = useTranslation();
  const lang = useLang();
  const [school, setSchool] = useState(false);
  const [asking, setAsking] = useState(false);
  const [due, setDue] = useState<string | null>(null);
  const { pregnancy } = record;
  return (
    <Screen scroll testID="rayhanah-settings-page">
      <PageHead title={t('rayhanah.settings')} onBack={p.onBack} />
      {p.offline ? <OfflineNote message={t('salatTracker.needsConnection')} /> : null}
      <SettingsGroup title={t('app.rayhanahSettings.privacy')}>
        <SwitchSetting
          icon="lock"
          title={t('rayhanah.discreet.title')}
          detail={t('rayhanah.discreet.note')}
          value={discreet}
          onChange={p.onDiscreet}
          testID="setting-discreet"
        />
        <SwitchSetting
          icon="calendar"
          title={t('rayhanah.flowers.title')}
          detail={t('rayhanah.flowers.note')}
          value={p.flowers}
          onChange={p.onFlowers}
          testID="setting-flowers"
        >
          <Text variant="small" tone={discreet ? 'gold' : 'muted'} fullWidth>
            {t(discreet ? 'rayhanah.flowers.hidden' : 'rayhanah.flowers.always')}
          </Text>
        </SwitchSetting>
      </SettingsGroup>
      <SettingsGroup title={t('app.rayhanahSettings.mine')}>
        <SettingsRow
          icon="scale"
          title={t('rayhanah.school.title')}
          value={`${t(`rayhanah.${record.school}`)} · ${t(`rayhanah.school.${record.school}Note`)}`}
          onPress={() => setSchool(true)}
          testID="setting-school"
        />
        <SwitchSetting
          icon="heart"
          title={t('rayhanah.pregnant.title')}
          detail={t('rayhanah.pregnant.note')}
          value={!!pregnancy || asking}
          disabled={p.busy || p.offline}
          onChange={(on) => {
            setAsking(on);
            setDue(null);
            if (!on && pregnancy) p.onPregnancy(null);
          }}
          testID="setting-pregnant"
        >
          {pregnancy?.dueDate ? (
            <Text variant="small" tone="emerald">
              {t('rayhanah.dueDate', { date: dayText(pregnancy.dueDate, lang, true) })}
            </Text>
          ) : asking ? (
            <View className="gap-3">
              <DateField
                label={t('rayhanah.pregnant.due')}
                value={due}
                onChange={setDue}
                // It may have passed by a few weeks.
                min={addDays(today, -28)}
                max={addDays(today, 294)}
                today={today}
                testID="due-date"
              />
              <Button
                label={t('rayhanah.save')}
                fill
                disabled={!due}
                loading={p.busy}
                onPress={() => p.onPregnancy(due)}
                testID="due-save"
              />
            </View>
          ) : null}
        </SwitchSetting>
      </SettingsGroup>
      <SettingSheet
        visible={school}
        onClose={() => setSchool(false)}
        title={t('rayhanah.school.title')}
        note={t('rayhanah.school.why')}
      >
        <SchoolChoices
          value={record.school}
          onChange={(s) => {
            if (!record.schoolChosen || s !== record.school) p.onSchool(s);
          }}
        />
      </SettingSheet>
    </Screen>
  );
}
