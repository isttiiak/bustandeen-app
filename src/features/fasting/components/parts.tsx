import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { PrayerMark } from '@/features/salat/components/PrayerMark';
import { useLang } from '@/features/settings/langStore';
import { translateReference } from '@/lib/reference';
import type { OpenDay } from '@/features/hijri/logic/openDay';
import { digits } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorName } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { DrawnCheck, LIGHT_MS } from '@/ui/Moments';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text, type TextTone } from '@/ui/Text';

import type { FastRef } from '../content/refs';
import { countryNameIn } from '@/features/hijri/logic/format';
import type { RamadanBasis } from '../logic/ramadan';

/** One plain line naming the source of a ruling the person is asked about (a ḥarām day, a caution). No tag, no link. */
export function SourceLine({ r, onHero }: { r: FastRef; onHero?: boolean }) {
  const lang = useLang();
  return (
    <Text
      variant="caption"
      tone={onHero ? 'hero' : 'muted'}
      fullWidth={onHero}
      className={onHero ? 'self-stretch text-center opacity-80' : ''}
    >
      {[r.source, r.grade]
        .filter((x): x is string => !!x)
        .map((x) => translateReference(x, lang).replace(' — ', ', '))
        .join(', ')}
    </Text>
  );
}

const REGISTER = 'https://bustandeen.com/references';

/**
 * The page's one place for sources (owner, 2026-12-23): closed at the bottom, so the cards stay calm. The notes hold
 * what a reader must know (a weak chain), then the page's sources by name. The tagged list is the website's register;
 * the app keeps none (rule 3).
 */
export function SourcesNote({
  notes = [],
  refs,
}: {
  notes?: readonly string[];
  refs: readonly FastRef[];
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const names = [...new Set(refs.map((r) => translateReference(r.source, lang)))];
  return (
    <View className="rounded-card border border-border px-4" testID="sources">
      <PressableScale
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('ramadan.sourcesTitle')}
        className="min-h-tap flex-row items-center gap-2"
        testID="sources-toggle"
      >
        <Icon name="info" size={16} color="ink" />
        <Text variant="small" tone="muted" weight="semibold" className="flex-1" tight>
          {t('ramadan.sourcesTitle')}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color="ink" />
      </PressableScale>
      {open ? (
        <View className="gap-2 pb-2">
          {notes.map((n) => (
            <Text key={n} variant="caption" tone="muted">
              {n}
            </Text>
          ))}
          {names.length ? (
            <Text variant="caption" tone="muted">
              {t('ramadan.sourcesOnPage', { list: names.join(' · ') })}
            </Text>
          ) : null}
          <PressableScale
            haptic={false}
            onPress={() => void Linking.openURL(REGISTER)}
            accessibilityRole="link"
            accessibilityLabel={t('ramadan.sourcesWeb')}
            className="min-h-tap flex-row items-center gap-1.5"
          >
            <Text variant="small" tone="gold" weight="semibold" className="shrink">
              {t('ramadan.sourcesWeb')}
            </Text>
            <Icon name="external" size={14} color="gold" />
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}

const RING: Record<'gold' | 'good' | 'danger' | 'info', string> = {
  gold: 'border-hero-gold/50',
  good: 'border-data-good/60',
  danger: 'border-hero-danger/60',
  info: 'border-hero-ink/40',
};

/** The day's state in the arch: one round mark, decorative (the words beside it say the same). */
export function Medallion({
  icon,
  tone,
  kept = false,
}: {
  icon: IconName;
  tone: keyof typeof RING;
  /** The person has just said the fast is kept: the sun sets here, the crescent comes, then the check is drawn. */
  kept?: boolean;
}) {
  const color: Record<keyof typeof RING, ColorName> = {
    gold: 'hero-gold',
    good: 'data-good',
    danger: 'hero-danger',
    info: 'hero-ink',
  };
  return (
    <View
      className={`h-16 w-16 items-center justify-center self-center rounded-full border bg-deep/30 ${RING[tone]}`}
    >
      {kept ? <Sunset /> : null}
      {kept ? (
        <DrawnCheck animate delay={CHECK_AT} size={30} color={color[tone]} />
      ) : (
        <Icon name={icon} size={30} color={color[tone]} />
      )}
    </View>
  );
}

const SUNSET_MS = 1100;
const CHECK_AT = 1050;
/** When the gold line starts round the arch: as the crescent comes. */
export const KEPT_LIGHT_AT = 500;
/** How long all of it takes. */
export const KEPT_MS = KEPT_LIGHT_AT + LIGHT_MS + 200;

function Sunset() {
  const reduce = useReduceMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.set(withTiming(1, { duration: SUNSET_MS, easing: Easing.linear }));
  }, [p, reduce]);
  const sun = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0, 0.3, 0.5], [1, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(p.get(), [0, 0.5], [0, 34], Extrapolation.CLAMP) }],
  }));
  const moon = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0.4, 0.6, 0.85, 1], [0, 1, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(p.get(), [0.4, 0.65], [8, 0], Extrapolation.CLAMP) }],
  }));
  if (reduce) return null;
  return (
    <View
      testID="fast-sunset"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0 items-center justify-center overflow-hidden rounded-full"
    >
      <Animated.View className="absolute" style={sun}>
        <Icon name="sun" size={30} color="hero-gold" />
      </Animated.View>
      <Animated.View className="absolute" style={moon}>
        <Icon name="moon" size={28} color="hero-ink" />
      </Animated.View>
    </View>
  );
}

/** The website's eight-point star, in any size and colour. Decorative. */
export function Star({ size, color }: { size: number; color: ColorName }) {
  const stroke = useTheme().color(color);
  const sq = { x: 5, y: 5, width: 14, height: 14, stroke, strokeWidth: 2.4, fill: 'none' };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect {...sq} />
      <Rect {...sq} transform="rotate(45 12 12)" />
    </Svg>
  );
}

export function ProgressLine({
  value,
  max,
  onHero,
}: {
  value: number;
  max: number;
  onHero?: boolean;
}) {
  const width = `${Math.min(100, Math.round((value / Math.max(1, max)) * 100))}%` as const;
  return (
    <View
      className={`h-2.5 overflow-hidden rounded-full ${onHero ? 'bg-hero-ink/15' : 'bg-ink/10'}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        className={`h-full rounded-full ${onHero ? 'bg-hero-gold' : 'bg-gold'}`}
        style={{ width }}
      />
    </View>
  );
}

/** A number with its name, as on the website's progress tiles. */
export function StatTile({ value, label, tone }: { value: string; label: string; tone: TextTone }) {
  const { card } = useElevation();
  return (
    <View
      className="min-w-0 flex-1 items-center rounded-card border border-border bg-deep px-1 py-3"
      style={card}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text variant="h2" tone={tone} tabular tight>
        {value}
      </Text>
      <Text
        variant="caption"
        tone="muted"
        weight="semibold"
        fullWidth
        className="self-stretch text-center"
      >
        {label}
      </Text>
    </View>
  );
}

/** Not signed in: the page still shows its times and rules; a fast needs an account. */
export function GuestCard({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-start gap-3">
        <Icon name="cloud" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="bold">{t('fasting.guestTitle')}</Text>
          <Text variant="small" tone="muted">
            {t('fasting.guestBody')}
          </Text>
        </View>
      </View>
      <Button label={t('common.signIn')} onPress={onSignIn} fill />
    </Card>
  );
}

/** A text button on the arch, 48 dp tall. */
export function HeroLink({
  label,
  onPress,
  tone = 'hero',
  icon,
  testID,
}: {
  label: string;
  onPress: () => void;
  tone?: 'hero' | 'heroGold';
  icon?: IconName;
  testID?: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      className="min-h-tap flex-row items-center justify-center gap-2 rounded-control border border-hero-ink/25 px-4"
    >
      {icon ? (
        <Icon name={icon} size={18} color={tone === 'heroGold' ? 'hero-gold' : 'hero-ink'} />
      ) : null}
      <Text variant="small" weight="semibold" tone={tone} className="shrink text-center">
        {label}
      </Text>
    </PressableScale>
  );
}

export function CardTitle({ children, mark }: { children: string; mark: ReactNode }) {
  return (
    <View className="flex-row items-center gap-2" accessibilityRole="header">
      {mark}
      <Text variant="lead" display weight="bold" className="flex-1">
        {children}
      </Text>
    </View>
  );
}

/** A change that is not on the server yet. */
export function WillSync({ onHero = false, testID }: { onHero?: boolean; testID?: string }) {
  const { t } = useTranslation();
  return (
    <View
      className={`flex-row items-center gap-1.5 ${onHero ? 'justify-center' : ''}`}
      accessible
      testID={testID}
    >
      <Icon name="cloud" size={onHero ? 14 : 12} color={onHero ? 'hero-ink' : 'ink'} />
      <Text variant="caption" tone={onHero ? 'hero' : 'muted'}>
        {t('salatTracker.willSync')}
      </Text>
    </View>
  );
}

/** Her day on the Fasting and Ramadan pages: one word and nothing to log. What it means is on her own page (owner, 2026-12-29). */
export function ExcusedFast() {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center justify-center gap-2" accessible testID="excused-fast">
      <PrayerMark kind="excused" size={22} />
      <Text tone="hero" weight="semibold">
        {t('home.excused')}
      </Text>
    </View>
  );
}

/** What the end of Ramadan leaves open about today, in words: never that it is Eid, nor that it is a day to fast. */
export const openNote = (t: ReturnType<typeof useTranslation>['t'], open: OpenDay): string =>
  t(open === 'thirtieth' ? 'ramadan.thirtiethOrEid' : 'ramadan.maybeEid');

const BASIS = {
  manual: 'ramadan.expectedBasisManual',
  ummAlQura: 'ramadan.expectedBasisUmmAlQura',
  own: 'ramadan.expectedBasisOwn',
  ownForecast: 'ramadan.expectedBasisOwnForecast',
  announced: 'ramadan.expectedBasisAnnounced',
  forecast: 'ramadan.expectedBasisForecast',
} as const;
/** Once the start can no longer change: the same, without saying that it may. */
const BASIS_BEGUN = {
  ...BASIS,
  ownForecast: 'ramadan.expectedBasisOwnForecastBegun',
  forecast: 'ramadan.expectedBasisForecastBegun',
} as const;

/** What Ramadan's first day rests on, in words. `mayChange`: its start is still open (`useStartMayChange`). */
export const basisText = (
  t: ReturnType<typeof useTranslation>['t'],
  basis: RamadanBasis,
  lang: 'en' | 'bn',
  mayChange: boolean
): string =>
  t((mayChange ? BASIS : BASIS_BEGUN)[basis.kind], {
    country: 'country' in basis ? countryNameIn(basis.country, lang) : '',
  });

const HARAM_TITLE = {
  eid_fitr: 'fastingRules.haram.eidFitrTitle',
  eid_adha: 'fastingRules.haram.eidAdhaTitle',
  tashriq: 'fastingRules.haram.tashriqTitle',
} as const;

export const haramTitle = (
  t: ReturnType<typeof useTranslation>['t'],
  id: keyof typeof HARAM_TITLE,
  day: number,
  lang: 'en' | 'bn'
): string => t(HARAM_TITLE[id], { day: digits(day, lang) });
