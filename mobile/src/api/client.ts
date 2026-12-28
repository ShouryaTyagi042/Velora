import { authHeaders, notifyUnauthorized } from '@/auth/token';

// The one place the app talks HTTP. Every request goes through here so the base URL,
// error envelope parsing and (from M11) the auth header live in one file.

const configured = process.env.EXPO_PUBLIC_API_URL;
if (!configured) throw new Error('EXPO_PUBLIC_API_URL is not set');
export const baseUrl = configured.replace(/\/+$/, '');

/** An error from the server's envelope, or a network/parse failure (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isAbort(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}

type Envelope = { error?: { code?: string; message?: string } };

async function toApiError(res: Response): Promise<ApiError> {
  let body: Envelope | undefined;
  try {
    body = (await res.json()) as Envelope;
  } catch {
    // not JSON (a proxy page, an empty body): fall back to the status line
  }
  return new ApiError(
    res.status,
    body?.error?.code ?? 'http',
    body?.error?.message ?? `${res.status} ${res.statusText}`.trim(),
  );
}

export type RequestOptions = { signal?: AbortSignal };

async function request<T>(method: string, path: string, body: unknown, opts: RequestOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      signal: opts.signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...authHeaders(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new ApiError(0, 'network', `Can't reach the server at ${baseUrl}`);
  }
  if (res.status === 401 && path !== '/api/auth/login') notifyUnauthorized(); // session expired or revoked
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const getJSON = <T>(path: string, opts?: RequestOptions) => request<T>('GET', path, undefined, opts);
export const sendJSON = <T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>(method, path, body, opts);

/** Builds a query string, dropping undefined and empty values. */
export function query(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

/** An image/video source with the session header: media URLs are protected like the API. */
export function authedSource(uri: string) {
  return { uri, headers: authHeaders() };
}
