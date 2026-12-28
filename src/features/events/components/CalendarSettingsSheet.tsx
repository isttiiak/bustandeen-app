import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Option, Switch } from '@/ui/Inputs';
import { SectionTitle } from '@/ui/Layout';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { HOLIDAY_LISTS } from '../content/data';
import { hasHolidays, hasNationalDays, type DayEvent } from '../data/source';
import { CALENDAR_KINDS, moveLayer, toggleLayer } from '../logic/calendarPrefs';
import { weekdayName } from '../logic/text';
import { calendarStore, useCalendarPrefs } from '../store';

// Saturday, Sunday, Monday, as on the website.
const WEEK_STARTS = [6, 0, 1] as const;

/**
 * The calendar's settings (web `CalendarSettingsSheet`). Changes apply at once. The place row is not here yet.
 */
export function CalendarSettingsSheet({
  visible,
  onClose,
  country,
}: {
  visible: boolean;
  onClose: () => void;
  country: string | null;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const { height } = useWindowDimensions();
  const prefs = useCalendarPrefs(country);
  const { layers, show, weekend, weekStart } = prefs;
  const save = calendarStore.update;
  const list = country ? HOLIDAY_LISTS[country] : undefined;

  // The ones that are on first, in their order: it is the order a day shows them in.
  const rows = [...layers, ...CALENDAR_KINDS.filter((k) => !layers.includes(k))];
  const switches: { type: DayEvent['type']; title: string; hint: string; on: boolean }[] = [
    {
      type: 'islamic',
      title: t('calendar.sIslamic'),
      hint: t('calendar.sIslamicHint'),
      on: true,
    },
    {
      type: 'holiday',
      title: t('calendar.sHolidays'),
      hint: list
        ? t('calendar.sHolidaysHint', {
            country: list.country[lang],
            years: list.years.map((y) => digits(y.year, lang)).join(', '),
          })
        : t('calendar.sHolidaysNone'),
      on: hasHolidays(country),
    },
    {
      type: 'national',
      title: t('calendar.sNational'),
      hint: t(hasNationalDays(country) ? 'calendar.sNationalHint' : 'calendar.sHolidaysNone'),
      on: hasNationalDays(country),
    },
  ];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('calendar.settings')}
      closeLabel={t('calendar.done')}
    >
      {/* Plain style props: NativeWind class names are not wired to the gesture-handler ScrollView. */}
      <ScrollView
        style={{ maxHeight: height * 0.62 }}
        contentContainerStyle={{ gap: 24, paddingBottom: 12 }}
      >
        <View className="gap-2">
          <SectionTitle>{t('calendar.sCalendars')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('calendar.sCalendarsHint')}
          </Text>
          {rows.map((k) => {
            const at = layers.indexOf(k);
            const on = at >= 0;
            const last = on && layers.length === 1;
            const name = t(`calendar.calLong.${k}`);
            const hint = last ? t('calendar.sLastOne') : k === 'bn' ? t('calendar.sBnHint') : null;
            return (
              <View key={k} className="flex-row items-center gap-1.5">
                <PressableScale
                  haptic="select"
                  disabled={last}
                  onPress={() => save({ layers: toggleLayer(layers, k) })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={hint ? `${name}, ${hint}` : name}
                  containerClassName="flex-1"
                  className={`min-h-14 flex-row items-center gap-3 rounded-control border p-3 ${
                    on ? 'border-emerald bg-emerald/10' : 'border-border bg-surface/50'
                  }`}
                >
                  <View
                    className={`h-6 w-6 items-center justify-center rounded-md border-2 ${
                      on ? 'border-emerald-dim bg-emerald-dim' : 'border-border'
                    }`}
                  >
                    {on ? <Icon name="check" size={14} color="on-color" /> : null}
                  </View>
                  <View className="flex-1">
                    <Text weight={on ? 'bold' : 'medium'}>{name}</Text>
                    {hint ? (
                      <Text variant="small" tone="muted">
                        {hint}
                      </Text>
                    ) : null}
                  </View>
                </PressableScale>
                {on && layers.length > 1 ? (
                  <>
                    <IconButton
                      icon="chevron-up"
                      label={t('calendar.moveUp', { name })}
                      disabled={at === 0}
                      onPress={() => save({ layers: moveLayer(layers, k, -1) })}
                    />
                    <IconButton
                      icon="chevron-down"
                      label={t('calendar.moveDown', { name })}
                      disabled={at === layers.length - 1}
                      onPress={() => save({ layers: moveLayer(layers, k, 1) })}
                    />
                  </>
                ) : null}
              </View>
            );
          })}
        </View>

        <View className="gap-2">
          <SectionTitle>{t('calendar.sShow')}</SectionTitle>
          {switches.map((s) => (
            <View
              key={s.type}
              className="min-h-14 flex-row items-center gap-3 rounded-control border border-border bg-surface/50 p-3"
            >
              <View className="flex-1">
                <Text weight="semibold">{s.title}</Text>
                <Text variant="small" tone="muted">
                  {s.hint}
                </Text>
              </View>
              {s.on ? (
                <Switch
                  value={show[s.type]}
                  onValueChange={(v) => save({ show: { ...show, [s.type]: v } })}
                  label={s.title}
                />
              ) : null}
            </View>
          ))}
          {list && show.holiday ? (
            <View>
              <Text variant="caption" tone="muted" weight="semibold">
                {t('calendar.sHolidaySources')}
              </Text>
              {list.years
                .flatMap((y) => y.titles)
                .map((title) => (
                  <Text key={title} variant="caption" tone="muted">
                    {title}
                  </Text>
                ))}
            </View>
          ) : null}
        </View>

        <View className="gap-2">
          <SectionTitle>{t('calendar.sWeekend')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('calendar.sWeekendHint')}
          </Text>
          {/* Wraps instead of seven across: seven 48 dp targets do not fit a 360 dp phone with large text. */}
          <View className="flex-row flex-wrap gap-2">
            {Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7).map((w) => {
              const on = weekend.includes(w);
              return (
                <PressableScale
                  key={w}
                  haptic="select"
                  onPress={() =>
                    save({ weekend: on ? weekend.filter((x) => x !== w) : [...weekend, w] })
                  }
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={weekdayName(w, lang, 'long')}
                  className={`min-h-tap min-w-[72px] items-center justify-center rounded-control border px-2 ${
                    on ? 'border-warm bg-warm/20' : 'border-border bg-surface/50'
                  }`}
                >
                  <Text variant="small" weight={on ? 'bold' : 'medium'} tight>
                    {weekdayName(w, lang, 'short')}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View className="gap-2">
          <SectionTitle>{t('calendar.sWeekStart')}</SectionTitle>
          {WEEK_STARTS.map((w) => (
            <Option
              key={w}
              label={weekdayName(w, lang, 'long')}
              selected={weekStart === w}
              onPress={() => save({ weekStart: w })}
            />
          ))}
        </View>

        {/* The Hijri date: the same setting as on the Settings screen, as on the website. */}
        <View className="gap-2">
          <SectionTitle>{t('settings.hijriSection')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('settings.hijriSubtitle')}
          </Text>
          <HijriDateSetting onLeave={onClose} />
        </View>
      </ScrollView>
      <View className="pt-3">
        <Button label={t('calendar.done')} fill onPress={onClose} />
      </View>
    </Sheet>
  );
}
