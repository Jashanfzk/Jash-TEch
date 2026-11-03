// Small fetch wrapper for the Express API.
// - Sends cookies (the session lives in httpOnly cookies, never in JS)
// - Throws an Error with the server's message and field-level details
// - When the 15-minute access token expires, refreshes the session once and retries

const NO_REFRESH = ['/auth/signin', '/auth/signup', '/auth/refresh', '/auth/signout'];

let onSessionExpired = () => {};
let refreshing = null;

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

async function send(url, init) {
  const response = await fetch(`/api${url}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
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

export async function request(url, { body, ...options } = {}) {
  const init = { ...options, headers: options.headers ?? {}, body: body === undefined ? undefined : JSON.stringify(body) };
  let { response, data } = await send(url, init);

  if (response.status === 401 && !NO_REFRESH.includes(url)) {
    if (await refreshSession()) {
      ({ response, data } = await send(url, init));
    }
    if (response.status === 401) onSessionExpired();
  }

  if (!response.ok) {
    const error = new Error(data?.error?.message || 'Something went wrong');
    error.status = response.status;
    error.details = data?.error?.details;
    throw error;
  }
  return data;
}

// Turns [{ field, message }] from a 400 response into { field: message } for forms
export const fieldErrors = (error) => Object.fromEntries((error.details ?? []).map((d) => [d.field, d.message]));
