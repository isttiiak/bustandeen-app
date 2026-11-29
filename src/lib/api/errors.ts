// One typed error for every way a call can fail. `message` is a fixed text: the server's wording stays in
// `serverError`, so a logged or reported ApiError never carries what a person typed.

export type ApiErrorKind =
  /** No usable `EXPO_PUBLIC_API_URL` in this build. */
  | 'config'
  | 'network'
  | 'timeout'
  /** A call that needs an account, with nobody signed in. */
  | 'signed_out'
  /** The signed-in account is not the one this call was made for. */
  | 'owner'
  /** The server answered with an error status. */
  | 'http'
  /** A success status with a body that is not JSON. */
  | 'decode';

export interface ApiErrorInfo {
  kind: ApiErrorKind;
  status?: number;
  /** Machine-readable marker, e.g. `client_day_mismatch`. */
  code?: string;
  serverError?: string;
  details?: unknown;
  /** Seconds, from `Retry-After`. */
  retryAfter?: number;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code?: string;
  readonly serverError?: string;
  readonly details?: unknown;
  readonly retryAfter?: number;

  constructor(info: ApiErrorInfo) {
    super(info.status === undefined ? `API ${info.kind}` : `API ${info.kind} ${info.status}`);
    this.name = 'ApiError';
    this.kind = info.kind;
    this.status = info.status;
    this.code = info.code;
    this.serverError = info.serverError;
    this.details = info.details;
    this.retryAfter = info.retryAfter;
  }
}

/** `{ ok: false, error, code?, details? }`, read leniently: any other shape still gives an ApiError. */
export function httpError(status: number, body: unknown, retryAfter: string | null): ApiError {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
  const seconds = Number(retryAfter);
  return new ApiError({
    kind: 'http',
    status,
    code: text(b.code),
    serverError: text(b.error),
    details: b.details,
    retryAfter: retryAfter && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
  });
}
