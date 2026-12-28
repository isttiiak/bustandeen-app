import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import type { LogEdit } from '../api/record';
import { endAnswered, spanProblem, startAnswered } from '../logic/answers';
import { dayText } from '../logic/dayText';
import type { CycleLog, CycleRecord, EndMark, School, StartMark } from '../types';
import { DateField } from './DayField';
import { spanText } from './RayhanahCards';
import { EndQuestions, QuestionSheet, StartQuestions, Why } from './Questions';
import { SchoolQuestion } from './School';

interface Props {
  record: CycleRecord;
  log: CycleLog;
  today: string;
  busy: boolean;
  /** Her school, when she was never asked: the questions about the days depend on it. */
  onSchool: (school: School) => void;
  onSave: (edit: LogEdit) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** "Edit this cycle": its dates, opening it again, or deleting it (web `CycleEditModal`). */
export function EditSheet({ log, ...props }: Omit<Props, 'log'> & { log: CycleLog | null }) {
  const { t } = useTranslation();
  return (
    <QuestionSheet
      visible={!!log}
      onClose={props.onClose}
      title={t('rayhanah.edit.title')}
      icon={<Icon name="pencil" size={22} color="pink" />}
      testID="edit-sheet"
    >
      {log ? <EditForm key={log.startDate} log={log} {...props} /> : null}
    </QuestionSheet>
  );
}

function EditForm({ record, log, today, busy, onSchool, onSave, onDelete, onClose }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const [start, setStart] = useState(log.startDate);
  const [end, setEnd] = useState(log.endDate);
  const [startMark, setStartMark] = useState<StartMark | null>(null);
  const [endMark, setEndMark] = useState<EndMark | null>(null);
  const [removing, setRemoving] = useState(false);
  const { school } = record;

  if (removing)
    return (
      <View className="gap-3" testID="delete-confirm">
        <Text variant="lead" display weight="bold">
          {t('rayhanah.remove.title')}
        </Text>
        <Text weight="bold" tone="pink">
          {log.endDate
            ? spanText(log.startDate, log.endDate, today, lang)
            : `${dayText(log.startDate, lang)} – ${t('rayhanah.history.ongoing')}`}
        </Text>
        <Text fullWidth>{t('rayhanah.remove.note')}</Text>
        <Button
          label={t('rayhanah.remove.yes')}
          variant="danger"
          fill
          loading={busy}
          onPress={onDelete}
          testID="delete-yes"
        />
        <Button
          label={t('common.cancel')}
          variant="secondary"
          fill
          onPress={() => setRemoving(false)}
        />
      </View>
    );

  // The answers belong to their day: a new day needs new ones, or the whole day would count as excused and hide a prayer
  // she owes. An end saved without an answer can get one.
  const startMoved = start !== log.startDate;
  const endMoved = end !== null && end !== log.endDate;
  const decides = end !== null && (!log.lastExcusedDay || end <= log.lastExcusedDay);
  const askEnd = decides && (endMoved || !log.endMark);
  const answered =
    (!startMoved || startAnswered(school, startMark)) &&
    (!askEnd || (!endMoved && !endMark) || endAnswered(endMark));
  const problem = spanProblem(record.logs, start, end, today, log);
  const changed = startMoved || end !== log.endDate || !!endMark;
  return (
    <>
      <Text variant="small" tone="muted" fullWidth>
        {t('rayhanah.edit.note')}
      </Text>
      <DateField
        label={t('rayhanah.startDate')}
        value={start}
        onChange={(d) => {
          setStart(d);
          setStartMark(null);
        }}
        max={today}
        today={today}
        testID="edit-start"
      />
      {startMoved && record.schoolChosen ? (
        <StartQuestions school={school} value={startMark} onChange={setStartMark} />
      ) : null}
      <View className="gap-2">
        <DateField
          label={t('rayhanah.endDate')}
          value={end}
          onChange={(d) => {
            setEnd(d);
            setEndMark(null);
          }}
          min={start}
          max={today}
          today={today}
          testID="edit-end"
        />
        {log.endDate && end ? (
          <Button
            label={t('rayhanah.edit.clear')}
            variant="quiet"
            onPress={() => {
              setEnd(null);
              setEndMark(null);
            }}
            testID="edit-clear"
          />
        ) : null}
        {log.endDate && !end ? (
          <Text variant="small" tone="pink" fullWidth accessibilityLiveRegion="polite">
            {t('rayhanah.edit.reopens')}
          </Text>
        ) : null}
      </View>
      {askEnd && record.schoolChosen ? (
        <EndQuestions school={school} value={endMark} onChange={setEndMark} />
      ) : null}
      {startMoved || askEnd ? (
        record.schoolChosen ? (
          <Why />
        ) : (
          <SchoolQuestion onContinue={onSchool} />
        )
      ) : null}
      {problem ? (
        <Text variant="small" tone="danger" fullWidth accessibilityRole="alert">
          {t(`rayhanah.dates.${problem}`)}
        </Text>
      ) : null}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button label={t('common.cancel')} variant="secondary" fill onPress={onClose} />
        </View>
        <View className="flex-1">
          <Button
            label={t('rayhanah.save')}
            fill
            loading={busy}
            disabled={!answered || !!problem || !changed}
            onPress={() =>
              onSave({
                startDate: start,
                endDate: end,
                ...(startMoved && startMark ? { startMark } : {}),
                ...(askEnd && endMark ? { endMark } : {}),
              })
            }
            testID="edit-save"
          />
        </View>
      </View>
      <Button
        label={t('rayhanah.remove.button')}
        icon="trash"
        variant="danger"
        fill
        disabled={busy}
        onPress={() => setRemoving(true)}
        testID="edit-delete"
      />
    </>
  );
}
