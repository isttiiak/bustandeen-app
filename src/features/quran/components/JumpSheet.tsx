import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { banglaFont } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { latinDigits } from '../logic/surahSearch';

/** To an āyah of the surah by its number (the web has a menu of numbers). */
export function JumpSheet({
  visible,
  total,
  onClose,
  onJump,
}: {
  visible: boolean;
  total: number;
  onClose: () => void;
  onJump: (ayah: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const keyboard = useKeyboardHeight();
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const range = t('app.quran.ayahRange', { total: digits(total, i18n.language as Lang) });

  const close = () => {
    setDraft('');
    setInvalid(false);
    onClose();
  };
  const jump = () => {
    const n = Number(latinDigits(draft.trim()));
    if (!Number.isInteger(n) || n < 1 || n > total) return setInvalid(true);
    close();
    onJump(n);
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={t('quranReader.jumpToAyah')}
      closeLabel={t('app.closeSheet')}
    >
      <View className="gap-2" style={{ paddingBottom: 8 + keyboard }}>
        <Text variant="small" tone={invalid ? 'danger' : 'muted'} accessibilityLiveRegion="polite">
          {range}
        </Text>
        <View className="flex-row items-center gap-2">
          <TextInput
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              setInvalid(false);
            }}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel={`${t('quranReader.jumpToAyah')}, ${range}`}
            selectionColor={theme.color('emerald')}
            onSubmitEditing={jump}
            className="min-h-tap flex-1 rounded-control border border-border bg-surface/50 px-3 text-ink"
            style={{ fontSize: 16, ...banglaFont(i18n.language) }}
            testID="jump-field"
          />
          <Button label={t('app.quran.goTo')} onPress={jump} testID="jump-go" />
        </View>
      </View>
    </Sheet>
  );
}
