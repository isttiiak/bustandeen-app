import { log } from '@/lib/logger';
import { clientName } from '@/platform/appInfo';

import { createApiClient } from './client';
import { resolveBaseUrl } from './config';
import { currentSession, tellAccountClosed } from './session';

// Expo replaces this exact expression at build time, so it cannot be read through a variable.
export const apiBaseUrl = (): string | null =>
  resolveBaseUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__);

export const api = createApiClient({
  baseUrl: apiBaseUrl,
  session: currentSession,
  client: clientName,
  fetch: (input, init) => fetch(input, init),
  log,
  onAccountClosed: tellAccountClosed,
});

export { ApiError } from './errors';
export { setAccountClosedListener, setSessionProvider } from './session';
