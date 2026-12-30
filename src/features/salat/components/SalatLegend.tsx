import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { PrayerMark } from './PrayerMark';

/** The highlighted words inside a sentence, by tag number (as on the website). */
const EMPHASIS = <Text variant="small" weight="semibold" />;

function Row({ mark, term, children }: { mark: ReactNode; term?: string; children: ReactNode }) {
  return (
    <View className="flex-row items-start gap-2.5" accessible>
      <View className="w-5 items-center pt-0.5">{mark}</View>
      <Text variant="small" tone="muted" className="flex-1">
        {term ? (
          <Text variant="small" weight="semibold">
            {`${term}: `}
          </Text>
        ) : null}
        {children}
      </Text>
    </View>
  );
}

const icon = (name: IconName, color: 'emerald' | 'gold' | 'ink') => (
  <Icon name={name} size={18} color={color} />
);

/**
 * "How it works" at the foot of the Salat tab (web `SalatLegend`), closed until asked for. Only what the app has: the
 * website's lines on "Read now" and Friday are left out, and so are the ʿAsr school (not in this app's salat settings)
 * and the counter's "Tasbih mode" (called a target here).
 */
export function SalatLegend() {
  const { card } = useElevation();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <View className="overflow-hidden rounded-card border border-border bg-deep" style={card}>
      <PressableScale
        haptic="select"
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('salatTracker.howItWorks')}
        className="min-h-[48px] flex-row items-center gap-3 px-4 py-3"
        testID="salat-legend-toggle"
      >
        <Icon name="info" size={18} color="ink" />
        <Text variant="small" weight="semibold" className="flex-1">
          {t('salatTracker.howItWorks')}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color="ink" />
      </PressableScale>
      {open ? (
        <View className="gap-2.5 border-t border-border/70 p-4" testID="salat-legend">
          <Row
            mark={<PrayerMark kind="done" size={18} onHero={false} />}
            term={t('salatTracker.done')}
          >
            {t('salatTracker.legendDoneDesc')}
          </Row>
          <Row
            mark={<PrayerMark kind="kaza" size={18} onHero={false} />}
            term={t('salatTracker.kaza')}
          >
            {t('salatTracker.legendKazaDesc')}
          </Row>
          <Row
            mark={<PrayerMark kind="miss" size={18} onHero={false} />}
            term={t('salatTracker.miss')}
          >
            {t('salatTracker.legendMissedDesc')}
          </Row>
          <Row
            mark={icon('mosque', 'emerald')}
            term={['legendMosque', 'legendOr', 'legendJamat']
              .map((k) => t(`salatTracker.${k}`))
              .join(' ')}
          >
            {t('salatTracker.legendLocationDesc')}
          </Row>
          <Row mark={icon('lock', 'ink')}>{t('salatTracker.legendFutureLocked')}</Row>
          <Row mark={icon('book', 'gold')} term={t('salatTracker.ayatulKursi')}>
            {t('salatTracker.legendAyatulKursiDesc')}
          </Row>
          <Row mark={icon('counter', 'ink')} term={t('salatTracker.legendNafl')}>
            {t('salatTracker.legendNaflDesc')}
          </Row>
          <View className="mt-1 gap-2.5 border-t border-border/70 pt-3">
            <Text variant="small" weight="semibold" tone="emerald">
              {t('salatTracker.countsItselfNow')}
            </Text>
            <Row mark={icon('counter', 'emerald')}>
              <Trans i18nKey="salatTracker.legendTasbeehInfo" components={{ 1: EMPHASIS }} />
            </Row>
            <Row mark={icon('book', 'gold')}>
              <Trans
                i18nKey="salatTracker.legendAyatulKursiAutoInfo"
                components={{ 1: EMPHASIS }}
              />
            </Row>
            <Row mark={icon('sliders', 'ink')}>
              <Trans
                i18nKey="salatTracker.legendTasbihModeInfo"
                components={{ 1: EMPHASIS, 3: EMPHASIS }}
              />
            </Row>
            <Row mark={icon('sliders', 'ink')}>
              <Trans i18nKey="salatTracker.legendAutoCountInfo" components={{ 1: EMPHASIS }} />
            </Row>
          </View>
        </View>
      ) : null}
    </View>
  );
}
