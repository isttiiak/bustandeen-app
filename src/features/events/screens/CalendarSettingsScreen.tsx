import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriToday } from '@/features/hijri/store';
import {
  SettingSheet,
  SettingsGroup,
  SettingsRow,
  SwitchSetting,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { PageHead } from '@/ui/PageHead';
import { pickedBox, PickedMark } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { HOLIDAY_LISTS } from '../content/data';
import { hasHolidays, hasNationalDays, type DayEvent } from '../data/source';
import { useReviewLink } from '../hooks/useReviewLink';
import { CALENDAR_KINDS, moveLayer, toggleLayer } from '../logic/calendarPrefs';
import { weekdayName } from '../logic/text';
import { calendarStore, useCalendarPrefs } from '../store';

// Saturday, Sunday, Monday, as on the website.
const WEEK_STARTS = [6, 0, 1] as const;
const ICON: Partial<Record<DayEvent['type'], IconName>> = {
  islamic: 'moon',
  holiday: 'calendar',
  national: 'star',
};

/** The calendar's settings (web `CalendarSettingsSheet`), in the order of Fasting settings (owner, 2026-12-30). Changes apply
 *  at once. */
export function CalendarSettingsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { country } = useReviewLink();
  const prefs = useCalendarPrefs(country);
  const { layers, show, weekend, weekStart } = prefs;
  const save = calendarStore.update;
  const list = country ? HOLIDAY_LISTS[country] : undefined;
  const { hijri, named } = useHijriToday(new Date());
  const [sheet, setSheet] = useState<'layers' | 'weekend' | 'weekStart' | 'hijri' | null>(null);
  const close = () => setSheet(null);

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
    <Screen scroll testID="calendar-settings">
      <PageHead
        title={t('calendar.settings')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/calendar'))}
      />
      <SettingsGroup title={t('calendar.sShow')}>
        <SettingsRow
          icon="calendar"
          title={t('calendar.sCalendars')}
          value={layers.map((k) => t(`calendar.calLong.${k}`)).join(', ')}
          onPress={() => setSheet('layers')}
          testID="calendar-layers"
        />
        {switches.map((s) =>
          s.on ? (
            <SwitchSetting
              key={s.type}
              icon={ICON[s.type] ?? 'calendar'}
              title={s.title}
              detail={s.hint}
              value={show[s.type]}
              onChange={(v) => save({ show: { ...show, [s.type]: v } })}
            />
          ) : (
            <SettingsRow
              key={s.type}
              icon={ICON[s.type] ?? 'calendar'}
              title={s.title}
              value={s.hint}
            />
          )
        )}
      </SettingsGroup>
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
      <SettingsGroup title={t('app.calendarSettings.week')}>
        <SettingsRow
          icon="calendar"
          title={t('calendar.sWeekStart')}
          value={weekdayName(weekStart, lang, 'long')}
          onPress={() => setSheet('weekStart')}
          testID="calendar-week-start"
        />
        <SettingsRow
          icon="home"
          title={t('calendar.sWeekend')}
          value={
            Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7)
              .filter((w) => weekend.includes(w))
              .map((w) => weekdayName(w, lang, 'long'))
              .join(', ') || t('app.calendarSettings.noWeekend')
          }
          onPress={() => setSheet('weekend')}
          testID="calendar-weekend"
        />
      </SettingsGroup>
      {/* The Hijri date: the same setting as in More, as on the website. */}
      <SettingsGroup title={t('app.fastingSettings.dates')}>
        <SettingsRow
          icon="moon"
          title={t('settings.hijriSection')}
          value={formatHijri(hijri, lang, named) ?? undefined}
          onPress={() => setSheet('hijri')}
          testID="calendar-hijri"
        />
      </SettingsGroup>

      <SettingSheet
        visible={sheet === 'layers'}
        onClose={close}
        title={t('calendar.sCalendars')}
        note={t('calendar.sCalendarsHint')}
      >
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
                className={`min-h-14 flex-row items-center gap-3 rounded-control p-3 ${pickedBox(on)}`}
              >
                <PickedMark on={on} multi />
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
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'weekend'}
        onClose={close}
        title={t('calendar.sWeekend')}
        note={t('calendar.sWeekendHint')}
      >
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
                className={`min-h-tap min-w-[72px] items-center justify-center rounded-control px-2 ${pickedBox(on)}`}
              >
                <Text variant="small" weight={on ? 'bold' : 'medium'} tight>
                  {weekdayName(w, lang, 'short')}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'weekStart'}
        onClose={close}
        title={t('calendar.sWeekStart')}
      >
        {WEEK_STARTS.map((w) => (
          <Option
            key={w}
            label={weekdayName(w, lang, 'long')}
            selected={weekStart === w}
            onPress={() => {
              save({ weekStart: w });
              close();
            }}
          />
        ))}
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'hijri'}
        onClose={close}
        title={t('settings.hijriSection')}
        note={t('settings.hijriSubtitle')}
      >
        <HijriDateSetting onLeave={close} />
      </SettingSheet>
    </Screen>
  );
}
