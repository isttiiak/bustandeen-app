import type { FastCautionId, RecommendedFastId } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { Button } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { CAUTION_REFS } from '../content/refs';
import type { FastingStatus, VoluntaryKind } from '../types';
import { SourceLine } from './parts';

export type FastType =
  | { category: 'voluntary'; kind: VoluntaryKind }
  /** `ramadan` is never offered: only a fast already logged as one has it. */
  | { category: 'qada' | 'kaffarah' | 'ramadan' }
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

/** Fasts with no date of their own: they may be kept on any day that is not forbidden. */
const ANY_DAY: readonly VoluntaryKind[] = ['dawud', 'general'];

/** The kinds a day can be: its own sunnah fasts, the ones for any day, and what is logged or chosen already. The website
 *  lists every kind on every day, so ʿArafah could be logged in Rajab (owner's phone test, 2026-12-28). */
export function kindsFor(
  recommended: readonly RecommendedFastId[],
  chosen: FastType
): VoluntaryKind[] {
  const mine = [...recommended, ...ANY_DAY];
  return chosen.category === 'voluntary' && !mine.includes(chosen.kind)
    ? [chosen.kind, ...mine]
    : mine;
}

/** What kind of fast this is (web `FastingTypeSheet`): the day's own sunnah fasts first, then make-ups. For a `logged` fast it
 *  is where that is put right: what became of it, its kind, or taking it off. */
export function FastTypeSheet({
  visible,
  onClose,
  recommended,
  type,
  debts,
  onPick,
  logged,
}: {
  visible: boolean;
  onClose: () => void;
  recommended: readonly RecommendedFastId[];
  type: FastType;
  debts: readonly DebtOption[];
  onPick: (t: FastType) => void;
  logged?: {
    status: FastingStatus;
    onStatus?: (status: FastingStatus) => void;
    onRemove: () => void;
  };
}) {
  const { t } = useTranslation();
  const kinds = kindsFor(recommended, type);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(logged ? 'app.fasting.edit' : 'fasting.whatKindOfFast')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 8 }} testID="fast-types">
        {logged?.onStatus ? (
          <>
            {(['completed', 'broken'] as const).map((status) => (
              <Option
                key={status}
                label={t(`fasting.${status}`)}
                selected={logged.status === status}
                onPress={() => logged.onStatus?.(status)}
                testID={`fast-status-${status}`}
              />
            ))}
            <Text variant="small" tone="muted" weight="bold" className="pt-2">
              {t('fasting.whatKindOfFast')}
            </Text>
          </>
        ) : null}
        {kinds.map((kind) => {
          const mine = (recommended as readonly string[]).includes(kind);
          const name = t(`fastingRules.voluntary.${kind}`);
          const x: FastType = { category: 'voluntary', kind };
          return (
            <Option
              key={kind}
              label={mine ? `${name} · ${t('app.fasting.thisDay')}` : name}
              description={t(`fastingRules.voluntaryWhen.${kind}`)}
              selected={sameType(type, x)}
              onPress={() => onPick(x)}
              testID={`fast-kind-${kind}`}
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
            testID={`fast-debt-${d.id}`}
          />
        ))}
        {logged ? (
          <Button
            label={t('fasting.removeLogAriaLabel')}
            icon="trash"
            variant="secondary"
            onPress={logged.onRemove}
            fill
            testID="fast-remove"
          />
        ) : null}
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
