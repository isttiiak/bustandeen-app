import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { translateReference } from '@/lib/reference';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useDiscreet } from '../hooks/useRayhanahExcuse';
import { QuestionSheet } from './Questions';

const STEPS = ['s0', 's1', 's2', 's3', 's4'] as const;

/** The Prophet's ﷺ ghusl, and the website's sources (`GHUSL_SOURCES`) of the steps that hadith does not mention. */
const MAIN = { name: 'Bukhārī 248', url: 'https://sunnah.com/bukhari:248' };
const SOURCES = [
  { of: 'intention', name: 'Bukhārī 1', url: 'https://sunnah.com/bukhari:1' },
  { of: 'blood', name: 'Bukhārī 306', url: 'https://sunnah.com/bukhari:306' },
  { of: 'hair', name: 'Muslim 332c', url: 'https://sunnah.com/muslim:332c' },
  { of: 'right', name: 'Bukhārī 168', url: 'https://sunnah.com/bukhari:168' },
] as const;

/** The ghusl steps when her excused days end. The website's sentence that no past prayer is owed stays out: it can be wrong
 *  for the first or last day (B6, web issue 431). */
export function GhuslSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <QuestionSheet
      visible={visible}
      onClose={onClose}
      title={t('rayhanah.ghusl.title')}
      icon={<Icon name="drop" size={24} color="emerald" />}
      testID="ghusl-sheet"
    >
      <Steps onClose={onClose} />
    </QuestionSheet>
  );
}

function Source({ url, label }: { url: string; label: string }) {
  // A page opened in the browser stays in its history, which others may see.
  if (useDiscreet())
    return (
      <Text variant="small" fullWidth className="py-1.5">
        {label}
      </Text>
    );
  return (
    <PressableScale
      haptic={false}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      accessibilityRole="link"
      accessibilityLabel={label}
      className="min-h-tap flex-row items-center gap-2"
    >
      <Text variant="small" className="flex-1">
        {label}
      </Text>
      <Icon name="external" size={16} color="emerald" />
    </PressableScale>
  );
}

function Steps({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const toggle = (s: string) => {
    const next = new Set(done);
    if (!next.delete(s)) next.add(s);
    setDone(next);
  };
  return (
    <>
      <View>
        <Text variant="small" tone="muted" fullWidth>
          {t('rayhanah.ghusl.intro')}
        </Text>
        <Source url={MAIN.url} label={translateReference(MAIN.name, lang)} />
      </View>
      <View className="gap-2">
        {STEPS.map((s, i) => {
          const on = done.has(s);
          return (
            <PressableScale
              key={s}
              haptic="select"
              onPress={() => toggle(s)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(`rayhanah.ghusl.${s}`)}
              testID={`ghusl-${s}`}
              className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 px-3 py-2.5"
            >
              <View
                className={`h-7 w-7 items-center justify-center rounded-full border ${on ? 'border-emerald-dim bg-emerald-dim' : 'border-ink/50'}`}
              >
                {on ? (
                  <Icon name="check" size={16} color="on-color" />
                ) : (
                  <Text variant="small" weight="bold" tight>
                    {digits(i + 1, lang)}
                  </Text>
                )}
              </View>
              <Text variant="small" tone={on ? 'muted' : 'ink'} className="flex-1">
                {t(`rayhanah.ghusl.${s}`)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <View>
        <Text variant="small" tone="muted">
          {t('rayhanah.ghusl.sources')}
        </Text>
        {SOURCES.map(({ of, name, url }) => (
          <Source
            key={url}
            url={url}
            label={`${translateReference(name, lang)}: ${t(`rayhanah.ghusl.of.${of}`)}`}
          />
        ))}
      </View>
      <Text tone="emerald" fullWidth>
        {`${t('rayhanah.ghusl.pray')} ${t('rayhanah.ghusl.welcome')}`}
      </Text>
      <Button label={t('rayhanah.ghusl.done')} fill onPress={onClose} testID="ghusl-done" />
    </>
  );
}
