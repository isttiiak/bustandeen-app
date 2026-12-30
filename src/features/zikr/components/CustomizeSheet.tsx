import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { useUiPrefs, uiPrefs } from '@/lib/uiPrefs';
import { Segmented, Switch } from '@/ui/Inputs';
import { ListItem } from '@/ui/Layout';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { useZikrSettings, zikrSettings, type MeaningLang } from '../settings';

/**
 * Everything a person sets for counting, behind one gear on the counter (P5-04): target, daily goal, meaning language,
 * vibration, keeping the screen on, and the zikr list. Web `ZikrSettings` without tap sound, audio, streak fix
 * and fresh start (those stay on the website).
 */
export function CustomizeSheet({
  visible,
  onClose,
  targetLabel,
  onOpenTarget,
  goalLabel,
  onOpenGoal,
  onOpenList,
}: {
  visible: boolean;
  onClose: () => void;
  /** The target as the chip shows it ("No target", "33"). */
  targetLabel: string;
  onOpenTarget: () => void;
  /** The daily goal as a number in the app's digits. */
  goalLabel: string;
  onOpenGoal: () => void;
  onOpenList: () => void;
}) {
  const { t } = useTranslation();
  const settings = useZikrSettings();
  const ui = useUiPrefs();
  const k = (key: string) => t(`app.zikr.customize.${key}`);

  return (
    <Sheet visible={visible} onClose={onClose} title={k('title')} closeLabel={t('app.closeSheet')}>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 8 }} testID="zikr-customize">
        <View className="rounded-control border border-border bg-surface/50">
          <ListItem
            title={k('target')}
            trailing={
              <Text tone="gold" weight="semibold">
                {targetLabel}
              </Text>
            }
            onPress={onOpenTarget}
            testID="customize-target"
          />
        </View>
        <View className="rounded-control border border-border bg-surface/50">
          <ListItem
            title={k('goal')}
            subtitle={t('app.settings.goalDetail')}
            trailing={
              <Text tone="gold" weight="semibold">
                {goalLabel}
              </Text>
            }
            onPress={onOpenGoal}
            testID="customize-goal"
          />
        </View>

        <View className="gap-2 rounded-control border border-border bg-surface/50 p-3">
          <Text weight="semibold">{k('meaningLang')}</Text>
          <Text variant="small" tone="muted">
            {k('meaningLangDetail')}
          </Text>
          <Segmented<MeaningLang>
            options={[
              { value: 'app', label: k('followApp') },
              { value: 'bn', label: 'বাংলা' },
              { value: 'en', label: 'English' },
            ]}
            value={settings.meaningLang}
            onChange={(v) => zikrSettings.setMeaningLang(v)}
            testID="customize-meaning-lang"
          />
        </View>

        <SwitchRow
          title={k('vibration')}
          detail={k('vibrationDetail')}
          value={ui.vibration}
          onChange={(v) => uiPrefs.setVibration(v)}
          testID="customize-vibration"
        />
        <SwitchRow
          title={k('keepAwake')}
          detail={k('keepAwakeDetail')}
          value={settings.keepAwake}
          onChange={(v) => zikrSettings.setKeepAwake(v)}
          testID="customize-keep-awake"
        />

        <View className="rounded-control border border-border bg-surface/50">
          <ListItem
            title={k('editList')}
            subtitle={k('editListDetail')}
            onPress={onOpenList}
            testID="customize-list"
          />
        </View>
      </ScrollView>
    </Sheet>
  );
}

function SwitchRow({
  title,
  detail,
  value,
  onChange,
  testID,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID: string;
}) {
  return (
    <View className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 p-3">
      <View className="flex-1">
        <Text weight="semibold">{title}</Text>
        <Text variant="small" tone="muted">
          {detail}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} label={title} testID={testID} />
    </View>
  );
}
