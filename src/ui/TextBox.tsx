import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { banglaFont } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';

import { useElevation } from './raised';

/** The bare field to type in: every text field of the app is this one. Its border is clear, and green with a ring while it
 *  is being typed in. `className` adds the size, the padding and the text
 *  colour; `containerClassName` its place in a row. */
export function TextBox({
  className = '',
  containerClassName = '',
  invalid = false,
  onFocus,
  onBlur,
  style,
  ...rest
}: TextInputProps & {
  invalid?: boolean;
  containerClassName?: string;
  ref?: Ref<TextInputInstance>;
}) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const { focus } = useElevation();
  const [focused, setFocused] = useState(false);
  const border = invalid ? 'border-danger' : focused ? 'border-emerald' : 'border-edge';
  return (
    // The ring is on a box of its own: Android drops the padding of a text field whose shadow changes.
    <View
      // Kept as a view of its own from the start, or the ring gets square corners.
      collapsable={false}
      className={`rounded-control ${containerClassName}`}
      style={focused && !invalid ? focus : undefined}
    >
      <TextInput
        // Muted, not faint: what a field asks for has to be read.
        placeholderTextColor={theme.color('ink').replace('rgb(', 'rgba(').replace(')', ', 0.7)')}
        selectionColor={theme.color('emerald')}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[{ ...banglaFont(i18n.language) }, style]}
        className={`rounded-control border bg-surface/50 ${border} ${className}`}
      />
    </View>
  );
}
