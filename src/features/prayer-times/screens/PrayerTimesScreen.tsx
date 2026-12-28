import { getCurrentAndNextPrayer } from '@bustandeen/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useNow } from '@/features/home/hooks';
import { applySim, useProto } from '@/features/home/proto';
import { PrayerRemindersRow } from '@/features/notifications/components/PrayerRemindersRow';
import { PlacePicker } from '@/features/place/components/PlacePicker';
import { usePickerScreen } from '@/features/place/hooks/usePickerScreen';
import { useRenameRawPlace } from '@/features/place/hooks/usePlacePicker';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useLang } from '@/features/settings/langStore';
import { formatHijri } from '@/features/hijri/logic/format';
import { hijriOfDay } from '@/features/hijri/logic/inputs';
import { useHijriRev, useHijriToday } from '@/features/hijri/store';
import { addDays, calendarDay, noonOf } from '@/lib/days';
import { prefStore } from '@/lib/prefs';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Chip } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import { DayNav } from '../components/DayNav';
import { DefaultsSuggestion } from '../components/DefaultsSuggestion';
import { LiveClock } from '../components/LiveClock';
import { SettingsSheet } from '../components/SettingsSheet';
import { Sources } from '../components/Sources';
import { Timeline } from '../components/Timeline';
import { useOtherPrayerDay, usePrayerDay } from '../hooks/usePrayerDay';

/**
 * The Prayer Times page (F-20, website `pages/PrayerTimes.tsx`), opened from Home's "Prayer times" card. In the
 * website's order: the toolbar (place, settings), the "usual times" card, the arch with the live clock, the day's
 * timeline, the way to the prayer reminders and the sources. `/prayer-times?settings=1` opens the settings sheet. The compass button opens the Qibla
 * screen (F-22). Musafir mode (F-26) is its own task, so its settings row waits for it.
 */
export function PrayerTimesScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { scrollRef, onSuggested, saySaved } = usePickerScreen();
  const params = useLocalSearchParams<{ settings?: string }>();
  const proto = useProto();
  const sim = (d: Date) => applySim(d, proto.simMinutes, proto.simAt);
  // A minute tick for the timeline's past / now / next; the clock card ticks every second on its own.
  const now = sim(useNow(60_000));
  const day = usePrayerDay(now);
  useRenameRawPlace();

  const [settingsOpen, setSettingsOpen] = useState(params.settings === '1');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const info = useMemo(
    () => (day ? getCurrentAndNextPrayer(day.times, now, day.place) : null),
    [day, now]
  );
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const dateOf = (d: string, weekday: 'long' | 'short', month: 'long' | 'short') =>
    noonOf(d).toLocaleDateString(locale, { weekday, year: 'numeric', month, day: 'numeric' });
  const today = calendarDay(now);
  const date = dateOf(today, 'long', 'long');
  const hijriToday = useHijriToday(now);
  const hijri = formatHijri(hijriToday.hijri, lang, hijriToday.named) ?? t('app.hijriFallback');

  // The day in the list, counted from today, so it is today's again after midnight.
  const [away, setAway] = useState(0);
  const shownDay = addDays(today, away);
  const otherDay = useOtherPrayerDay(away ? shownDay : null);
  const listed = away ? otherDay : day;
  // On another day nothing is over, open or next: its rows are read from just before it begins.
  const listNow = otherDay ? new Date(otherDay.times.fajr.getTime() - 60_000) : now;
  useHijriRev();
  const move = (to: number) => {
    setAway(to);
    setExpanded(null);
  };

  return (
    <Screen scroll form scrollRef={scrollRef} testID="prayer-times-screen">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
        <PressableScale
          onPress={() => router.push('/qibla')}
          accessibilityRole="button"
          accessibilityLabel={t('qibla.title')}
          className="min-h-tap flex-row items-center gap-1.5 rounded-full border border-emerald/60 bg-emerald/15 px-3.5"
          testID="pt-qibla"
        >
          <Icon name="compass" size={20} color="emerald" />
          <Text variant="small" weight="bold" tone="emerald" tight>
            {t('app.quickQibla')}
          </Text>
        </PressableScale>
        <View className="flex-1 flex-row justify-end">
          {day ? (
            <Chip
              label={placeLabel(day.place.name, lang)}
              onPress={() => setSettingsOpen(true)}
              maxScale={LABEL_MAX_SCALE}
              testID="pt-place-chip"
            />
          ) : null}
        </View>
        <IconButton
          icon="sliders"
          label={t('prayerTimeSettings.title')}
          onPress={() => setSettingsOpen(true)}
          testID="pt-settings"
        />
      </View>

      {day ? <DefaultsSuggestion /> : null}

      {!day ? (
        <Card className="gap-3 p-4">
          <Text weight="semibold">{t('prayerTimes.setLocationPrompt')}</Text>
          <PlacePicker onSaved={saySaved} onSuggested={onSuggested} />
        </Card>
      ) : null}

      <LiveClock
        times={day?.times ?? null}
        entries={day?.entries ?? []}
        place={day?.place ?? null}
        onSimNow={proto.simMinutes == null ? undefined : sim}
        header={
          <>
            <Text variant="h1" tone="hero" className="text-center">
              {t('prayerTimes.title')}
            </Text>
            <Text variant="small" tone="hero" className="text-center opacity-80">
              {date}
            </Text>
            <Text variant="caption" tone="heroGold" className="text-center">
              {hijri}
            </Text>
          </>
        }
      />

      {day && info ? (
        <>
          <DayNav
            date={away ? dateOf(shownDay, 'short', 'short') : t('common.today')}
            hijri={
              away
                ? (formatHijri(hijriOfDay(shownDay, prefStore), lang) ?? '')
                : dateOf(today, 'short', 'short')
            }
            other={otherDay?.times ?? null}
            onMove={(delta) => move(away + delta)}
            onToday={() => move(0)}
          />
          <Timeline
            entries={listed?.entries ?? []}
            now={listNow}
            current={away ? null : info.current}
            next={away ? null : { id: info.next, time: info.nextTime }}
            inForbiddenGap={!away && info.inForbiddenGap}
            expanded={expanded}
            onToggle={(key) => setExpanded((k) => (k === key ? null : key))}
          />
          <PrayerRemindersRow testID="pt-reminders" />
          <Sources open={sourcesOpen} onToggle={() => setSourcesOpen((o) => !o)} />
        </>
      ) : null}

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Screen>
  );
}
