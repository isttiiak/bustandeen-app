import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getEdition, loadTranslation, type EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { BANGLA_LINE_RATIO, Text, type TextTone } from '@/ui/Text';

/** Each footnote begins on its own line with its mark, as `[4]`, or `[৪]` in the Bangla translation. */
const NOTE = /^\[[\d০-৯]+\]/gm;

/** What an āyah means, in the chosen translations. The words are the translators', unchanged; their footnotes, which may not be
 *  left out, open below. */
export function AyahMeaning({
  surah,
  ayah,
  editions,
  size,
  centered = false,
  named = false,
}: {
  surah: number;
  ayah: number;
  editions: readonly EditionKey[];
  size: number;
  centered?: boolean;
  /** With the translation's name and source above it, where no credit stands below. */
  named?: boolean;
}) {
  return (
    <View className="gap-2">
      {editions.map((key, i) => (
        <Meaning
          key={key}
          edition={key}
          surah={surah}
          ayah={ayah}
          size={size}
          tone={i === 0 ? 'muted' : 'info'}
          centered={centered}
          named={named}
        />
      ))}
    </View>
  );
}

function Meaning({
  edition,
  surah,
  ayah,
  size,
  tone,
  centered,
  named,
}: {
  edition: EditionKey;
  surah: number;
  ayah: number;
  size: number;
  tone: TextTone;
  centered: boolean;
  named: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const { lang, label, version } = getEdition(edition);
  const { text, notes } = loadTranslation(edition, surah, ayah);
  const script = lang === 'bn' ? 'bangla' : 'latin';
  const line = (px: number) => ({
    fontSize: px,
    lineHeight: Math.round(px * (lang === 'bn' ? BANGLA_LINE_RATIO : 1.6)),
  });
  const id = `${edition}-${surah}:${ayah}`;
  return (
    <View>
      {named ? (
        <Text variant="caption" weight="bold" tone="muted" fullWidth>
          {`${label[i18n.language as Lang]} · QuranEnc.com ${version}`}
        </Text>
      ) : null}
      <Text
        tone={tone}
        script={script}
        fullWidth
        accessibilityLanguage={lang}
        className={`${tone === 'muted' ? 'text-reader-soft' : ''} ${centered ? 'text-center' : ''}`}
        style={line(size)}
        testID={`meaning-${id}`}
      >
        {text}
      </Text>
      {notes ? (
        <>
          <PressableScale
            haptic="select"
            onPress={() => setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            containerClassName={centered ? 'self-center' : 'self-start'}
            className="min-h-tap flex-row items-center gap-1 pe-3"
            testID={`notes-${id}`}
          >
            <Text variant="caption" weight="bold" tone="gold" tight>
              {t('app.quran.footnotes', {
                n: digits((notes.match(NOTE) ?? []).length, i18n.language as Lang),
              })}
            </Text>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={12} color="gold" />
          </PressableScale>
          {open ? (
            <View className="mb-2 border-s-2 border-gold/40 ps-3">
              <Text
                tone="muted"
                script={script}
                fullWidth
                accessibilityLanguage={lang}
                style={line(Math.max(12, size - 2))}
                testID={`notes-text-${id}`}
              >
                {notes}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
