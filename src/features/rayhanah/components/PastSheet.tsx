import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { addDays } from '@/lib/days';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { FORGOTTEN, pastBody, spanProblem, type PastAnswer } from '../logic/answers';
import type { PastBody } from '../logic/writes';
import type { CycleRecord, EndMark, EpisodeType, School, StartMark } from '../types';
import { DateField } from './DayField';
import { EndQuestions, QuestionSheet, StartQuestions, TypePick, Why } from './Questions';
import { SchoolQuestion } from './School';

interface Props {
  record: CycleRecord;
  today: string;
  onAdd: (body: PastBody) => void;
}

/** "Log a past period": both dates, and before or after which prayer, which she may have forgotten (web
 *  `CyclePastPeriodDialog`). */
export function PastSheet({
  visible,
  onClose,
  ...props
}: Props & { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <QuestionSheet
      visible={visible}
      onClose={onClose}
      title={t('rayhanah.history.past')}
      icon={<Icon name="calendar" size={24} color="pink" />}
      testID="past-sheet"
    >
      <PastForm {...props} />
    </QuestionSheet>
  );
}

const markOf = <M extends object>(a: PastAnswer<M>): M | null => (a === FORGOTTEN ? null : a);

function PastForm({ record, today, onAdd }: Props) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<School | null>(null);
  const [type, setType] = useState<EpisodeType>('hayd');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [start, setStart] = useState<PastAnswer<StartMark>>(null);
  const [end, setEnd] = useState<PastAnswer<EndMark>>(null);
  if (!record.schoolChosen && !chosen) return <SchoolQuestion onContinue={setChosen} />;

  const school = chosen ?? record.school;
  const yesterday = addDays(today, -1);
  const problem = startDate && endDate && spanProblem(record.logs, startDate, endDate, today);
  const body = pastBody({ type, startDate, endDate, start, end }, school, today, chosen);
  return (
    <>
      <TypePick value={type} onChange={setType} />
      {/* An answer belongs to its day: another date needs a new one. */}
      <DateField
        label={t('rayhanah.past.started')}
        value={startDate}
        onChange={(d) => {
          setStartDate(d);
          setStart(null);
        }}
        max={yesterday}
        today={today}
        testID="past-start"
      />
      {startDate ? (
        <StartQuestions
          school={school}
          value={markOf(start)}
          onChange={setStart}
          forgotten={{ chosen: start === FORGOTTEN, onChoose: () => setStart(FORGOTTEN) }}
        />
      ) : null}
      <DateField
        label={t('rayhanah.past.ended')}
        value={endDate}
        onChange={(d) => {
          setEndDate(d);
          setEnd(null);
        }}
        min={startDate ?? undefined}
        max={yesterday}
        today={today}
        testID="past-end"
      />
      {endDate ? (
        <EndQuestions
          school={school}
          value={markOf(end)}
          onChange={setEnd}
          forgotten={{ chosen: end === FORGOTTEN, onChoose: () => setEnd(FORGOTTEN) }}
        />
      ) : null}
      {startDate || endDate ? <Why /> : null}
      {problem ? (
        <Text variant="small" tone="danger" fullWidth accessibilityRole="alert">
          {t(`rayhanah.dates.${problem}`)}
        </Text>
      ) : null}
      <View className="gap-2">
        <Button
          label={t('rayhanah.past.add')}
          fill
          disabled={!body || !!problem}
          onPress={() => {
            if (body) onAdd(body);
          }}
          testID="past-add"
        />
        <Text variant="small" tone="muted" fullWidth className="text-center">
          {t('rayhanah.past.note')}
        </Text>
      </View>
    </>
  );
}
