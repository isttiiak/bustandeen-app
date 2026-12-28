import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/Button';

import { endAnswered } from '../logic/answers';
import { excusesOn } from '../logic/record';
import type { EndBody } from '../logic/writes';
import type { CycleActive, EndMark, School } from '../types';
import { DayPick } from './DayField';
import { Flower } from './Flower';
import { EndQuestions, QuestionSheet, Why } from './Questions';
import { SchoolQuestion } from './School';

interface Props {
  active: CycleActive;
  school: School;
  /** False: she was never asked, so she is asked here first. */
  schoolChosen: boolean;
  onSchool: (school: School) => void;
  today: string;
  onEnd: (body: EndBody) => void;
}

/** "My period has ended": the day, and before or after which prayer it stopped (web `RayhanahDialogs`). */
export function EndSheet({
  visible,
  onClose,
  active,
  ...props
}: Omit<Props, 'active'> & {
  active: CycleActive | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <QuestionSheet
      visible={visible && !!active}
      onClose={onClose}
      title={t('rayhanah.logEnd')}
      icon={<Flower size={26} />}
      testID="end-sheet"
    >
      {active ? <EndForm active={active} {...props} /> : null}
    </QuestionSheet>
  );
}

function EndForm({ active, school, schoolChosen, onSchool, today, onEnd }: Props) {
  const { t } = useTranslation();
  const [date, setDate] = useState(today);
  const [mark, setMark] = useState<EndMark | null>(null);
  // After her chosen last excused day every prayer is owed anyway: the end of the bleeding changes none.
  const asks = excusesOn(active, date);
  if (!schoolChosen) return <SchoolQuestion onContinue={onSchool} />;
  return (
    <>
      <DayPick
        ask={t('rayhanah.endDay')}
        dateLabel={t('rayhanah.endDate')}
        value={date}
        onChange={setDate}
        min={active.startDate}
        today={today}
        testID="end-date"
      />
      {asks ? (
        <>
          <EndQuestions school={school} value={mark} onChange={setMark} />
          <Why />
        </>
      ) : null}
      <Button
        label={t('rayhanah.ended')}
        fill
        disabled={asks && !endAnswered(mark)}
        onPress={() => onEnd({ date, ...(asks && mark ? { endMark: mark } : {}) })}
        testID="end-save"
      />
    </>
  );
}
