import {
  // eslint-disable-next-line no-restricted-imports -- with `useOwnedQuery`, the only place that may call useQuery
  useQuery,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';

import { NO_OWNER, ownedKey } from './keys';

export interface SharedQueryOptions<T> extends Omit<
  UseQueryOptions<T, Error, T, QueryKey>,
  'queryKey' | 'queryFn'
> {
  domain: string;
  /** The rest of the key, after the domain. */
  key: readonly unknown[];
  fetch: () => Promise<T>;
}

/** A server read that is the same for everyone, guests too. It belongs to no account, so it is never saved on the phone
 *  (`src/sync/queryCache.ts`). Offline it fails at once, so the page can say so. */
export function useSharedQuery<T>({
  domain,
  key,
  fetch,
  ...rest
}: SharedQueryOptions<T>): UseQueryResult<T, Error> {
  return useQuery<T, Error, T, QueryKey>({
    retry: false,
    networkMode: 'always',
    ...rest,
    queryKey: ownedKey(NO_OWNER, domain, ...key),
    queryFn: fetch,
  });
}
