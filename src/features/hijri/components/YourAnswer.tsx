import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { monthKey, namedDay } from '../logic/answers';
import { answerDate, askedName } from '../logic/askText';
import { countryNameIn } from '../logic/format';
import { answerMonth, removeAnswers, useHijriAnswers } from '../store';

/** "Your answer" in the date setting, between Automatic and the person's own number: when the months began where they
 *  are. Only where our admins do not enter the country's announcements. */
export function YourAnswer() {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const lang = useLang();
  const mine = useHijriAnswers(new Date());
  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  if (!mine) return null;
  const { active, months } = mine;

  if (!active && !months.length) {
    return (
      <View
        className="rounded-control border border-border bg-surface/50 p-3"
        testID="hijri-answers"
      >
        <Text weight="medium">{t('hijriAsk.yourAnswer')}</Text>
        <Text variant="small" tone="muted">
          {t('hijriAsk.yourAnswerLater')}
        </Text>
      </View>
    );
  }
  if (!active && !opened) {
    return (
      <Option
        label={t('hijriAsk.yourAnswer')}
        description={t('hijriAsk.yourAnswerAbout')}
        selected={false}
        onPress={() => setOpened(true)}
        testID="hijri-answers"
      />
    );
  }
  return (
    <View
      className={`rounded-control p-3 ${pickedBox(active)}`}
      style={pickedShadow(active)}
      testID="hijri-answers"
    >
      <View className="flex-row items-center gap-3">
        <Text weight={active ? 'bold' : 'medium'} className="flex-1">
          {t('hijriAsk.yourAnswer')}
        </Text>
        <PickedMark on={active} />
      </View>
      <Text variant="small" tone="muted">
        {active
          ? t('hijriAsk.yourAnswerKept', { country: countryNameIn(mine.country, lang) })
          : t('hijriAsk.yourAnswerAbout')}
      </Text>
      {months.map(({ month, starts, answer }) => {
        const key = monthKey(month);
        const name = askedName(month.month, lang, t);
        const action = t(answer ? 'hijriAsk.change' : 'hijriAsk.add');
        const said = answer
          ? civil(namedDay(month.month, answer.start), lang, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
          : t('hijriAsk.notAnswered');
        return (
          <View key={key} className="mt-2 gap-2 border-t border-border pt-2">
            <PressableScale
              onPress={() => setEditing(editing === key ? null : key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: editing === key }}
              accessibilityLabel={`${action}: ${name}, ${said}`}
              className="min-h-tap flex-row items-center justify-between gap-3"
              testID={`hijri-answer-${month.month}`}
            >
              <View className="flex-1">
                <Text weight="semibold">{name}</Text>
                <Text variant="small" tone="muted">
                  {said}
                </Text>
              </View>
              <Text weight="bold" tone="gold">
                {action}
              </Text>
            </PressableScale>
            {editing === key ? (
              <View className="gap-2" accessibilityRole="radiogroup">
                {starts.map((start) => (
                  <Option
                    key={start}
                    label={answerDate(month.month, start, lang, t)}
                    selected={start === answer?.start}
                    onPress={() => {
                      answerMonth(month, start);
                      setEditing(null);
                    }}
                    testID={`hijri-answer-${start}`}
                  />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {active ? (
        <View className="mt-2 border-t border-border pt-1">
          {/* In line with the rows above: the button's own padding is taken back. */}
          <View className="-ms-4">
            <Button variant="quiet" label={t('hijriAsk.remove')} onPress={removeAnswers} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
