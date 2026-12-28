import type { Session } from './client';

// The signed-in account, as the API client sees it. Sign-in (P2-11) registers the real provider; until then
// everyone is a guest and only public calls go out. Tokens are asked for per request and never stored.

export type SessionProvider = (force: boolean) => Promise<Session | null>;

const guest: SessionProvider = () => Promise.resolve(null);
let provider: SessionProvider = guest;

export function setSessionProvider(next: SessionProvider | null): void {
  provider = next ?? guest;
}

let closedListener: () => void = () => undefined;

/** Who hears that the server refused a call because the account is closed: the auth store. */
export function setAccountClosedListener(next: () => void): void {
  closedListener = next;
}

export const tellAccountClosed = (): void => closedListener();

export const currentSession: SessionProvider = (force) => provider(force);
