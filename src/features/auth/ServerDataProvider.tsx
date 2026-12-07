import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

import { queryClient } from '@/lib/query';
import { startQueryCache } from '@/sync/queryCache';

import { authStore } from './store';

/** Server data for the signed-in account (`src/sync/queryCache.ts`). Mount once, at the root. */
export function ServerDataProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void startQueryCache(authStore());
  }, []);
  return <QueryClientProvider client={queryClient()}>{children}</QueryClientProvider>;
}
