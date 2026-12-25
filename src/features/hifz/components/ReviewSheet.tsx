import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { loadSurah, type AyahSpot } from '@/content/quran/text';
import { ArabicText } from '@/features/quran/components/ArabicText';
import { nameOf } from '@/features/quran/logic/names';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button, IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text, type TextTone } from '@/ui/Text';

import { hintStep, recallWords } from '../logic/recall';
import type { HifzResult } from '../types';

const ANSWERS: { result: HifzResult; icon: IconName; tone: TextTone; box: string }[] = [
  { result: 'forgot', icon: 'close', tone: 'danger', box: 'border-danger/40 bg-danger/10' },
  { result: 'hesitant', icon: 'info', tone: 'gold', box: 'border-gold/40 bg-gold/10' },
  { result: 'easy', icon: 'check', tone: 'emerald', box: 'border-emerald/40 bg-emerald/10' },
];

/**
 * Reciting one āyah from memory (web `HifzReviewModal`): every word is hidden, a tap shows one, the hint shows more from the
 * start, and then the person says themself how it went. Mount it when it opens: each time starts hidden.
 */
export function ReviewSheet({
  spot: { surah, ayah },
  onClose,
  onResult,
}: {
  spot: AyahSpot;
  onClose: () => void;
  onResult: (result: HifzResult) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { height } = useWindowDimensions();
  const words = useMemo(() => recallWords(loadSurah(surah).ayahs[ayah - 1] ?? ''), [surah, ayah]);
  /** Shown from the start of the āyah. */
  const [hint, setHint] = useState(0);
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  /** A double tap answers once. */
  const done = useRef(false);
  const step = hintStep(words.length);

  const toggle = (i: number) =>
    setOpened((old) => {
      const next = new Set(old);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <Sheet
      visible
      guarded
      onClose={onClose}
      title={`${nameOf(surah, lang)} · ${t('hifz.ayahNo', { n: digits(ayah, lang) })}`}
      closeLabel={t('app.closeSheet')}
    >
      <View className="shrink gap-3" testID="hifz-review">
        <ScrollView
          className="shrink grow-0 rounded-control border border-border bg-surface/50"
          style={{ maxHeight: height * 0.4 }}
        >
          <View className="flex-row flex-wrap gap-x-1.5 gap-y-1 p-3" style={{ direction: 'rtl' }}>
            {words.map((word, i) => {
              const shown = i < hint || opened.has(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => toggle(i)}
                  accessibilityRole="button"
                  // A hidden word must not be read out.
                  accessibilityLabel={
                    shown ? word : t('app.hifz.hiddenWord', { n: digits(i + 1, lang) })
                  }
                  className={`min-h-tap justify-center rounded ${shown ? '' : 'bg-border'}`}
                  testID={`word-${i}`}
                >
                  <View className={shown ? '' : 'opacity-0'}>
                    <ArabicText size={24} line={2}>
                      {word}
                    </ArabicText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="small" tone="muted">
            {t('hifz.hint')}
          </Text>
          <IconButton
            icon="minus"
            label={t('app.hifz.fewerWords')}
            disabled={hint === 0}
            onPress={() => setHint((n) => Math.max(0, n - step))}
            testID="hint-less"
          />
          <Text variant="small" tabular testID="hint-count">
            {`${digits(hint, lang)} / ${digits(words.length, lang)}`}
          </Text>
          <IconButton
            icon="plus"
            label={t('app.hifz.moreWords')}
            disabled={hint === words.length}
            onPress={() => setHint((n) => Math.min(words.length, n + step))}
            testID="hint-more"
          />
          <View className="ms-auto">
            <Button
              variant="quiet"
              label={t('hifz.revealAll')}
              onPress={() => setHint(words.length)}
              testID="hint-all"
            />
          </View>
        </View>
        <Text variant="small" tone="muted" fullWidth className="text-center">
          {t('hifz.howWasRecall')}
        </Text>
        <View className="flex-row gap-2">
          {ANSWERS.map(({ result, icon, tone, box }) => (
            <PressableScale
              key={result}
              onPress={() => {
                if (done.current) return;
                done.current = true;
                onResult(result);
              }}
              accessibilityRole="button"
              accessibilityLabel={t(`hifz.${result}`)}
              containerClassName="flex-1"
              className={`min-h-tap items-center justify-center gap-1 rounded-control border px-1 py-2.5 ${box}`}
              testID={`recall-${result}`}
            >
              <Icon name={icon} size={20} color={tone as 'danger' | 'gold' | 'emerald'} />
              <Text variant="small" weight="bold" tone={tone} className="text-center">
                {t(`hifz.${result}`)}
              </Text>
            </PressableScale>
          ))}
        </View>
      </View>
    </Sheet>
  );
}
