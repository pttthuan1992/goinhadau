export const tokenKey = 'spa-login-token';

export function apiFetch(url, options = {}) {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(tokenKey) : null;
  return fetch(url, token ? {
    ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` },
  } : options).then((response) => {
    if (response.status === 401 && typeof window !== 'undefined'
      && token === window.localStorage.getItem(tokenKey)) {
      window.localStorage.removeItem(tokenKey);
      window.dispatchEvent(new Event('spa-logged-out'));
    }
    return response;
  });
}

export async function login(values) {
  const response = await fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể đăng nhập.');
  return data;
}

export async function session() {
  const response = await apiFetch('/api/auth/session');
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Không thể kiểm tra đăng nhập.'), { status: response.status });
  return data.user;
}

export async function logout() {
  const response = await apiFetch('/api/auth/logout', { method: 'POST' });
  const data = await response.json();
  if (!response.ok && response.status !== 401) throw new Error(data.error || 'Không thể đăng xuất.');
}
