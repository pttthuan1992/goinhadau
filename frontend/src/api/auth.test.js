import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFetch, login, logout, session, tokenKey } from './auth.js';

test('authentication client persists bearer authorization, clears rejected sessions and surfaces errors', async (context) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  context.after(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  const storage = new Map([[tokenKey, 'saved-token']]);
  const events = [];
  globalThis.window = {
    localStorage: { getItem: (key) => storage.get(key), removeItem: (key) => storage.delete(key) },
    dispatchEvent: (event) => events.push(event.type),
  };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/customers');
    assert.equal(options.headers.Authorization, 'Bearer saved-token');
    assert.equal(options.headers['Content-Type'], 'application/json');
    return { status: 200 };
  };
  await apiFetch('/api/customers', { headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = async () => ({ status: 401 });
  await apiFetch('/api/customers');
  assert.equal(storage.has(tokenKey), false);
  assert.deepEqual(events, ['spa-logged-out']);
  const user = { id: 1, nickname: 'Test user' };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/auth/login');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { username: '0000000001', password: 'Synthetic-test-password' });
    assert.equal(options.headers.Authorization, undefined);
    return { ok: true, json: async () => ({ token: 'new-token', user }) };
  };
  assert.deepEqual(await login({ username: '0000000001', password: 'Synthetic-test-password' }), { token: 'new-token', user });
  storage.set(tokenKey, 'new-token');
  globalThis.fetch = async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer new-token');
    return { ok: true, status: 200, json: async () => url.endsWith('/session') ? { user } : { logged_out: true } };
  };
  assert.deepEqual(await session(), user);
  await logout();
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({ error: 'Unavailable' }) });
  await assert.rejects(login({}), /Unavailable/);
  await assert.rejects(session(), /Unavailable/);
  await assert.rejects(logout(), /Unavailable/);
  assert.equal(storage.get(tokenKey), 'new-token');
  let resolveResponse;
  globalThis.fetch = () => new Promise((resolve) => { resolveResponse = resolve; });
  const pending = apiFetch('/api/customers');
  storage.set(tokenKey, 'replacement-token');
  resolveResponse({ status: 401 });
  await pending;
  assert.equal(storage.get(tokenKey), 'replacement-token');
  assert.deepEqual(events, ['spa-logged-out']);
});
