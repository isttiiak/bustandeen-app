import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  SettingsGroup,
  SettingsRow,
  SwitchSetting,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { uiPrefs, useUiPrefs } from '@/lib/uiPrefs';
import { Segmented } from '@/ui/Inputs';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';

import { GoalSheet } from '../components/GoalSheet';
import { TargetSheet } from '../components/TargetSheet';
import { ZikrListSheet } from '../components/ZikrListSheet';
import { DEFAULT_ZIKR } from '../content';
import { useZikrSettings, zikrSettings, type MeaningLang } from '../settings';
import { useZikr, zikrStore } from '../store';

/**
 * Everything a person sets for counting, behind one gear on the counter (P5-04), in the order of Fasting settings (owner,
 * 2026-12-30): target, daily goal and the zikr list; then vibration, the screen and the meaning's language. Web `ZikrSettings`
 * without tap sound, audio, streak fix and fresh start (those stay on the website).
 */
export function ZikrSettingsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const store = zikrStore();
  const snap = useZikr(store);
  const settings = useZikrSettings();
  const ui = useUiPrefs();
  const [sheet, setSheet] = useState<'target' | 'goal' | 'list' | null>(null);
  const close = () => setSheet(null);
  const k = (key: string) => t(`app.zikr.customize.${key}`);
  const num = (n: number) => digits(n, lang);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/zikr'));

  return (
    <Screen scroll testID="zikr-customize">
      <PageHead title={k('title')} onBack={back} />
      <SettingsGroup title={t('app.zikrSettings.counting')}>
        <SettingsRow
          icon="counter"
          title={k('target')}
          value={snap.targetOn ? num(snap.target) : k('targetOff')}
          onPress={() => setSheet('target')}
          testID="customize-target"
        />
        <SettingsRow
          icon="star"
          title={k('goal')}
          value={num(snap.goal.dailyTarget)}
          onPress={() => setSheet('goal')}
          testID="customize-goal"
        />
        <SettingsRow
          icon="clipboard"
          title={k('editList')}
          value={k('editListDetail')}
          onPress={() => setSheet('list')}
          testID="customize-list"
        />
      </SettingsGroup>
      <SettingsGroup title={t('app.zikrSettings.while')}>
        <SwitchSetting
          icon="phone"
          title={k('vibration')}
          detail={k('vibrationDetail')}
          value={ui.vibration}
          onChange={(v) => uiPrefs.setVibration(v)}
          testID="customize-vibration"
        />
        <SwitchSetting
          icon="sun"
          title={k('keepAwake')}
          detail={k('keepAwakeDetail')}
          value={settings.keepAwake}
          onChange={(v) => zikrSettings.setKeepAwake(v)}
          testID="customize-keep-awake"
        />
        <SettingsRow icon="book" title={k('meaningLang')} value={k('meaningLangDetail')}>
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
        </SettingsRow>
      </SettingsGroup>

      <TargetSheet
        visible={sheet === 'target'}
        onClose={close}
        lang={lang}
        targetOn={snap.targetOn}
        target={snap.target}
        onChoose={(v) => store.setTarget(v)}
      />
      {/* A new key each time it opens, so the sheet starts from the saved goal. */}
      <GoalSheet
        key={sheet === 'goal' ? 'open' : 'closed'}
        visible={sheet === 'goal'}
        onClose={close}
        lang={lang}
        goal={snap.goal}
        onSave={(g) => store.setGoal(g)}
      />
      <ZikrListSheet
        visible={sheet === 'list'}
        onClose={close}
        lang={lang}
        list={snap.list}
        selected={snap.selected || DEFAULT_ZIKR}
        todayCounts={Object.fromEntries(Object.entries(snap.rows).map(([z, v]) => [z, v.count]))}
        // Chosen to be counted: back to the counter.
        onSelect={(z) => {
          store.select(z);
          back();
        }}
        onRemove={(z) => store.removeFromList(z)}
        onOpenLibrary={() => router.push('/zikr/library')}
      />
    </Screen>
  );
}
