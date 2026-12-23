import { countryName } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { HOLIDAY_LISTS } from '@/features/events/content/data';
import { civil } from '@/features/events/logic/text';
import { countryLabel } from '@/features/place/logic/places';
import { useLang } from '@/features/settings/langStore';
import type { Lang } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { formatHijri } from '../logic/format';
import { chooseHijri, useHijriAutomatic, useHijriChoice, useHijriToday } from '../store';

// The Hijri date choice (web `components/settings/HijriDateSetting.tsx`, T4.1): Automatic (the country's
// moon-sighting records) or the person's own -2 to +2 (D42). One setting with two doors, as on the website: the
// More screen and the calendar's settings sheet render this same part.

/** The person's own shifts, two days either way; no shift (Umm al-Qura) has its own row above them. */
const SHIFTS = [-2, -1, 1, 2] as const;
type Offset = 0 | (typeof SHIFTS)[number];
const LABELS = {
  [-2]: 'settings.hijriMinus2',
  [-1]: 'settings.hijriMinus',
  0: 'settings.hijriDefault',
  1: 'settings.hijriPlus',
  2: 'settings.hijriPlus2',
} as const satisfies Record<Offset, string>;

/** The country's name in the app language. Hermes has no `Intl.DisplayNames` (core's `countryName` then gives
 *  back the code), so the app's own names stand in: the holiday lists' (Bangla for Bangladesh), then the English
 *  table of the place search. Other countries read in English in Bangla (a listed difference, EV-07). */
function nameOf(code: string, lang: Lang): string {
  const name = countryName(code, lang);
  if (name !== code) return name;
  return HOLIDAY_LISTS[code]?.country[lang] ?? countryLabel(code);
}

/** The announcement's site, for the link text (React Native's `URL` has no `hostname`). Only http(s). */
const hostOf = (url: string): string | null => /^https?:\/\/([^/?#]+)/i.exec(url)?.[1] ?? null;

/** What Automatic does today, whichever option is chosen now. */
function AutoDetail({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  // The Islamic day, as the date the screens show (the website uses the tracking day here; rule 5).
  const { country: code, auto } = useHijriAutomatic(new Date());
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
  const country = code ? nameOf(code, lang) : null;
  const detail = !country
    ? t('settings.hijriAutoNoCountry')
    : auto.record
      ? t('settings.hijriAutoRecord', {
          country,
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
  const label = t(LABELS[offset]);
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
      } ${selected ? 'border-emerald bg-emerald/10' : 'border-border bg-surface/50'}`}
    >
      <Text weight="bold" className="text-center" tight>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Automatic or -2 to +2. Saved on the phone; signed in, also on the profile (through the outbox). */
export function HijriDateSetting() {
  const { t } = useTranslation();
  const lang = useLang();
  const choice = useHijriChoice();
  const today = formatHijri(useHijriToday(new Date()).hijri, lang);

  return (
    <View className="gap-2">
      <AutoDetail active={choice === null} />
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
      <Text variant="small" tone="gold" weight="semibold" testID="hijri-today">
        {`${t('settings.hijriToday')} ${today ?? '-'}`}
        <Text variant="small" tone="muted" weight="regular">
          {` · ${t('settings.hijriNote')}`}
        </Text>
      </Text>
    </View>
  );
}
