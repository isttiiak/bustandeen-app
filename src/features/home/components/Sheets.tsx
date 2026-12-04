import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/ui/Text';
import { Card } from '@/ui/Card';
import { Sheet } from '@/ui/Overlays';

import { PrayerRow } from './PrayerRow';
import { PRAYER_KEY, type DayPrayer, type PrayerId } from '../schedule';

export function TimesSheet({
  visible,
  onClose,
  prayers,
  clock,
  nextId,
}: {
  visible: boolean;
  onClose: () => void;
  /** The prayer date's times at the saved place. */
  prayers: readonly DayPrayer[];
  /** A time as the website shows it (core's formatTime, on the place's clock when it differs). */
  clock: (d: Date) => string;
  /** The row that is the next prayer, or null when the next one is not in this list (tomorrow's Fajr). */
  nextId: PrayerId | null;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('app.cardTimes')}
      closeLabel={t('app.closeSheet')}
    >
      <Card className="mb-2 overflow-hidden">
        {prayers.map((p, i) => (
          <View
            key={p.id}
            className={`flex-row items-center justify-between px-4 py-3 ${i > 0 ? 'border-t border-border' : ''} ${
              p.id === nextId ? 'bg-emerald/10' : ''
            }`}
          >
            <Text variant="lead" weight={p.id === nextId ? 'bold' : 'medium'}>
              {t(PRAYER_KEY[p.id])}
            </Text>
            <Text variant="lead" tabular weight={p.id === nextId ? 'bold' : 'regular'}>
              {clock(p.at)}
            </Text>
          </View>
        ))}
      </Card>
    </Sheet>
  );
}

export function TrackerSheet({
  visible,
  onClose,
  prayers,
  clock,
  done,
  onToggle,
  nextId,
}: {
  visible: boolean;
  onClose: () => void;
  prayers: readonly DayPrayer[];
  clock: (d: Date) => string;
  done: Record<string, boolean>;
  onToggle: (id: PrayerId) => void;
  /** The row that is the next prayer, or null when the next one is not in this list (tomorrow's Fajr). */
  nextId: PrayerId | null;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('app.cardTracker')}
      closeLabel={t('app.closeSheet')}
    >
      <Card className="mb-2 overflow-hidden">
        {prayers.map((p, i) => (
          <View key={p.id} className={i > 0 ? 'border-t border-border' : ''}>
            <PrayerRow
              name={t(PRAYER_KEY[p.id])}
              time={clock(p.at)}
              tracked={p.tracked}
              done={!!done[p.id]}
              isNext={p.id === nextId}
              doneLabel={t('home.timelineDone')}
              actionLabel={t(done[p.id] ? 'app.markUndone' : 'app.markDone', {
                name: t(PRAYER_KEY[p.id]),
              })}
              onToggle={() => onToggle(p.id)}
            />
          </View>
        ))}
      </Card>
    </Sheet>
  );
}

export function FastingSheet({
  visible,
  onClose,
  fast,
  clock,
}: {
  visible: boolean;
  onClose: () => void;
  /** The fast date's suhoor end and iftar at the saved place, or null with no place. */
  fast: { sehri: Date; maghrib: Date } | null;
  clock: (d: Date) => string;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('app.cardFasting')}
      closeLabel={t('app.closeSheet')}
    >
      <Card className="mb-2 overflow-hidden">
        {(fast
          ? ([
              [t('app.suhoorEnds'), fast.sehri],
              [t('app.iftar'), fast.maghrib],
            ] as const)
          : []
        ).map(([label, at], i) => (
          <View
            key={String(label)}
            className={`flex-row items-center justify-between px-4 py-3 ${i > 0 ? 'border-t border-border' : ''}`}
          >
            <Text variant="lead" weight="medium">
              {label}
            </Text>
            <Text variant="lead" tabular>
              {clock(at)}
            </Text>
          </View>
        ))}
      </Card>
    </Sheet>
  );
}
