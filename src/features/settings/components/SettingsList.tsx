import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';

import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Switch } from '@/ui/Inputs';
import { SectionTitle } from '@/ui/Layout';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Settings that belong together: a heading, then one card with a line between its rows. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View className="gap-2">
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <Card className="overflow-hidden">
        {rows.map((row, i) => (
          <Fragment key={row.key}>
            {i ? <View className="mx-3 h-px bg-border" /> : null}
            {row}
          </Fragment>
        ))}
      </Card>
    </View>
  );
}

/** One row: what it is, its choice now, and either a chevron (`onPress`) or its own control (`trailing`). */
export function SettingsRow({
  icon,
  title,
  value,
  onPress,
  link = false,
  danger = false,
  trailing,
  children,
  testID,
}: {
  icon: IconName;
  title: string;
  value?: string;
  onPress?: () => void;
  /** It opens a page outside the app. */
  link?: boolean;
  /** Something that cannot be undone. */
  danger?: boolean;
  trailing?: ReactNode;
  /** A control that needs the whole width, under the title. */
  children?: ReactNode;
  testID?: string;
}) {
  const head = (
    <>
      <Icon name={icon} size={20} color={danger ? 'danger' : 'gold'} />
      <View className="flex-1">
        <Text weight="semibold" tone={danger ? 'danger' : 'ink'}>
          {title}
        </Text>
        {value ? (
          <Text variant="small" tone="muted" fullWidth>
            {value}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (onPress ? (
          <Icon
            name={link ? 'external' : 'chevron-end'}
            size={18}
            color="gold-dim"
            mirrorInRtl={!link}
          />
        ) : null)}
    </>
  );
  const line = 'min-h-14 flex-row items-center gap-3 px-3 py-2.5';
  if (onPress)
    return (
      <PressableScale
        haptic="select"
        onPress={onPress}
        accessibilityRole={link ? 'link' : 'button'}
        accessibilityLabel={value ? `${title}: ${value}` : title}
        testID={testID}
        className={line}
      >
        {head}
      </PressableScale>
    );
  return (
    <View testID={testID}>
      <View className={line}>{head}</View>
      {children ? <View className="px-3 pb-3">{children}</View> : null}
    </View>
  );
}

/** A row with a switch: what it does stands under its name. */
export function SwitchSetting({
  icon,
  title,
  detail,
  value,
  onChange,
  disabled,
  children,
  testID,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <SettingsRow
      icon={icon}
      title={title}
      value={detail}
      trailing={
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          label={title}
          testID={testID}
        />
      }
    >
      {children}
    </SettingsRow>
  );
}

/** The sheet a row opens when its choices need room. */
export function SettingSheet({
  visible,
  onClose,
  title,
  note,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={t('app.closeSheet')}>
      {/* Plain style props: NativeWind class names are not wired to the gesture-handler ScrollView. */}
      <ScrollView
        style={{ maxHeight: height * 0.7 - keyboard, marginBottom: keyboard }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 12, paddingBottom: 12 }}
      >
        {note ? (
          <Text variant="small" tone="muted">
            {note}
          </Text>
        ) : null}
        {children}
      </ScrollView>
    </Sheet>
  );
}
