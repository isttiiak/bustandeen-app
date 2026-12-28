import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { startAnswered } from '../logic/answers';
import { dayText } from '../logic/dayText';
import { endedLately } from '../logic/record';
import type { StartBody } from '../logic/writes';
import type { CycleRecord, EpisodeType, School, StartMark } from '../types';
import { DayPick } from './DayField';
import { Flower } from './Flower';
import { QuestionSheet, StartQuestions, TypePick, Why, YesNo } from './Questions';
import { SchoolQuestion } from './School';

interface Props {
  record: CycleRecord;
  today: string;
  /** Held by the screen, which reads that day's fast. */
  date: string;
  onDate: (day: string) => void;
  /** That day has a fast that is not settled (Ramadan, or one she had planned). */
  fastOpen: boolean;
  /** `keptFast`: null when it was not asked. */
  onBegin: (body: StartBody, keptFast: boolean | null) => void;
}

/** "My period started": her school when she never chose one, then the day and the prayer (web `RayhanahStartDialog`). */
export function StartSheet({
  visible,
  onClose,
  ...props
}: Props & { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <QuestionSheet
      visible={visible}
      onClose={onClose}
      title={t('rayhanah.start')}
      icon={<Flower size={26} />}
      testID="start-sheet"
    >
      <StartForm {...props} />
    </QuestionSheet>
  );
}

function StartForm({ record, today, date, onDate, fastOpen, onBegin }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const [chosen, setChosen] = useState<School | null>(null);
  const [type, setType] = useState<EpisodeType>('hayd');
  const [mark, setMark] = useState<StartMark | null>(null);
  const [kept, setKept] = useState<boolean | null>(null);
  if (!record.schoolChosen && !chosen) return <SchoolQuestion onContinue={setChosen} />;

  const school = chosen ?? record.school;
  // The server refuses a start inside a period that is already noted.
  const lastEnd = record.logs.reduce((e, l) => (l.endDate && l.endDate > e ? l.endDate : e), '');
  const clash = date <= lastEnd;
  // It began after Maghrib: the fast of that day had ended by then, so only she knows whether it was completed.
  const askFast = fastOpen && (mark?.slot === 'maghrib' || mark?.slot === 'isha');
  const ready = !clash && startAnswered(school, mark) && (!askFast || kept !== null);
  return (
    <>
      <DayPick
        ask={t('rayhanah.startDay')}
        dateLabel={t('rayhanah.startDate')}
        value={date}
        onChange={(d) => {
          onDate(d);
          setKept(null);
        }}
        today={today}
        testID="start-date"
      />
      {clash ? (
        <Text
          variant="small"
          tone="danger"
          fullWidth
          accessibilityRole="alert"
          testID="start-clash"
        >
          {t(endedLately(record, today) ? 'rayhanah.startClash' : 'rayhanah.startClashOld', {
            date: dayText(lastEnd, lang),
            button: t('rayhanah.early.reopen'),
          })}
        </Text>
      ) : null}
      <TypePick value={type} onChange={setType} />
      <StartQuestions school={school} value={mark} onChange={setMark} />
      {askFast ? (
        <YesNo
          testID="kept-fast"
          label={t('rayhanah.moment.keptFast')}
          value={kept}
          onChange={setKept}
        />
      ) : null}
      <Why />
      <Button
        label={t('rayhanah.begin')}
        fill
        disabled={!ready}
        onPress={() => {
          if (mark)
            onBegin(
              { date, type, startMark: mark, ...(chosen ? { madhab: chosen } : {}) },
              askFast ? kept : null
            );
        }}
        testID="start-begin"
      />
      <Text variant="small" tone="muted" fullWidth className="text-center">
        {t('rayhanah.beginNote')}
      </Text>
    </>
  );
}
