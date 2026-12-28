import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Switch } from '@/ui/Inputs';
import { OfflineNote } from '@/ui/Layout';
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

function SwitchCard({
  title,
  note,
  value,
  onChange,
  disabled,
  testID,
  children,
}: {
  title: string;
  note: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  testID: string;
  children?: ReactNode;
}) {
  return (
    <Card className="gap-2 p-4">
      <View className="flex-row items-center gap-3">
        <Text variant="lead" display weight="bold" className="flex-1">
          {title}
        </Text>
        <Switch
          label={title}
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          testID={testID}
        />
      </View>
      <Text variant="small" tone="muted" fullWidth>
        {note}
      </Text>
      {children}
    </Card>
  );
}

/** Rayhanah settings (P8-07), as in the approved pictures, with pregnancy mode added (owner, 2026-12-28). */
export function RayhanahSettings({ record, today, discreet, ...p }: RayhanahSettingsProps) {
  const { t } = useTranslation();
  const lang = useLang();
  const [asking, setAsking] = useState(false);
  const [due, setDue] = useState<string | null>(null);
  const { pregnancy } = record;
  return (
    <Screen scroll testID="rayhanah-settings-page">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={p.onBack} />
        <Text
          variant="title"
          display
          weight="bold"
          fullWidth
          className="flex-1 text-center"
          accessibilityRole="header"
        >
          {t('rayhanah.settings')}
        </Text>
        <View className="w-tap" />
      </View>
      {p.offline ? <OfflineNote message={t('salatTracker.needsConnection')} /> : null}
      <Card className="gap-3 p-4">
        <Text variant="lead" display weight="bold">
          {t('rayhanah.school.title')}
        </Text>
        <SchoolChoices
          value={record.schoolChosen ? record.school : null}
          onChange={(s) => {
            if (!record.schoolChosen || s !== record.school) p.onSchool(s);
          }}
        />
      </Card>
      <SwitchCard
        title={t('rayhanah.discreet.title')}
        note={t('rayhanah.discreet.note')}
        value={discreet}
        onChange={p.onDiscreet}
        testID="setting-discreet"
      />
      <SwitchCard
        title={t('rayhanah.flowers.title')}
        note={t('rayhanah.flowers.note')}
        value={p.flowers}
        onChange={p.onFlowers}
        testID="setting-flowers"
      >
        <Text variant="small" tone={discreet ? 'gold' : 'muted'} fullWidth>
          {t(discreet ? 'rayhanah.flowers.hidden' : 'rayhanah.flowers.always')}
        </Text>
      </SwitchCard>
      <SwitchCard
        title={t('rayhanah.pregnant.title')}
        note={t('rayhanah.pregnant.note')}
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
          <>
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
          </>
        ) : null}
      </SwitchCard>
    </Screen>
  );
}
