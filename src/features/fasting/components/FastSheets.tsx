import type { FastCautionId, RecommendedFastId } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { Button } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { CAUTION_REFS } from '../content/refs';
import { VOLUNTARY_KINDS, type VoluntaryKind } from '../types';
import { SourceLine } from './parts';

export type FastType =
  | { category: 'voluntary'; kind: VoluntaryKind }
  | { category: 'qada' | 'kaffarah' }
  | { category: 'nadhr'; vowId: string };

export const sameType = (a: FastType, b: FastType): boolean =>
  a.category === b.category &&
  (a.category !== 'voluntary' || b.category !== 'voluntary' || a.kind === b.kind) &&
  (a.category !== 'nadhr' || b.category !== 'nadhr' || a.vowId === b.vowId);

export interface DebtOption {
  id: string;
  type: FastType;
  label: string;
  detail: string;
}

/** What kind of fast this is (web `FastingTypeSheet`): the day's own sunnah fasts first, then make-ups. */
export function FastTypeSheet({
  visible,
  onClose,
  recommended,
  type,
  debts,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  recommended: readonly RecommendedFastId[];
  type: FastType;
  debts: readonly DebtOption[];
  onPick: (t: FastType) => void;
}) {
  const { t } = useTranslation();
  const kinds: VoluntaryKind[] = [
    ...recommended,
    ...VOLUNTARY_KINDS.filter((k) => !(recommended as readonly string[]).includes(k)),
  ];
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('fasting.whatKindOfFast')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 8 }} testID="fast-types">
        {kinds.map((kind) => {
          const mine = (recommended as readonly string[]).includes(kind);
          const name = t(`fastingRules.voluntary.${kind}`);
          const x: FastType = { category: 'voluntary', kind };
          return (
            <Option
              key={kind}
              label={mine ? `${name} · ${t('fasting.todayTag')}` : name}
              description={t(`fastingRules.voluntaryWhen.${kind}`)}
              selected={sameType(type, x)}
              onPress={() => onPick(x)}
            />
          );
        })}
        <Text variant="small" tone="muted" weight="bold" className="pt-2">
          {t('fasting.obligatoryMakeups')}
        </Text>
        {debts.map((d) => (
          <Option
            key={d.id}
            label={d.label}
            description={d.detail}
            selected={sameType(type, d.type)}
            onPress={() => onPick(d.type)}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}

/** Asked before a fast that is disliked on its own (web `FastingMakruhModal`): the note and its source, then the
 *  person decides. */
export function CautionSheet({
  cautions,
  onClose,
  onLog,
}: {
  cautions: readonly FastCautionId[];
  onClose: () => void;
  onLog: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={cautions.length > 0}
      onClose={onClose}
      title={t('fasting.oneMoment')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView contentContainerStyle={{ gap: 12 }} testID="fast-caution">
        {cautions.map((c) => (
          <View key={c} className="gap-1.5 rounded-control border border-gold/40 bg-gold/10 p-3">
            <Text weight="bold" tone="gold">
              {t(`fastingRules.disliked.${c}`)}
            </Text>
            <Text>{t(`fastingRules.dislikedDetail.${c}`)}</Text>
            <Text variant="small" tone="muted">
              {t(`fastingRules.dislikedRef.${c}Hadith`)}
            </Text>
            <SourceLine r={CAUTION_REFS[c]} />
          </View>
        ))}
        {cautions.some((c) => c !== 'day_of_doubt') ? (
          <Text variant="small">{t('fasting.easyFixTip')}</Text>
        ) : null}
        <Button label={t('fasting.illReconsider')} onPress={onClose} fill />
        <Button label={t('fasting.logAnyway')} variant="secondary" onPress={onLog} fill />
      </ScrollView>
    </Sheet>
  );
}
