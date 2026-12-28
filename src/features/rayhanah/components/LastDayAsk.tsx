import { useQueryClient } from '@tanstack/react-query';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';

import { ownedKey, useCacheOwner } from '@/lib/query';
import { Icon } from '@/ui/Icon';
import { useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useAsksLastDay } from '../hooks/useRayhanahExcuse';

/** Her Rayhanah page on the website, where she answers until the app has its own (P8). */
const PAGE = 'https://bustandeen.com/cycle';
/** What her answer changes: her days, the prayers owed, the fasts, and the streaks that step over her days (web
 *  `refreshAfterCycleChange`). */
const CHANGED = ['cycle', 'salat', 'fasting', 'quran', 'hifz'];

/** On the rest cards, past the longest days of her school: which was her last excused day? (web `ExcusedCard`). Until she
 *  answers nothing counts as missed. Never shown in discreet mode. */
export function LastDayAsk() {
  const asks = useAsksLastDay();
  return asks ? <Ask /> : null;
}

function Ask() {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const owner = useCacheOwner();
  const busy = useRef(false);
  const opened = useRef(false);

  // Android answers as soon as the page is open, iOS when it is closed: both ways back read her days again. So does every
  // later return while the question stands: she may have looked at the app before she answered.
  const back = useCallback(() => {
    if (opened.current && owner)
      for (const d of CHANGED) void qc.invalidateQueries({ queryKey: ownedKey(owner, d) });
  }, [qc, owner]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') back();
    });
    return () => sub.remove();
  }, [back]);

  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    opened.current = true;
    try {
      // Android: without the proxy the page is left out of the recent apps, where anyone could see it (doc 05 section 9).
      const { type } = await openBrowserAsync(PAGE, { useProxyActivity: false });
      if (type !== 'opened') back();
    } catch {
      opened.current = false;
      toast.show(t('salatTracker.needsConnection'), 'warning');
    } finally {
      busy.current = false;
    }
  };
  return (
    <PressableScale
      onPress={() => void open()}
      accessibilityRole="link"
      accessibilityLabel={t('home.rayhanahLastDay')}
      accessibilityHint={t('excusedCard.lastDayAccount')}
      containerClassName="self-stretch"
      className="min-h-tap flex-row items-center gap-3 rounded-control border border-gold/40 bg-gold/10 px-4 py-3"
      testID="last-day-ask"
    >
      <View className="flex-1 gap-1">
        <Text variant="small" weight="bold">
          {t('home.rayhanahLastDay')}
        </Text>
        {/* The browser may be signed in as someone else: her answer would go into that person's record. */}
        <Text variant="caption" tone="muted">
          {t('excusedCard.lastDayAccount')}
        </Text>
      </View>
      <Icon name="chevron-end" size={16} color="gold" mirrorInRtl />
    </PressableScale>
  );
}
