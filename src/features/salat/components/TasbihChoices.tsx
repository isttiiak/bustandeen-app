import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ZIKR_DISPLAY_BN } from '@/features/zikr/content';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { TASBIH_MODES, type TasbihMode } from '../logic/dhikr';

/** A step's name on its chip: the long tahlil is shortened, as on the website. */
function stepName(zikr: string, lang: Lang, tahlil: string): string {
  if (zikr.length > 18) return tahlil;
  return lang === 'bn' ? (ZIKR_DISPLAY_BN[zikr] ?? zikr) : zikr;
}

/** The two ways of the tasbih after salat, each with its counts and source (P4-09). */
export function TasbihChoices({
  tasbihMode,
  onTasbihMode,
  lang,
}: {
  tasbihMode: TasbihMode;
  onTasbihMode: (mode: TasbihMode) => void;
  lang: Lang;
}) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {TASBIH_MODES.map((m) => {
        const active = tasbihMode === m.id;
        const label = t(`salatSettings.tasbihMode.${m.id}.label`);
        return (
          <PressableScale
            key={m.id}
            haptic="select"
            onPress={() => onTasbihMode(m.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, checked: active }}
            accessibilityLabel={`${label}, ${t(`salatSettings.tasbihMode.${m.id}.summary`)}`}
            className={`min-h-[48px] gap-2 rounded-control p-3.5 ${pickedBox(active)}`}
            shadow={pickedShadow(active)}
            testID={`tasbih-mode-${m.id}`}
          >
            <View className="flex-row items-center gap-2">
              <Text weight="bold" tone={active ? 'emerald' : 'ink'} className="flex-1">
                {label}
              </Text>
              <PickedMark on={active} />
            </View>
            <Text variant="caption" tone="muted">
              {t(`salatSettings.tasbihMode.${m.id}.summary`)}
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              {m.steps.map((step) => (
                <View
                  key={step.zikr}
                  className="rounded-full border border-border bg-shade/30 px-2 py-0.5"
                >
                  <Text variant="caption" tone="muted">
                    {stepName(step.zikr, lang, t('salatSettings.tahlil'))} ×
                    {digits(step.count, lang)}
                  </Text>
                </View>
              ))}
            </View>
            <Text variant="caption" tone="gold">
              {translateReference(m.source, lang)} · {translateReference(m.grade, lang)}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
