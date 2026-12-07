import { QueryClient } from '@tanstack/react-query';

// The one React Query client (doc 03, server state). Defaults as on the website (`main.tsx`): two minutes
// fresh, one retry, entries kept a day so the saved copy can paint at once while a fresh one loads.
// Unlike the website, a return to the app refreshes what is stale (doc 04 section 6): the app has no tab
// switching to flood the server, and a phone often comes back after hours.

export const STALE_MS = 2 * 60_000;
export const KEEP_MS = 24 * 60 * 60_000;

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_MS,
        gcTime: KEEP_MS,
        retry: 1,
        refetchOnWindowFocus: true,
      },
    },
  });
}

let shared: QueryClient | null = null;

export function queryClient(): QueryClient {
  shared ??= createAppQueryClient();
  return shared;
}
