import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { HIJRI_MONTHS } from '@/features/events/content/data';
import { civil } from '@/features/events/logic/text';
import { MonthReminderSetting } from '@/features/notifications/components/MonthReminderSetting';
import { useLang } from '@/features/settings/langStore';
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
import { YourAnswer } from './YourAnswer';

// The Hijri date choice (web `components/settings/HijriDateSetting.tsx`, T4.1): Automatic (the country's
// moon-sighting records) or the person's own -2 to +2 (D42). One setting with two doors, as on the website: the
// Settings screen and the calendar's settings sheet render this same part.

/** The person's own shifts, two days either way; no shift (Umm al-Qura) has its own row above them. */
const SHIFTS = [-2, -1, 1, 2] as const;
type Offset = 0 | (typeof SHIFTS)[number];
export const HIJRI_LABELS = {
  [-2]: 'settings.hijriMinus2',
  [-1]: 'settings.hijriMinus',
  0: 'settings.hijriDefault',
  1: 'settings.hijriPlus',
  2: 'settings.hijriPlus2',
} as const satisfies Record<Offset, string>;

/** The announcement's site, for the link text (React Native's `URL` has no `hostname`). Only http(s). */
const hostOf = (url: string): string | null => /^https?:\/\/([^/?#]+)/i.exec(url)?.[1] ?? null;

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
  const label = t(HIJRI_LABELS[offset]);
  const chosen = useChosen()('emerald');
  return (
    <PressableScale
      haptic="select"
      onPress={() => chooseHijri(offset)}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={label}
      testID={`hijri-offset-${offset}`}
      containerClassName={offset === 0 ? undefined : 'flex-1'}
      className={`min-h-tap items-center justify-center rounded-control border px-1 py-2 ${
        offset === 0 ? '' : 'flex-1'
      } ${selected ? chosen.box : 'border-border bg-surface/50'}`}
    >
      <Text weight="bold" tone={selected ? chosen.text : 'ink'} className="text-center" tight>
        {label}
      </Text>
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

/** Automatic or -2 to +2. Saved on the phone; signed in, also on the profile (through the outbox). `onLeave`: closes the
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

  return (
    <View className="gap-2">
      <AutoDetail active={choice === null} />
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
      {/* As on the website: Umm al-Qura on its own row, then four equal buttons; a label that wraps with large
          text grows all four. */}
      <View className="gap-2" accessibilityRole="radiogroup">
        <OffsetButton offset={0} selected={choice === 0} />
        <View className="flex-row gap-2">
          {SHIFTS.map((d) => (
            <OffsetButton key={d} offset={d} selected={choice === d} />
          ))}
        </View>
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
