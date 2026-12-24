import { api, ApiError } from '@/lib/api';

/** A slow answer must not hold the person back: after this long the page opens anyway. */
export const REACH_WAIT_MS = 2500;

/**
 * False only when the phone clearly has no connection. The browser opens without one too and shows its own error page,
 * so the app asks our server first. The call carries no account. Any answer, even an error, means there is a connection.
 */
export async function isReachable(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(true), REACH_WAIT_MS);
  });
  const asked = api.request('/health', { auth: 'none' }).then(
    () => true,
    (e: unknown) => !(e instanceof ApiError && e.kind === 'network')
  );
  try {
    return await Promise.race([asked, slow]);
  } finally {
    clearTimeout(timer);
  }
}
