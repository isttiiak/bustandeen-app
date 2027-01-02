import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import type { HeroInfo } from '../heroInfo';
import { useTranslation } from 'react-i18next';

/** "Current prayer" or, in a forbidden time, a warning pill that takes the prayer's place. */
export function StatusPill({ info }: { info: HeroInfo }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-hero-ink/15 px-3 py-1">
      {info.kind === 'forbidden' ? <Icon name="warning" size={14} color="hero-ink" /> : null}
      <Text
        variant="caption"
        tone="hero"
        weight="semibold"
        tight
        maxFontSizeMultiplier={LABEL_MAX_SCALE}
      >
        {info.label}
      </Text>
    </View>
  );
}

/** The forbidden time beside ʿAṣr in its last minutes: a warning, unlike the gold nafl line (website: a red pill). */
export function HeroWarning({ info }: { info: HeroInfo }) {
  if (!info.warning) return null;
  return (
    <View
      className="mt-1 flex-row items-center gap-1.5 rounded-full border border-hero-danger/50 bg-hero-danger/10 px-3 py-1"
      testID="hero-warning"
    >
      <Icon name="ban" size={14} color="hero-danger" />
      <Text variant="caption" tone="hero" weight="semibold" tight>
        {info.warning}
      </Text>
    </View>
  );
}

/** The time now, small, between the pill and the prayer name (P3-03). Part of the hero's one spoken sentence, so
 *  it is not announced on its own every minute. */
export function HeroClock({ info }: { info: HeroInfo }) {
  return (
    <Text variant="small" tone="hero" weight="medium" tabular className="text-center opacity-80">
      {info.clock}
    </Text>
  );
}

/** Next prayer on the left; iftar or suhoor on the right when the user is fasting. Both columns have
 *  the same shape: a small label, the time big, and (fasting only) how long is left. */
export function NextFastRow({ info }: { info: HeroInfo }) {
  const { t } = useTranslation();
  return (
    <View className="mt-3 w-full flex-row items-stretch border-t border-hero-ink/15 pt-3">
      <View className="flex-1 items-center gap-0.5">
        <Text variant="caption" tone="hero" className="text-center opacity-70">
          {`${t('home.next')} · ${info.next.name}`}
        </Text>
        <Text variant="h2" tone="hero" tabular className="text-center">
          {info.next.time}
        </Text>
      </View>
      {info.fast ? (
        <>
          <View className="mx-2 w-px bg-hero-ink/15" />
          <View className="flex-1 items-center gap-0.5">
            <Text variant="caption" tone="hero" className="text-center opacity-70">
              {info.fast.label}
            </Text>
            <Text variant="h2" tone="hero" tabular className="text-center">
              {info.fast.time}
            </Text>
            <Text variant="caption" tone="hero" tabular className="text-center opacity-70">
              {info.fast.left}
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** Layout A: everything inside the arch. */
export function ArchInfo({
  info,
  children,
}: {
  info: HeroInfo;
  /** The prayer timeline, drawn between the countdown and the next/iftar row. */
  children?: ReactNode;
}) {
  const wide = info.kind === 'prayer';
  return (
    <View className="items-center gap-1" accessible accessibilityLabel={info.spoken}>
      <StatusPill info={info} />
      <HeroClock info={info} />
      <Text variant={wide ? 'display' : 'h1'} tone="hero" className="mt-1 text-center">
        {info.title}
      </Text>
      <Text variant={wide ? 'h2' : 'lead'} tone="hero" tabular className="text-center">
        {info.window}
      </Text>
      <View className="mt-2 items-center">
        <Text variant="caption" tone="hero" className="opacity-70">
          {info.countLabel}
        </Text>
        <Text variant="h1" tone="hero" tabular className="text-center">
          {info.countdown}
        </Text>
      </View>
      <HeroWarning info={info} />
      {info.extra ? (
        <Text variant="caption" tone="heroGold" className="text-center">
          {info.extra}
        </Text>
      ) : null}
      {children}
      <NextFastRow info={info} />
    </View>
  );
}
