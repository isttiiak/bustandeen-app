import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Inputs';
import { Sheet, useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { TOTAL_AYAT } from '../logic/ayahRanges';
import { GOAL_PRESETS } from '../logic/khatam';
import { latinDigits } from '../logic/surahSearch';
import { quranWrites } from '../writesStore';

/** The daily goal in āyāt, wholly optional (web `QuranSettings`): saved with its own button, also without a connection.
 *  Mount it when it opens, so it begins with the goal as it is. */
export function GoalSheet({ goal, onClose }: { goal: number; onClose: () => void }) {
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
      onClose={onClose}
      title={t('quranSettings.goalTitle')}
      closeLabel={t('app.closeSheet')}
    >
      <View className="gap-4" style={{ paddingBottom: 8 + keyboard }}>
        <Text variant="small" tone="muted">
          {t('quranSettings.goalDesc')}
        </Text>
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
            style={{ fontSize: 16 }}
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
      </View>
    </Sheet>
  );
}
