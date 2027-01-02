import { resolveHijriDay } from '@bustandeen/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { HIJRI_MONTHS } from '@/features/events/content/data';
import { civil } from '@/features/events/logic/text';
import { MonthReminderSetting } from '@/features/notifications/components/MonthReminderSetting';
import { useLang } from '@/features/settings/langStore';
import { islamicDay } from '@/lib/days';
import { Button } from '@/ui/Button';
import { useChosen } from '@/ui/chosen';
import { Icon } from '@/ui/Icon';
import { Option, Switch } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { countryNameIn, formatHijri } from '../logic/format';
import {
  chooseEveryMonth,
  chooseHijri,
  useAutoOffer,
  useEveryMonth,
  useHijriAnswers,
  useHijriAutomatic,
  useHijriChoice,
  useHijriToday,
} from '../store';
import { CountryChoice } from './CountryChoice';
import { YourAnswer } from './YourAnswer';

// The Hijri date choice (web `components/settings/HijriDateSetting.tsx`, T4.1): Automatic (the country's
// moon-sighting records) or the person's own day. It has one place, More, Dates and calendar (owner, 2026-12-31), and opens
// from the month question on Home.

/** Every shift the profile can hold (D42). A day either way is offered, and Umm al-Qura by name where Automatic gives
 *  another date (G4, changes D65): the shifts count from it, so without it that date could not be chosen. The others are
 *  shown to who has one. */
const SHIFTS = [-2, -1, 0, 1, 2] as const;
type Offset = (typeof SHIFTS)[number];
const OFFERED: readonly Offset[] = [-1, 1];
export const HIJRI_LABELS = {
  [-2]: 'settings.hijriMinus2',
  [-1]: 'settings.hijriMinus',
  0: 'settings.hijriDefault',
  1: 'settings.hijriPlus',
  2: 'settings.hijriPlus2',
} as const satisfies Record<Offset, string>;

/** The announcement's site, for the link text (React Native's `URL` has no `hostname`). Only https. */
const hostOf = (url: string): string | null => /^https:\/\/([^/?#]+)/i.exec(url)?.[1] ?? null;

/** What Automatic does today, whichever option is chosen now. */
function AutoDetail({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  // The Islamic day, as the date the screens show (the website uses the tracking day here; rule 5).
  const { country: code, auto, ahead } = useHijriAutomatic(new Date());
  const shift =
    auto.offset <= -2
      ? t('settings.hijriShiftBehind2')
      : auto.offset < 0
        ? t('settings.hijriShiftBehind')
        : auto.offset >= 2
          ? t('settings.hijriShiftAhead2')
          : auto.offset > 0
            ? t('settings.hijriShiftAhead')
            : t('settings.hijriShiftSame');
  const country = code ? countryNameIn(code, lang) : null;
  const detail = !country
    ? t('settings.hijriAutoNoCountry')
    : auto.record
      ? t(ahead ? 'settings.hijriAutoRecordAhead' : 'settings.hijriAutoRecord', {
          country,
          month: HIJRI_MONTHS[auto.record.hijriMonth - 1]?.[lang] ?? '',
          date: civil(auto.record.startDate, lang, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
          shift,
        })
      : t('settings.hijriAutoNone', { country });
  const url = auto.record?.sourceUrl;
  const host = url ? hostOf(url) : null;

  return (
    <View className="gap-1.5">
      <Option
        label={t('settings.hijriAuto')}
        description={detail}
        selected={active}
        onPress={() => chooseHijri(null)}
        testID="hijri-auto"
      />
      {url && host ? (
        <PressableScale
          onPress={() => void Linking.openURL(url)}
          accessibilityRole="link"
          accessibilityLabel={`${t('settings.hijriAutoSource')}: ${host}`}
          className="min-h-tap flex-row items-center gap-1.5 px-1"
          testID="hijri-source"
        >
          <Text variant="caption" tone="muted">
            {`${t('settings.hijriAutoSource')}:`}
          </Text>
          <Text variant="caption" tone="gold" className="underline">
            {host}
          </Text>
          <Icon name="external" size={14} color="gold" />
        </PressableScale>
      ) : null}
    </View>
  );
}

function OffsetButton({ offset, selected }: { offset: Offset; selected: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  const label = t(HIJRI_LABELS[offset]);
  const chosen = useChosen()('emerald');
  // What today would be called, so that nobody has to work the shift out.
  const { hijri } = resolveHijriDay({
    manual: true,
    userOffset: offset,
    country: null,
    records: [],
    day: islamicDay(new Date()),
  });
  const date = formatHijri(hijri, lang, null);
  return (
    <PressableScale
      haptic="select"
      onPress={() => chooseHijri(offset)}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={date ? `${label}: ${date}` : label}
      testID={`hijri-offset-${offset}`}
      containerClassName="flex-1"
      className={`min-h-tap flex-1 items-center justify-center gap-0.5 rounded-control border px-1 py-2 ${selected ? chosen.box : 'border-edge bg-deep'}`}
    >
      <Text weight="bold" tone={selected ? chosen.text : 'ink'} className="text-center" tight>
        {label}
      </Text>
      {date ? (
        <Text variant="small" tone="muted" className="self-stretch text-center" fullWidth>
          {date}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/** Asked about the other nine months too; only where the app asks at all. */
function EveryMonth() {
  const { t } = useTranslation();
  const every = useEveryMonth();
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1">
        <Text weight="semibold">{t('hijriAsk.every')}</Text>
        <Text variant="small" tone="muted">
          {t('hijriAsk.everyDetail')}
        </Text>
      </View>
      <Switch
        value={every}
        onValueChange={chooseEveryMonth}
        label={t('hijriAsk.every')}
        testID="hijri-every-month"
      />
    </View>
  );
}

/** Automatic, a day either way, or Umm al-Qura. Saved on the phone; signed in, also on the profile (through the outbox). `onLeave`: closes the
 *  sheet it stands in before another page opens. */
export function HijriDateSetting({ onLeave }: { onLeave?: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const answers = useHijriAnswers(new Date());
  const answered = !!answers?.active;
  // An answer stands before the number, which stays stored (and on the profile) unchanged.
  const stored = useHijriChoice();
  const choice = answered ? undefined : stored;
  const { hijri, named } = useHijriToday(new Date());
  const offer = useAutoOffer(new Date());
  const today = formatHijri(hijri, lang, named);
  // A choice from before, or from the website, stays in the list, also after another one is tapped here.
  const [had] = useState(stored);
  const { auto } = useHijriAutomatic(new Date());
  const shown = SHIFTS.filter(
    (d) => OFFERED.includes(d) || (d === 0 && auto.offset !== 0) || d === had || d === stored
  );
  // Rows of two, not `flex-wrap`: the phone measured a wrapped second row too low, and the text below was drawn over it.
  const rows = [shown.slice(0, 2), shown.slice(2, 4), shown.slice(4)].filter((r) => r.length);

  return (
    <View className="gap-2">
      <AutoDetail active={choice === null} />
      <CountryChoice />
      <YourAnswer />
      {answers ? (
        <View className="gap-3 py-1">
          <EveryMonth />
          <MonthReminderSetting onLeave={onLeave} />
        </View>
      ) : null}
      <Text variant="small" tone="muted" className="mt-1">
        {t('settings.hijriManualLabel')}
      </Text>
      <View className="gap-2" accessibilityRole="radiogroup">
        {rows.map((row) => (
          <View key={row[0]} className="flex-row gap-2">
            {row.map((d) => (
              <OffsetButton key={d} offset={d} selected={choice === d} />
            ))}
          </View>
        ))}
      </View>
      {offer ? (
        <View className="gap-2" testID="hijri-offer">
          <Text variant="small">
            {t('settings.hijriOffer', { country: countryNameIn(offer.country, lang) })}
          </Text>
          <Button
            variant="secondary"
            label={t('settings.hijriOfferUse')}
            onPress={() => chooseHijri(null)}
            fill
            testID="hijri-offer-use"
          />
        </View>
      ) : null}
      <Text variant="small" tone="gold" weight="semibold" testID="hijri-today">
        {`${t('settings.hijriToday')} ${today ?? '-'}`}
        <Text variant="small" tone="muted" weight="regular">
          {` · ${t('settings.hijriNote')}`}
        </Text>
      </Text>
    </View>
  );
}
