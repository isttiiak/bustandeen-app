import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useChosen } from '@/ui/chosen';
import { Icon } from '@/ui/Icon';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { MIN_RAKAT, naflMeta, type NaflTypeMeta } from '../logic/nafl';
import type { NaflEntry, NaflType } from '../types';
import { HeaderTap } from './HeaderTap';

/**
 * The day's sunnah/nafl prayers (the website's SalatNaflCard): "Mark done", then a tile per kind with its rakat.
 * The web's "about" notes are hadith quotes and are not carried (rule 3); each tile keeps its short note.
 */
export function NaflCard({
  entry,
  total,
  choices,
  rakatOf,
  expanded,
  waiting,
  onDone,
  onType,
  onRakat,
  onExpand,
  lang,
}: {
  entry: NaflEntry;
  total: number;
  choices: readonly NaflTypeMeta[];
  rakatOf: (type: NaflType) => number;
  expanded: boolean;
  /** A change is waiting to be sent. */
  waiting: boolean;
  onDone: () => void;
  onType: (type: NaflType) => void;
  onRakat: (type: NaflType, delta: 1 | -1) => void;
  onExpand: () => void;
  lang: Lang;
}) {
  const { card: shadow } = useElevation();
  const on = useChosen()('info');
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const name = (id: NaflType) => t(`salatNames.${id}`);
  const rakat = (count: number) => t('salatTracker.rakatCount', { count: digits(count, lang) });
  const done = entry.completed;
  const chosen = entry.types ?? [];
  const sub =
    done && chosen.length > 0 ? chosen.map(name).join(', ') : t('salatTracker.voluntaryPrayers');

  return (
    <View
      className={`overflow-hidden rounded-card border ${done ? 'border-info/40 bg-info/10' : 'border-border bg-deep'}`}
      style={shadow}
      testID="nafl-card"
    >
      <View className="flex-row items-center gap-3 p-4">
        <HeaderTap
          onPress={done ? onExpand : undefined}
          className="flex-1 flex-row items-center gap-3"
          testID="nafl-header"
        >
          <View
            className={`h-10 w-10 items-center justify-center rounded-full border ${done ? 'border-info/50' : 'border-border'}`}
          >
            <Icon name="counter" size={20} color={done ? 'info' : 'ink'} />
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row flex-wrap items-center gap-x-2">
              <Text weight="bold" tone={done ? 'info' : 'ink'}>
                {t('salatTracker.naflPrayer')}
              </Text>
              {waiting ? (
                <View className="flex-row items-center gap-1">
                  <Icon name="cloud" size={12} color="ink" />
                  <Text variant="caption" tone="muted">
                    {t('salatTracker.willSync')}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text variant="small" tone="muted">
              {sub}
            </Text>
          </View>
        </HeaderTap>
        {done && total > 0 ? (
          <Text variant="small" weight="bold" tone="info" tabular>
            {rakat(total)}
          </Text>
        ) : null}
        <PressableScale
          haptic="select"
          onPress={onDone}
          accessibilityRole="button"
          accessibilityState={{ selected: done }}
          accessibilityLabel={`${t('salatTracker.naflPrayer')}, ${done ? t('salatTracker.done') : t('salatTracker.markDoneBtn')}`}
          className={`min-h-[48px] flex-row items-center gap-1 rounded-control border px-3 ${done ? on.box : 'border-edge bg-deep'}`}
          testID="nafl-done"
        >
          {done ? <Icon name="check" size={14} color={on.icon} /> : null}
          <Text variant="small" weight="bold" tone={done ? on.text : 'muted'} tight>
            {done ? t('salatTracker.done') : t('salatTracker.markDoneBtn')}
          </Text>
        </PressableScale>
      </View>

      {done && expanded ? (
        <Animated.View
          entering={reduce ? undefined : FadeIn.duration(180)}
          exiting={reduce ? undefined : FadeOut.duration(120)}
          className="gap-3 border-t border-border/70 px-4 py-3"
        >
          <Text variant="caption" weight="bold" tone="muted">
            {t('salatTracker.selectWhatYouPrayed')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {choices.map((m) => {
              const selected = chosen.includes(m.id);
              const count = rakatOf(m.id);
              return (
                <View key={m.id} className="w-[48%] gap-1">
                  <PressableScale
                    haptic="select"
                    onPress={() => onType(m.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${name(m.id)}, ${t(`salatTracker.naflNote.${m.id}`)}`}
                    className={`min-h-[48px] gap-1 rounded-control border p-2.5 ${selected ? on.box : 'border-edge bg-deep'}`}
                    testID={`nafl-type-${m.id}`}
                  >
                    <View className="flex-row items-start justify-between">
                      <Icon name={m.icon} size={18} color={selected ? on.icon : 'ink'} />
                      {selected ? <Icon name="check" size={14} color={on.icon} /> : null}
                    </View>
                    <Text variant="small" weight="bold" tone={selected ? on.text : 'ink'}>
                      {name(m.id)}
                    </Text>
                    <Text
                      variant="caption"
                      tone={selected && on.text === 'onColor' ? 'onColor' : 'muted'}
                    >
                      {t(`salatTracker.naflNote.${m.id}`)}
                    </Text>
                  </PressableScale>
                  {selected ? (
                    <View className="flex-row items-center justify-center gap-2 rounded-control border border-info/20 bg-info/5 py-1">
                      {m.fixed ? (
                        <Text variant="caption" weight="bold" tone="info" tabular>
                          {rakat(m.defaultRakat)}
                        </Text>
                      ) : (
                        <>
                          <Step
                            icon="minus"
                            label={`${t('salatTracker.fewerRakat')}, ${name(m.id)}`}
                            disabled={count <= MIN_RAKAT}
                            onPress={() => onRakat(m.id, -1)}
                          />
                          <Text
                            weight="bold"
                            tone="info"
                            tabular
                            className="min-w-[28px] text-center"
                          >
                            {digits(count, lang)}
                          </Text>
                          <Step
                            icon="plus"
                            label={`${t('salatTracker.moreRakat')}, ${name(m.id)}`}
                            onPress={() => onRakat(m.id, 1)}
                          />
                        </>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Animated.View>
      ) : null}

      {done ? (
        <PressableScale
          haptic="select"
          onPress={onExpand}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={t('salatTracker.detailsA11y', {
            prayer: t('salatTracker.naflPrayer'),
          })}
          className="min-h-[48px] flex-row items-center justify-center gap-1.5 border-t border-border/70"
          testID="nafl-expand"
        >
          <Text variant="small" tone="muted" tight>
            {expanded ? t('salatTracker.less') : t('salatTracker.details')}
          </Text>
          {!expanded
            ? chosen.map((id) => (
                <Icon key={id} name={naflMeta(id)?.icon ?? 'counter'} size={14} color="info" />
              ))
            : null}
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color="ink" />
        </PressableScale>
      ) : null}
    </View>
  );
}

function Step({
  icon,
  label,
  disabled = false,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={label}
      className={`h-[48px] w-[48px] items-center justify-center rounded-control border border-edge bg-deep ${disabled ? 'opacity-30' : ''}`}
    >
      <Icon name={icon} size={16} color="ink" />
    </PressableScale>
  );
}
