import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { setLang, useLang, type Lang } from '@/features/settings/langStore';
import { setThemeMode, useThemeMode } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/resolve';
import { color, type ThemeName } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Option, Segmented } from '@/ui/Inputs';
import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { FEATURES } from '../logic/day';
import { Page } from './Page';

// The pages that only tell or let the person choose a look: welcome, the day, the honest note, the theme.

export interface PageProps {
  top: number;
  stepOf: string;
  onNext: () => void;
}

const LANGS: { value: Lang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'বাংলা' },
];

export function WelcomePage({
  top,
  stepOf,
  onNext,
  onSignIn,
}: PageProps & { onSignIn: (() => void) | null }) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.hiTitle')}
      body={t('onboarding.hiBody')}
      testID="story-welcome"
      footer={
        <>
          <Button fill label={t('onboarding.begin')} onPress={onNext} testID="story-next" />
          {onSignIn ? (
            <Button
              fill
              variant="quiet"
              label={t('onboarding.haveAccount')}
              onPress={onSignIn}
              testID="story-have-account"
            />
          ) : null}
        </>
      }
    >
      <Segmented options={LANGS} value={lang} onChange={setLang} testID="story-lang" />
    </Page>
  );
}

const FEATURE_ICON: Record<(typeof FEATURES)[number], IconName> = {
  times: 'clock',
  salat: 'mosque',
  quran: 'book',
  fasting: 'moon',
  zikr: 'counter',
};

export function DayPage({
  top,
  stepOf,
  onNext,
  part,
  onMove,
}: PageProps & { part: number; onMove: (by: 1 | -1) => void }) {
  const { t } = useTranslation();
  const name = FEATURES[part];
  const title = t(`onboarding.keeps.${name}.title`);
  const body = t(`onboarding.keeps.${name}.body`);
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.dayTitle')}
      body={t('onboarding.dayBody')}
      testID="story-day"
      footer={<Button fill label={t('onboarding.next')} onPress={onNext} testID="story-next" />}
    >
      <Pressable
        onPress={() => onMove(1)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${title}. ${body}`}
        accessibilityHint={t('onboarding.dayMove')}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        testID="story-feature"
      >
        <Card className="min-h-24 flex-row items-center gap-4 p-4">
          <View className="h-tap w-tap items-center justify-center rounded-full bg-emerald/15">
            <Icon name={FEATURE_ICON[name]} size={24} color="emerald" />
          </View>
          <View className="flex-1">
            <Text variant="lead" weight="bold">
              {title}
            </Text>
            <Text variant="small" tone="muted">
              {body}
            </Text>
          </View>
        </Card>
        <View className="mt-3 flex-row justify-center gap-2">
          {FEATURES.map((f, i) => (
            <View
              key={f}
              className={`h-1.5 rounded-full ${i === part ? 'w-5 bg-emerald' : 'w-1.5 bg-ink/25'}`}
            />
          ))}
        </View>
      </Pressable>
    </Page>
  );
}

const NOTES: { key: string; icon: IconName }[] = [
  { key: 'onboarding.note1', icon: 'check' },
  { key: 'onboarding.note2', icon: 'scale' },
  { key: 'onboarding.note3', icon: 'users' },
  { key: 'onboarding.note4', icon: 'mail' },
];

/** The honest note (D61): once, with no way around it. */
export function NotePage({ top, stepOf, onNext }: PageProps) {
  const { t } = useTranslation();
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.noteTitle')}
      testID="story-note"
      footer={<Button fill label={t('onboarding.noteOk')} onPress={onNext} testID="story-next" />}
    >
      <View className="gap-3">
        {NOTES.map((n) => (
          <View key={n.key} className="flex-row gap-3">
            <View className="pt-0.5">
              <Icon name={n.icon} size={20} color="gold" />
            </View>
            <Text className="flex-1">{t(n.key)}</Text>
          </View>
        ))}
      </View>
    </Page>
  );
}

const LOOKS: { value: ThemeName; label: string }[] = [
  { value: 'night', label: 'app.themeNight' },
  { value: 'dark', label: 'settings.themeDark' },
  { value: 'light', label: 'settings.themeLight' },
  { value: 'sand', label: 'app.themeSand' },
];

/** The garden above changes at once, so the choice is seen and not imagined. */
export function LookPage({ top, stepOf, onNext }: PageProps) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const mode = useThemeMode();
  const choose = (m: ThemeMode) => setThemeMode(m);
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.lookTitle')}
      body={t('onboarding.lookBody')}
      testID="story-look"
      footer={<Button fill label={t('onboarding.next')} onPress={onNext} testID="story-next" />}
    >
      <View className="gap-3" accessibilityRole="radiogroup">
        {[LOOKS.slice(0, 2), LOOKS.slice(2)].map((row, i) => (
          <View key={i} className="flex-row gap-3">
            {row.map(({ value, label }) => (
              <PressableScale
                key={value}
                haptic="select"
                onPress={() => choose(value)}
                accessibilityRole="radio"
                accessibilityLabel={t(label)}
                accessibilityState={{ selected: mode === value, checked: mode === value }}
                containerClassName="flex-1"
                className={`min-h-tap flex-row items-center gap-2 rounded-control p-3 ${pickedBox(mode === value)}`}
                shadow={pickedShadow(mode === value)}
                testID={`story-look-${value}`}
              >
                <Swatch theme={value} />
                <Text tight weight="semibold" className="flex-1" maxFontSizeMultiplier={1.1}>
                  {t(label)}
                </Text>
                <PickedMark on={mode === value} />
              </PressableScale>
            ))}
          </View>
        ))}
        <Option
          label={t('app.themeSystem')}
          selected={mode === 'system'}
          onPress={() => choose('system')}
          testID="story-look-system"
        />
      </View>
    </Page>
  );
}

/** The page, the arch and the gold of a theme, in one small disc. */
function Swatch({ theme }: { theme: ThemeName }) {
  return (
    <View
      className="h-7 w-7 items-center justify-end overflow-hidden rounded-full border border-border"
      style={{ backgroundColor: color(theme, 'void') }}
    >
      <View
        className="h-4 w-4 items-center rounded-t-full pt-1"
        style={{ backgroundColor: color(theme, 'hero') }}
      >
        <View
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: color(theme, 'hero-gold') }}
        />
      </View>
    </View>
  );
}
