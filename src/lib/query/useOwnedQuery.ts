import {
  // eslint-disable-next-line no-restricted-imports -- the one place that may call useQuery: it adds the owner
  useQuery,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';

import { NO_OWNER, ownedKey } from './keys';
import { useCacheOwner } from './owner';

export interface OwnedQueryOptions<T> extends Omit<
  UseQueryOptions<T, Error, T, QueryKey>,
  'queryKey' | 'queryFn'
> {
  domain: string;
  /** The rest of the key, after the owner and the domain. */
  key: readonly unknown[];
  /** Runs only for a signed-in account, with its uid. */
  fetch: (owner: string) => Promise<T>;
}

/** A server read for the signed-in account. A guest makes no request and gets `placeholderData`, if any. */
export function useOwnedQuery<T>({
  domain,
  key,
  fetch,
  enabled = true,
  ...rest
}: OwnedQueryOptions<T>): UseQueryResult<T, Error> {
  const owner = useCacheOwner();
  return useQuery<T, Error, T, QueryKey>({
    ...rest,
    queryKey: ownedKey(owner ?? NO_OWNER, domain, ...key),
    queryFn: () => {
      if (!owner) throw new Error('No account for this read');
      return fetch(owner);
    },
    enabled: owner !== null && enabled,
  });
}
