import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ownedKey, useCacheOwner } from '@/lib/query';

import { isReachable } from '../api/reachable';
import { QURAN_SITE, type QuranPage } from '../logic/site';

export type SiteProblem = 'offline' | 'failed';

/**
 * Opens a Quran page of the website over the app. Coming back, the Quran numbers are asked for again: the person may
 * have read there. Android answers as soon as the page is open, iOS when it is closed, so both ways back are covered.
 */
export function useQuranSite() {
  const qc = useQueryClient();
  const owner = useCacheOwner();
  const [problem, setProblem] = useState<SiteProblem | null>(null);
  const busy = useRef(false);
  const away = useRef(false);

  const refresh = useCallback(() => {
    if (owner) void qc.invalidateQueries({ queryKey: ownedKey(owner, 'quran') });
  }, [qc, owner]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !away.current) return;
      away.current = false;
      refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // The tab stays alive behind the others: a message about one try must not wait there for the next visit.
  useFocusEffect(useCallback(() => () => setProblem(null), []));

  const open = useCallback(
    async (page: QuranPage) => {
      if (busy.current) return;
      busy.current = true;
      setProblem(null);
      try {
        if (!(await isReachable())) {
          setProblem('offline');
          return;
        }
        away.current = true;
        const { type } = await openBrowserAsync(QURAN_SITE[page]);
        if (type !== 'opened') {
          away.current = false;
          refresh();
        }
      } catch {
        away.current = false;
        setProblem('failed');
      } finally {
        busy.current = false;
      }
    },
    [refresh]
  );

  return { open, problem };
}
