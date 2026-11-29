import { api } from '@/lib/api';

/** Tells the server this account signed in; it creates the account's row the first time. */
export const verifyAccount = (uid: string): Promise<unknown> =>
  api.request('/auth/verify', { method: 'POST', body: {}, asUid: uid });
