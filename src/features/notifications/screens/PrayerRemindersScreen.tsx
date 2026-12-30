import { formatTime, placeToday, prayerDate } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useNow, useZoneMismatch } from '@/features/home/hooks';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { PRAYER_NAME_KEY } from '@/features/prayer-times/logic/timeline';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { askExactAlarms, askNotifications, sendTestReminder } from '@/platform/reminders';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Switch } from '@/ui/Inputs';
import { ListItem, SectionTitle } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ReminderAsk, type AskStep } from '../components/ReminderAsk';
import { askPhone, ReminderNotice } from '../components/ReminderNotice';
import {
  prayerEndsAt,
  prayerEndText,
  prayerReminderTitle,
  prayerTimesAt,
} from '../hooks/usePrayerReminderSync';
import { planPrayerReminders, PRAYER_HORIZON_DAYS, PRAYERS } from '../logic/prayerReminders';
import {
  choosePrayerReminder,
  choosePrayerReminders,
  reminderPermissionsNow,
  usePrayerReminders,
  useReminderPermissions,
} from '../store';

const TEST_SECONDS = 10;

/**
 * Reminders at the five prayer times (N-01, without adhan; owner, 2026-12-27), opened from More and the Prayer Times page.
 * Off until the person turns them on, which is when the phone is asked, after a plain explanation. What stands in the way is
 * said below the switch with the way to change it.
 */
export function PrayerRemindersScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { on, prayers } = usePrayerReminders();
  const allowed = useReminderPermissions();
  const place = useSavedPlace();
  const placeVersion = usePlaceVersion();
  const prayerRev = usePrayerSettingsRev();
  const now = useNow(60_000);
  const mismatch = useZoneMismatch(now);
  const [ask, setAsk] = useState<{ step: AskStep; open: boolean }>({
    step: 'notifications',
    open: false,
  });
  const closeAsk = () => setAsk((a) => ({ ...a, open: false }));

  const { times, ends, next, nextEnds } = useMemo(() => {
    if (!place) return { times: null, ends: null, next: null, nextEnds: null };
    const timesOf = prayerTimesAt(place);
    const from = prayerDate(now);
    const endsOf = prayerEndsAt(place);
    // Iftar's reminder comes at Maghrib too, so it is not taken out here.
    const [first] = planPrayerReminders({
      now,
      from,
      prayers,
      timesOf,
      iftarDays: new Set(),
      days: 3,
    });
    return {
      times: timesOf(placeToday(now)),
      ends: endsOf(placeToday(now)),
      next: first,
      nextEnds: first ? endsOf(first.id.slice(0, 10))[first.prayer] : null,
    };
    // The versions are signals only: what they stand for is read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [place, now, prayers, placeVersion, prayerRev]);

  const channelName = t('prayerReminders.title');
  /** After the first permission: the second, where this phone has one and it is not given. */
  const askExactNext = () => {
    const p = reminderPermissionsNow();
    if (p?.notifications === 'granted' && !p.exact) setAsk({ step: 'exact', open: true });
  };
  const askPhoneToShow = async () => {
    await askPhone(() => askNotifications('prayer', channelName));
    askExactNext();
  };
  const turn = (v: boolean) => {
    if (v && allowed?.notifications === 'ask') {
      setAsk({ step: 'notifications', open: true });
      return;
    }
    choosePrayerReminders(v);
    if (v) askExactNext();
  };
  const go = () => {
    closeAsk();
    if (ask.step === 'exact') {
      void askPhone(askExactAlarms);
      return;
    }
    choosePrayerReminders(true);
    void askPhoneToShow();
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/more'));

  const shown = allowed?.notifications === 'granted' && !allowed.muted.prayer;
  const notice = !on ? null : !place ? (
    <ReminderNotice
      text={t('prayerTimes.setLocationPrompt')}
      action={t('home.setLocationShort')}
      onPress={() => router.push('/place')}
      testID="prayer-remind-place"
    />
  ) : allowed && allowed.notifications !== 'granted' ? (
    <ReminderNotice
      text={t('fasting.remindersBlocked')}
      action={t('fasting.remindersAllow')}
      onPress={() =>
        allowed.notifications === 'ask' ? void askPhoneToShow() : void Linking.openSettings()
      }
      testID="prayer-remind-blocked"
    />
  ) : allowed?.muted.prayer ? (
    <ReminderNotice
      text={t('prayerReminders.muted')}
      action={t('fasting.remindersAllow')}
      onPress={() => void Linking.openSettings()}
      testID="prayer-remind-muted"
    />
  ) : allowed && !allowed.exact ? (
    <ReminderNotice
      text={t('fasting.remindersLate')}
      action={t('fasting.remindersExact')}
      onPress={() => void askPhone(askExactAlarms)}
      testID="prayer-remind-late"
    />
  ) : null;

  return (
    <Screen scroll testID="prayer-reminders-screen">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
        <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('prayerReminders.title')}
        </Text>
      </View>

      <View className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 p-3">
        <View className="flex-1">
          <Text weight="semibold">{t('prayerReminders.main')}</Text>
          <Text variant="small" tone="muted">
            {t('prayerReminders.mainDetail')}
          </Text>
        </View>
        <Switch
          value={on}
          onValueChange={turn}
          label={t('prayerReminders.main')}
          testID="prayer-remind"
        />
      </View>
      {notice}
      {on && mismatch ? (
        <ReminderNotice
          text={t('home.zoneMismatchDesc', {
            place: mismatch.place,
            time: digits(mismatch.time, lang),
          })}
          action={t('home.zoneMismatchUpdate')}
          onPress={() => router.push('/place')}
          testID="prayer-remind-zone"
        />
      ) : null}

      {on ? (
        <Card className="gap-2 p-4">
          <SectionTitle icon="clock">{t('prayerReminders.which')}</SectionTitle>
          {place ? (
            <Text variant="small" tone="muted">
              {t('prayerReminders.timesFor', { place: placeLabel(place.name, lang) })}
            </Text>
          ) : null}
          {PRAYERS.map((p) => {
            const name = t(PRAYER_NAME_KEY[p]);
            const at = times?.[p];
            const end = ends?.[p];
            return (
              <View key={p} className="flex-row items-center gap-3 border-t border-border">
                <View className="flex-1 py-1.5">
                  <Text weight="semibold">{name}</Text>
                  {at && end ? (
                    <Text variant="small" tone="muted" fullWidth>
                      {prayerEndText(end, lang, t).replace(/ (AM|PM)/g, '\u00a0$1')}
                    </Text>
                  ) : null}
                </View>
                {times ? (
                  <Text variant="small" tone="muted" tabular tight>
                    {at ? digits(formatTime(at), lang) : '–'}
                  </Text>
                ) : null}
                <Switch
                  value={prayers.includes(p)}
                  onValueChange={(v) => choosePrayerReminder(p, v)}
                  label={t('prayerReminders.rowLabel', { name })}
                  testID={`prayer-remind-${p}`}
                />
              </View>
            );
          })}
          {times && PRAYERS.some((p) => !times[p]) ? (
            <Text variant="small" tone="muted" testID="prayer-remind-no-time">
              {t('prayerReminders.noTime')}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {on && place && shown ? (
        <Card className="gap-2 p-4" testID="prayer-remind-check">
          <SectionTitle icon="bell">{t('prayerReminders.check')}</SectionTitle>
          {next ? (
            <View accessible>
              <Text variant="small" tone="muted">
                {t('prayerReminders.next')}
              </Text>
              <Text weight="semibold">{prayerReminderTitle(next, place, lang, t)}</Text>
              {nextEnds ? <Text variant="small">{prayerEndText(nextEnds, lang, t)}</Text> : null}
            </View>
          ) : null}
          <Allowed text={t('prayerReminders.allowed')} />
          {allowed.exact ? <Allowed text={t('prayerReminders.allowedExact')} /> : null}
          <Button
            label={t('prayerReminders.test')}
            variant="secondary"
            fill
            onPress={() =>
              void sendTestReminder(
                'prayer',
                channelName,
                { title: t('prayerReminders.testTitle'), body: t('prayerReminders.testBody') },
                TEST_SECONDS
              ).catch((e: unknown) =>
                console.error('Test reminder not set', e instanceof Error ? e.name : 'unknown')
              )
            }
            testID="prayer-remind-test"
          />
          <Text variant="small" tone="muted" className="self-stretch text-center" fullWidth>
            {t('prayerReminders.testDetail')}
          </Text>
        </Card>
      ) : null}

      <ListItem
        title={t('prayerReminders.fasting')}
        subtitle={t('prayerReminders.fastingDetail')}
        leading={<Icon name="moon" size={20} color="emerald" />}
        onPress={() => router.push('/fasting-settings')}
        testID="prayer-remind-fasting"
      />
      {on ? (
        <Text variant="small" tone="muted">
          {t('prayerReminders.ahead', { n: digits(PRAYER_HORIZON_DAYS, lang) })}
        </Text>
      ) : null}

      <ReminderAsk step={ask.step} visible={ask.open} onGo={go} onNo={closeAsk} />
    </Screen>
  );
}

function Allowed({ text }: { text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon name="check" size={18} color="emerald" />
      <Text variant="small" className="flex-1">
        {text}
      </Text>
    </View>
  );
}
