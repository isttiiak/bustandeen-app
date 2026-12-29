import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type RefreshControlProps } from 'react-native';

import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { OfflineNote } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import type { RamadanPlan } from '../logic/expected';
import { endedLately, excusesOn } from '../logic/record';
import type { CycleLog, CycleRecord, School } from '../types';
import { SchoolQuestion } from './School';
import { DaysCard } from './DaysCard';
import { RamadanPlanCard } from './ExpectedCards';
import { RayhanahArch, type ArchActions } from './RayhanahArch';
import { RayhanahCalendar } from './RayhanahCalendar';
import { EndedLately, FastsCard, HistoryCard, LastDayCard, type FastsShown } from './RayhanahCards';

export interface RayhanahPageProps extends ArchActions {
  /** Undefined until her days have been read once on this phone. */
  record: CycleRecord | undefined;
  today: string;
  name: string | null;
  /** The last read failed; what is shown was saved earlier. */
  offline: boolean;
  /** Changes not on the server yet. */
  waiting: boolean;
  /** A correction is on its way. */
  busy: boolean;
  fasts: FastsShown | null;
  /** Her expected days in a Ramadan that is near. */
  plan: RamadanPlan | null;
  /** Days until the next Ramadan; null while it runs. */
  ramadanIn: number | null;
  onBack: () => void;
  onSettings: () => void;
  onSchool: (school: School) => void;
  onAgain: () => void;
  onReopen: (log: CycleLog) => void;
  onEdit: (log: CycleLog) => void;
  onPast: () => void;
  onFasting: () => void;
  /** Fertile days on the calendar, her choice. */
  fertile: boolean;
  onFertile: (on: boolean) => void;
  refreshControl?: ReactElement<RefreshControlProps>;
}

/** Her page as approved in the pictures of 2026-12-28 (P8-04). Drawn from what it is given: no reads or writes here. */
export function RayhanahPage({ record, today, name, busy, ...p }: RayhanahPageProps) {
  const { t } = useTranslation();
  const lately = record ? endedLately(record, today) : null;
  const excused = !!record?.active && excusesOn(record.active, today);
  const { onStart, onEnd, onStillGoing, onLastDay, onEditActive } = p;
  return (
    <Screen
      scroll
      refreshControl={p.refreshControl}
      note={
        p.offline && record ? (
          <OfflineNote message={t(p.waiting ? 'salatWrites.offline' : 'rayhanah.edit.offline')} />
        ) : null
      }
      testID="rayhanah-page"
    >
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
          {t('rayhanah.title')}
        </Text>
        <IconButton
          icon="sliders"
          label={t('rayhanah.settings')}
          onPress={p.onSettings}
          testID="rayhanah-settings"
        />
      </View>
      {record ? (
        <>
          <RayhanahArch
            record={record}
            today={today}
            name={name}
            busy={busy}
            {...{ onStart, onEnd, onStillGoing, onLastDay, onEditActive }}
          />
          {!record.schoolChosen && record.logs.length > 0 ? (
            <Card className="p-4">
              <SchoolQuestion onContinue={p.onSchool} />
            </Card>
          ) : null}
          <LastDayCard record={record} today={today} busy={busy} onSave={onLastDay} />
          {lately ? (
            <EndedLately log={lately} busy={busy} onReopen={() => p.onReopen(lately)} />
          ) : null}
          {/* On an excused day it stands high; otherwise it is only to look up, at the end. */}
          {excused ? <DaysCard excused /> : null}
          {record.logs.length > 0 ? (
            <RayhanahCalendar
              record={record}
              today={today}
              fertile={p.fertile}
              onFertile={p.onFertile}
            />
          ) : null}
          {p.plan ? <RamadanPlanCard plan={p.plan} today={today} /> : null}
          {p.fasts ? (
            <FastsCard fasts={p.fasts} ramadanIn={p.ramadanIn} onOpen={p.onFasting} />
          ) : null}
          <HistoryCard
            record={record}
            today={today}
            canEdit={!p.offline}
            onEdit={p.onEdit}
            onPast={p.onPast}
          />
          {excused ? null : <DaysCard excused={false} />}
        </>
      ) : p.offline ? (
        <Card className="items-center gap-3 p-6">
          <Text className="text-center">{t('rayhanah.loadError')}</Text>
          <Button label={t('rayhanah.tryAgain')} center onPress={p.onAgain} />
        </Card>
      ) : (
        <Skeleton height={320} radius={20} />
      )}
    </Screen>
  );
}
