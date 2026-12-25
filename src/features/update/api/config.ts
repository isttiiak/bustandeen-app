import { api } from '@/lib/api';

/** Public and the same for everyone: no token, no account. */
export const fetchAppConfig = (): Promise<unknown> =>
  api.request<unknown>('/app/config', { auth: 'none' });
