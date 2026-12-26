import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { banglaFont } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Inputs';
import { Sheet, useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { TOTAL_AYAT } from '../logic/ayahRanges';
import { GOAL_PRESETS } from '../logic/khatam';
import { latinDigits } from '../logic/surahSearch';
import type { QuranSummary } from '../types';
import { quranWrites } from '../writesStore';
import { SessionDetails } from './SessionDetails';

/** Web `QuranSettings`: the daily goal in āyāt, wholly optional and saved with its own button, and the privacy of the session
 *  history. Mount it when it opens, so it begins with the goal as it is. */
export function QuranSettingsSheet({
  profile: { dailyGoalAyat: goal, sessionDetails },
  onClose,
}: {
  profile: QuranSummary['profile'];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const { show } = useToast();
  const keyboard = useKeyboardHeight();
  const [draft, setDraft] = useState(goal > 0 ? digits(goal, lang) : '');
  const typed = Number(latinDigits(draft.trim()) || 0);
  const valid = Number.isInteger(typed) && typed >= 0 && typed <= TOTAL_AYAT;

  const save = () => {
    if (!valid || typed === goal) return;
    void quranWrites()
      .setProfile({ dailyGoalAyat: typed })
      .then(
        () => {
          show(
            typed > 0
              ? t(`quranSettings.toast.${typed > 1 ? 'goalSetPlural' : 'goalSet'}`, {
                  n: digits(typed, lang),
                })
              : t('quranSettings.toast.goalRemoved'),
            'success'
          );
          onClose();
        },
        () => show(t('quranSettings.toast.goalSaveFail'), 'warning')
      );
  };

  return (
    <Sheet
      visible
      // Only its top drags, so that the rest scrolls.
      guarded
      onClose={onClose}
      title={t('quranSettings.title')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView
        className="shrink grow-0"
        contentContainerClassName="gap-4 pb-2"
        style={{ marginBottom: keyboard }}
        // With the keyboard open, one tap on "Save goal" saves.
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-1">
          <Text weight="semibold" accessibilityRole="header">
            {t('quranSettings.goalTitle')}
          </Text>
          <Text variant="small" tone="muted">
            {t('quranSettings.goalDesc')}
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-x-2 gap-y-5">
          {GOAL_PRESETS.map((n) => (
            <Chip
              key={n}
              label={n === 0 ? t('quranSettings.noGoal') : digits(n, lang)}
              selected={valid && typed === n}
              onPress={() => setDraft(n === 0 ? '' : digits(n, lang))}
              testID={`goal-${n}`}
            />
          ))}
        </View>
        <View className="gap-1">
          <Text variant="small" tone={valid ? 'muted' : 'danger'} accessibilityLiveRegion="polite">
            {t('app.quran.ayahRange', { total: digits(TOTAL_AYAT, lang) })}
          </Text>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            keyboardType="number-pad"
            maxLength={4}
            placeholder={digits(0, lang)}
            placeholderTextColor={theme
              .color('ink')
              .replace('rgb(', 'rgba(')
              .replace(')', ', 0.5)')}
            accessibilityLabel={t('quranSettings.goalTitle')}
            selectionColor={theme.color('emerald')}
            onSubmitEditing={save}
            className="min-h-tap rounded-control border border-border bg-surface/50 px-3 text-ink"
            style={{ fontSize: 16, ...banglaFont(lang) }}
            testID="goal-field"
          />
        </View>
        <Button
          fill
          label={t(typed === goal ? 'quranSettings.goalSaved' : 'quranSettings.saveGoal')}
          disabled={!valid || typed === goal}
          onPress={save}
          testID="goal-save"
        />
        <View className="h-px bg-border" />
        <SessionDetails
          on={sessionDetails}
          onCleared={() => {
            show(t('quranSettings.clearDetailsDone'), 'success');
            onClose();
          }}
        />
      </ScrollView>
    </Sheet>
  );
}
