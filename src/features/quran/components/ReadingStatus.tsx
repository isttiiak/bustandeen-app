import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { useQuranSummary } from '../hooks/useQuranSummary';
import type { ReadingCount } from '../logic/readingCount';
import { khatamAt } from '../logic/khatam';
import { clockOf } from '../logic/readerText';
import { GuestLine } from './GuestLine';

/** Today's āyāt against the goal, and the reading time of this visit (web `ScrollHeader`). A guest is told that nothing is
 *  counted. In the khatam, also where it stands (web `ReaderChips`). */
export function ReadingStatus({
  count,
  khatam = false,
}: {
  count: ReadingCount;
  khatam?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const owner = useCacheOwner();
  const { data } = useQuranSummary();
  const { pending, activeSec, paused } = useSyncExternalStore(count.subscribe, count.getStatus);

  if (owner === null) return <GuestLine className="px-5" />;
  const goal = data?.profile.dailyGoalAyat ?? 0;
  const today = digits((data?.todayAyat ?? 0) + pending, lang);
  const at = khatam && data ? khatamAt(data.profile).next : null;
  const time = digits(clockOf(activeSec), lang);
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-x-3 px-5 py-1">
      <View
        className="flex-row items-center gap-1.5"
        accessible
        accessibilityLabel={[
          t('quranReader.todayCount', { n: today }),
          goal > 0 ? t('quranReader.goalCount', { n: digits(goal, lang) }) : null,
        ]
          .filter(Boolean)
          .join(', ')}
        testID="reading-today"
      >
        <Icon name="book" size={14} color="emerald" />
        <Text variant="caption" weight="bold" tone="emerald" tabular>
          {goal > 0 ? `${today} / ${digits(goal, lang)}` : today}
        </Text>
      </View>
      {at ? (
        <Text variant="caption" tone="muted" tabular testID="khatam-at">
          {t('quranReader.khatamAt', {
            surah: digits(at.surah, lang),
            ayah: digits(at.ayah, lang),
          })}
        </Text>
      ) : null}
      <View
        className="flex-row items-center gap-1.5"
        accessible
        accessibilityLabel={`${t(paused ? 'quranReader.timerPaused' : 'quranReader.timerActive')}, ${time}`}
        testID="reading-time"
      >
        <Icon name={paused ? 'pause' : 'clock'} size={14} />
        <Text variant="caption" weight="bold" tone="muted" tabular>
          {time}
        </Text>
      </View>
    </View>
  );
}
