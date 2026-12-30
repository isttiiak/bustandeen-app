import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { useLang } from '@/features/settings/langStore';
import { calendarDay } from '@/lib/days';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Sheet, useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { monthKey, type Difference, type Question } from '../logic/answers';
import { answerDate, askedName, questionTitle, savedText, twoDatesTitle } from '../logic/askText';
import { countryNameIn } from '../logic/format';
import {
  answerMonth,
  closeQuestion,
  putOffQuestion,
  settleDifference,
  useHijriQuestion,
} from '../store';
import { HijriDateSetting } from './HijriDateSetting';

/** On Home, only where our admins do not enter the country's announcements: when Ramadan, Eid al-Fiṭr or Eid al-Aḍḥā is
 *  where the person lives. Every answer looks the same, as the app does not know which is right. */
export function MonthQuestionCard({ now }: { now: Date }) {
  const { t } = useTranslation();
  const { question, difference, country } = useHijriQuestion(now);
  const { height } = useWindowDimensions();
  // Here and not in the question, which an answer given in the sheet takes away.
  const [setting, setSetting] = useState(false);
  return (
    <>
      {difference && country ? (
        <DifferenceCard difference={difference} country={country} />
      ) : question ? (
        <QuestionCard
          key={monthKey(question.month)}
          question={question}
          today={calendarDay(now)}
          onSetting={() => setSetting(true)}
        />
      ) : null}
      {question || setting ? (
        <Sheet
          visible={setting}
          onClose={() => setSetting(false)}
          title={t('settings.hijriSection')}
          closeLabel={t('app.closeSheet')}
        >
          <ScrollView style={{ maxHeight: height * 0.7 }}>
            <HijriDateSetting onLeave={() => setSetting(false)} />
          </ScrollView>
        </Sheet>
      ) : null}
    </>
  );
}

function QuestionCard({
  question,
  today,
  onSetting,
}: {
  question: Question;
  today: string;
  onSetting: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const [others, setOthers] = useState(false);
  const { month, kind, likely } = question;
  const showOthers = others && question.others.length > 0;
  const dateOf = (start: string) => answerDate(month.month, start, lang, t, today);
  const either =
    kind === 'tomorrow'
      ? [t('hijriAsk.tomorrowYes'), t('hijriAsk.tomorrowNo')]
      : [t('hijriAsk.todayYes'), t('hijriAsk.todayNo')];
  const answer = (start: string) => {
    answerMonth(month, start);
    const date = answerDate(month.month, start, lang, t);
    toast.show(savedText(month.month, date, lang, t), 'success');
  };
  return (
    <Card className="gap-3 p-4" testID="home-hijri-question">
      <View className="flex-row items-start gap-3">
        <Icon name="calendar" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="semibold">{questionTitle(question, lang, t)}</Text>
          <Text variant="small" tone="muted">
            {t('hijriAsk.follow')}
          </Text>
          <PressableScale
            onPress={onSetting}
            accessibilityRole="button"
            accessibilityLabel={t('hijriAsk.openSetting')}
            className="-my-2 min-h-tap justify-center"
            testID="home-hijri-question-setting"
          >
            <Text variant="small" tone="gold" weight="medium" className="underline">
              {t('hijriAsk.openSetting')}
            </Text>
          </PressableScale>
        </View>
        <IconButton
          icon="close"
          label={t('hijriAsk.close')}
          onPress={() => closeQuestion(month)}
          testID="home-hijri-question-close"
        />
      </View>
      {(showOthers ? question.others : likely).map((start, i) => (
        <Button
          key={start}
          variant="secondary"
          label={(kind !== 'dates' && either[i]) || dateOf(start)}
          onPress={() => answer(start)}
          fill
          testID={`home-hijri-answer-${start}`}
        />
      ))}
      <View className="flex-row flex-wrap justify-center gap-x-3">
        {showOthers ? (
          <Button variant="quiet" label={t('common.back')} onPress={() => setOthers(false)} />
        ) : (
          <>
            {question.others.length ? (
              <Button
                variant="quiet"
                label={t('hijriAsk.another')}
                onPress={() => setOthers(true)}
              />
            ) : null}
            <Button
              variant="quiet"
              label={t('hijriAsk.unknown')}
              onPress={() => putOffQuestion(month)}
            />
          </>
        )}
      </View>
    </Card>
  );
}

/** An announcement entered later says another date than the person did: both, and the choice is theirs. */
function DifferenceCard({ difference, country }: { difference: Difference; country: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { month, announced, own, others } = difference;
  const same = own.month.month === month.month;
  // Dates for one month need no name in each line; an Eid that does not fit the first fast does.
  const dateOf = (m: number, start: string) => {
    const date = answerDate(m, start, lang, t);
    return same ? date : `${askedName(m, lang, t)}, ${date}`;
  };
  return (
    <Card className="gap-3 p-4" testID="home-hijri-difference">
      <View className="flex-row items-start gap-3">
        <Icon name="calendar" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="semibold">
            {same ? twoDatesTitle(month.month, lang, t) : t('hijriAsk.noFit')}
          </Text>
          <Text variant="small">
            {t('hijriAsk.announced', {
              country: countryNameIn(country, lang),
              date: dateOf(month.month, announced),
            })}
          </Text>
          <Text variant="small">
            {t('hijriAsk.own', { date: dateOf(own.month.month, own.start) })}
          </Text>
          {others.map((m) => (
            <Text key={m} variant="small">
              {t('hijriAsk.alsoRemoves', { month: askedName(m, lang, t) })}
            </Text>
          ))}
          <Text variant="small" tone="muted">
            {t('hijriAsk.which')}
          </Text>
        </View>
      </View>
      <Button
        variant="secondary"
        label={t('hijriAsk.useAnnounced')}
        onPress={() => settleDifference(difference, true)}
        fill
      />
      <Button
        variant="secondary"
        label={t('hijriAsk.keepOwn')}
        onPress={() => settleDifference(difference, false)}
        fill
      />
    </Card>
  );
}
