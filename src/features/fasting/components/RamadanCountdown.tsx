import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { HIJRI_ERA } from '@/features/events/content/data';
import { civilLong } from '@/features/events/logic/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import type { RamadanWindow } from '@bustandeen/core';
import { ArchHero } from '@/ui/Art';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { ListItem } from '@/ui/Layout';
import { Text } from '@/ui/Text';

import { RAMADAN_REFS } from '../content/refs';
import { CardTitle, Medallion, SourcesNote, Star } from './parts';

/** Before Ramadan (web `RamadanCountdown`): how long, what the date rests on, how to prepare, and its virtues. */
export function RamadanCountdown({
  window,
  basis,
  note = null,
  timetable,
  onFasting,
  onQuran,
  lang,
}: {
  window: RamadanWindow;
  /** What the date rests on, in words. */
  basis: string;
  /** The day after a possible 30th: it may be Eid. */
  note?: string | null;
  /** The timetable's card. */
  timetable: ReactNode;
  onFasting: () => void;
  onQuran: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const first = window.days[0]?.date;
  return (
    <>
      {note ? (
        <Card className="flex-row items-start gap-3 p-4" testID="ramadan-maybe-eid">
          <Icon name="moon" size={20} color="gold" />
          <Text weight="semibold" className="flex-1">
            {note}
          </Text>
        </Card>
      ) : null}
      <ArchHero testID="ramadan-countdown">
        <View className="items-center gap-1">
          <Medallion icon="moon" tone="gold" />
          <Text variant="caption" tone="heroGold" weight="bold" className="mt-1">
            {`${t('ramadan.ramadanYear', { year: digits(window.hijriYear ?? '', lang) })} ${HIJRI_ERA[lang]}`}
          </Text>
          <View accessible accessibilityRole="header" className="items-center self-stretch">
            <Text variant="display" tone="hero" tabular>
              {digits(window.daysUntil, lang)}
            </Text>
            <Text tone="hero" weight="semibold" fullWidth className="self-stretch text-center">
              {t(window.daysUntil === 1 ? 'ramadan.dayAway' : 'ramadan.daysAway')}
            </Text>
          </View>
          {first ? (
            <Text variant="small" tone="hero" fullWidth className="self-stretch text-center">
              {t('ramadan.expectedAround', { date: civilLong(first, lang) })}
            </Text>
          ) : null}
          <Text
            variant="caption"
            tone="hero"
            fullWidth
            className="self-stretch text-center opacity-90"
          >
            {basis}
          </Text>
          <Text tone="hero" weight="semibold" fullWidth className="mt-3 self-stretch text-center">
            {t('ramadan.gatesHadith')}
          </Text>
        </View>
      </ArchHero>

      {timetable}

      <Card className="gap-3 p-4">
        <CardTitle mark={<Icon name="sun" size={20} color="gold" />}>
          {t('ramadan.prepareHeart')}
        </CardTitle>
        <ListItem
          title={t('ramadan.clearQada')}
          leading={<Icon name="refresh" size={20} color="emerald" />}
          onPress={onFasting}
          testID="prepare-qada"
        />
        <ListItem
          title={t('ramadan.warmUpShaban')}
          leading={<Icon name="moon" size={20} color="emerald" />}
          onPress={onFasting}
        />
        <ListItem
          title={t('ramadan.buildQuranHabit')}
          leading={<Icon name="book" size={20} color="emerald" />}
          onPress={onQuran}
          testID="prepare-quran"
        />
      </Card>

      <Card className="gap-2 p-4">
        <CardTitle mark={<Star size={20} color="gold" />}>{t('ramadan.whyThisMonth')}</CardTitle>
        <Text>{t('ramadan.fastingHadith')}</Text>
        <Text>{t('ramadan.nightOfDecree')}</Text>
        <Text>{t('ramadan.laylatAlQadrHadith')}</Text>
      </Card>
      <SourcesNote
        refs={[RAMADAN_REFS.gates, RAMADAN_REFS.shaban, RAMADAN_REFS.decree, RAMADAN_REFS.standing]}
      />
    </>
  );
}
