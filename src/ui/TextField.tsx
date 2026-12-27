import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { banglaFont, fonts } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';

import { PressableScale } from './PressableScale';
import { isArabic, Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'className'> {
  label: string;
  /** A password: hidden, with a show / hide control. Needs both labels. */
  secret?: boolean;
  showLabel?: string;
  hideLabel?: string;
  /** What is wrong with the value: shown under the field, which gets a red edge. */
  error?: string;
  ref?: Ref<TextInputInstance>;
}

/** A labelled single-line input. */
export function TextField({
  label,
  secret,
  showLabel,
  hideLabel,
  error,
  ref,
  ...rest
}: TextFieldProps) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const [shown, setShown] = useState(false);
  const toggle = (shown ? hideLabel : showLabel) ?? '';
  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <Text variant="small" weight="semibold">
          {label}
        </Text>
        {secret ? (
          <PressableScale
            haptic="select"
            onPress={() => setShown((s) => !s)}
            accessibilityRole="button"
            accessibilityLabel={toggle}
            className="min-h-tap justify-center ps-4"
          >
            <Text tight variant="small" tone="muted">
              {toggle}
            </Text>
          </PressableScale>
        ) : null}
      </View>
      <TextInput
        ref={ref}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel={label}
        placeholderTextColor={theme.color('ink').replace('rgb(', 'rgba(').replace(')', ', 0.5)')}
        selectionColor={theme.color('emerald')}
        {...rest}
        secureTextEntry={!!secret && !shown}
        style={{
          fontSize: 16,
          ...banglaFont(i18n.language),
          ...(isArabic(rest.value) ? { fontFamily: fonts.arabic } : null),
        }}
        className={`min-h-tap rounded-control border bg-surface/50 px-3 text-ink ${error ? 'border-danger' : 'border-border'}`}
      />
      {error ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
