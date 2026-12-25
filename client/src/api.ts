// Small fetch wrapper for the Express API.
// - Sends cookies (the session lives in httpOnly cookies, never in JS)
// - Throws an Error with the server's message and field-level details
// - When the 15-minute access token expires, refreshes the session once and retries

const NO_REFRESH = ['/auth/signin', '/auth/refresh', '/auth/signout'];

let onSessionExpired = () => {};
let refreshing: Promise<boolean> | null = null;

export class ApiError extends Error {
  status: number;
  details?: Array<{ field: string; message: string }>;

  constructor(message: string, status: number, details?: Array<{ field: string; message: string }>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

async function send(url, init) {
  const response = await fetch(`/api${url}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  let data = null;
  if (response.status !== 204) {
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new ApiError(`API returned a non-JSON response (HTTP ${response.status})`, response.status);
    }
    try {
      data = await response.json();
    } catch {
      throw new ApiError(`API returned invalid JSON (HTTP ${response.status})`, response.status);
    }
  }
  return { response, data };
}

// Several requests can fail at the same moment; they all share one refresh call
function refreshSession() {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function request(url: string, { body, ...options }: { body?: any; [key: string]: any } = {}) {
  const init = { ...options, headers: options.headers ?? {}, body: body === undefined ? undefined : JSON.stringify(body) };
  let { response, data } = await send(url, init);

  if (response.status === 401 && !NO_REFRESH.includes(url)) {
    if (await refreshSession()) {
      ({ response, data } = await send(url, init));
    }
    if (response.status === 401) onSessionExpired();
  }

  if (!response.ok) {
    throw new ApiError(data?.error?.message || 'Something went wrong', response.status, data?.error?.details);
  }
  return data;
}

// Turns [{ field, message }] from a 400 response into { field: message } for forms
export const fieldErrors = (error: ApiError) =>
  Object.fromEntries((error.details ?? []).map((d) => [d.field, d.message]));
