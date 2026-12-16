let session = null;
export const currentUser = () => session?.user;

export async function api(path, method = 'GET', body) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const authForm = path === '/auth/login' || path === '/auth/register';
  if (method !== 'GET' && session && !authForm) headers['X-CSRF-Token'] = session.csrfToken;

  let response, data;
  try {
    response = await fetch('/api' + path, {
      method, headers, credentials: 'same-origin', mode: 'same-origin',
      body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    data = response.status === 204 ? null : await response.json();
  } catch {
    throw new Error('Could not reach EventFlow. Check your connection and try again.');
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed. Please try again.');
    error.status = response.status;
    if (!authForm && path !== '/auth/me' && [401, 403].includes(response.status)) {
      // Never automatically replay a write after a login or role change.
      session = null;
      window.dispatchEvent(new Event('session-ended'));
    }
    throw error;
  }
  if (path === '/auth/login' || path === '/auth/me') session = data;
  if (path === '/auth/logout') session = null;
  return data;
}

export async function restore() {
  try {
    await api('/auth/me');
  } catch (error) {
    if (error.status !== 401) throw error;
    session = null;
  }
}
