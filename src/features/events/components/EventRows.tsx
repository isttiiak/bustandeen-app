import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import type { MoonOpen } from '@/features/hijri/store';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { SpecialDayId } from '../content/data';
import {
  addDays,
  eventKind,
  type DayEvent,
  type EventKind,
  type UpcomingEvent,
} from '../data/source';
import { civil, civilShort, eventDetail, eventTitle, hijriDay, inDays } from '../logic/text';

/** The mark of each kind of day: a shape as well as a colour (circle, square, diamond as on the web). An optional holiday
 *  has an empty square. */
export function Mark({ type, size = 12 }: { type: EventKind; size?: number }) {
  const theme = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {type === 'islamic' ? (
        <Circle cx={6} cy={6} r={5} fill={theme.color('emerald')} />
      ) : type === 'holiday' ? (
        <Rect x={1.5} y={1.5} width={9} height={9} rx={2} fill={theme.color('danger')} />
      ) : type === 'optional' ? (
        <Rect
          x={2.25}
          y={2.25}
          width={7.5}
          height={7.5}
          rx={1.5}
          fill="none"
          stroke={theme.color('ink')}
          strokeOpacity={0.7}
          strokeWidth={1.5}
        />
      ) : (
        <Rect
          x={2.5}
          y={2.5}
          width={7}
          height={7}
          fill={theme.color('gold')}
          transform="rotate(45 6 6)"
        />
      )}
    </Svg>
  );
}

function Rows({ children }: { children: ReactNode[] }) {
  return (
    <Card className="px-3.5 py-1">
      {children.map((child, i) => (
        <View key={i} className={i > 0 ? 'border-t border-border/70' : ''}>
          {child}
        </View>
      ))}
    </Card>
  );
}

const ROW = 'min-h-14 flex-row items-center gap-3 py-2';

/** Today's events. Islamic days open their page; holidays and national days are only named. */
export function TodayRows({
  ymd,
  events,
  moon,
  onOpen,
}: {
  ymd: string;
  events: readonly DayEvent[];
  moon: MoonOpen;
  onOpen: (id: SpecialDayId) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <Rows>
      {events.map((e, i) => {
        const name = eventTitle(e, ymd, moon.expected, t, lang);
        const detail = eventDetail(e, t, lang);
        const eve = civil(addDays(ymd, -1), lang, {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
        });
        const notes = [
          ...(e.type === 'islamic' && e.night ? [t('calendar.nightNote', { eve })] : []),
          ...(e.type === 'holiday' && e.holiday.dayAfterNight
            ? [t('calendar.dayAfterNight', { eve })]
            : []),
          ...(eventKind(e) === 'optional' ? [t('calendar.optionalNote')] : []),
        ];
        const label = [name, detail, ...notes].join(', ');
        const body = (
          <>
            <Mark type={eventKind(e)} />
            <View className="flex-1">
              <Text weight="semibold">{name}</Text>
              <Text variant="small" tone="muted">
                {detail}
              </Text>
              {notes.map((note) => (
                <Text key={note} variant="small" tone="muted">
                  {note}
                </Text>
              ))}
            </View>
          </>
        );
        return e.type === 'islamic' ? (
          <PressableScale
            key={i}
            onPress={() => onOpen(e.id)}
            accessibilityRole="button"
            accessibilityLabel={label}
            className={ROW}
          >
            {body}
            <Icon name="chevron-end" size={18} mirrorInRtl />
          </PressableScale>
        ) : (
          <View key={i} accessible accessibilityLabel={label} className={ROW}>
            {body}
          </View>
        );
      })}
    </Rows>
  );
}

/** The next days, with how far away each one is. */
export function UpcomingRows({
  rows,
  moon,
  onOpen,
}: {
  rows: readonly UpcomingEvent[];
  moon: MoonOpen;
  onOpen: (ymd: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <Rows>
      {rows.map(({ ymd, hijri, daysAway, event }) => {
        const name = eventTitle(event, ymd, moon.expected, t, lang);
        // A day that is here or past has no countdown.
        const when = daysAway > 0 ? inDays(daysAway, t, lang) : null;
        const dates = `${civilShort(ymd, lang)} · ${hijriDay(hijri, lang, moon.namedOf(ymd))}`;
        return (
          <PressableScale
            key={`${ymd}-${event.type}-${name}`}
            onPress={() => onOpen(ymd)}
            accessibilityRole="button"
            accessibilityLabel={[
              name,
              t(`calendar.kind.${eventKind(event)}`),
              dates,
              ...(when ? [when] : []),
            ].join(', ')}
            className={ROW}
          >
            <View className="w-12 items-center rounded-control bg-surface py-1">
              <Text variant="lead" weight="bold" tight tabular>
                {digits(Number(ymd.slice(8)), lang)}
              </Text>
              <Text variant="caption" tone="muted" tight>
                {civil(ymd, lang, { weekday: 'short' })}
              </Text>
            </View>
            <View className="flex-1">
              <Text weight="semibold">{name}</Text>
              <View className="flex-row items-center gap-1.5">
                <Mark type={eventKind(event)} />
                <Text variant="small" tone="muted" className="flex-1">
                  {dates}
                </Text>
              </View>
              {when ? (
                <Text variant="small" tone="gold" weight="semibold">
                  {when}
                </Text>
              ) : null}
            </View>
          </PressableScale>
        );
      })}
    </Rows>
  );
}
