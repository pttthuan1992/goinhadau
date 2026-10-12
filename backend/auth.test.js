import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';
import { hashPassword, requireAuthentication, sessionHash } from './auth.js';

test('login protects APIs, hashes passwords and tokens, restores persistent sessions and revokes logout', async (context) => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  const password = 'Synthetic-test-password';
  const passwordHash = await hashPassword(password);
  assert.notEqual(passwordHash, await hashPassword(password));
  assert.ok(!passwordHash.includes(password));
  const sessions = new Map();
  let available = true;
  let businessCalls = 0;
  let sessionChecks = 0;
  const database = {
    async execute(sql, params) {
      if (!available) throw new Error('Synthetic authentication outage');
      if (sql === 'SELECT id, nickname, password_hash FROM login_users WHERE username = ?') {
        return [params[0] === '0000000001' ? [{ id: 1, nickname: 'Test user', password_hash: passwordHash }] : []];
      }
      if (sql.startsWith('INSERT INTO login_sessions')) {
        assert.match(params[0], /^[a-f0-9]{64}$/);
        assert.equal(params[1], 1);
        sessions.set(params[0], { id: 1, nickname: 'Test user' });
        return [{}];
      }
      if (sql.startsWith('SELECT u.id')) {
        sessionChecks++;
        return [sessions.has(params[0]) ? [sessions.get(params[0])] : []];
      }
      if (sql.startsWith('DELETE FROM login_sessions')) {
        sessions.delete(params[0]);
        return [{ affectedRows: 1 }];
      }
      if (sql === 'SELECT 1') return [[]];
      businessCalls++;
      return [[]];
    },
  };
  const server = createApp(database).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;
  for (const endpoint of ['customers', 'employees', 'service-packages', 'invoices', 'invoices/revenue-report']) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      assert.equal((await fetch(`${base}/${endpoint}`, { method })).status, 401);
    }
  }
  assert.equal(businessCalls, 0);
  assert.equal((await fetch(`${base}/health`)).status, 200);
  const login = (body) => fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  for (const body of [
    { username: '0000000001', password: 'Wrong password' },
    { username: '0000000002', password }, { username: 1, password },
    { username: '0000000001', password: '' }, { username: '0000000001', password: 'x'.repeat(257) },
  ]) {
    const response = await login(body);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Sai tên đăng nhập hoặc mật khẩu' });
  }
  const response = await login({ username: '0000000001', password });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const data = await response.json();
  assert.deepEqual(data.user, { id: 1, nickname: 'Test user' });
  assert.match(data.token, /^[a-f0-9]{64}$/);
  assert.ok(sessions.has(sessionHash(data.token)));
  assert.ok(!sessions.has(data.token));
  const headers = { Authorization: `Bearer ${data.token}` };
  for (let index = 0; index < 2; index++) {
    assert.deepEqual(await (await fetch(`${base}/auth/session`, { headers })).json(), { user: data.user });
  }
  assert.equal((await fetch(`${base}/customers`, { headers })).status, 200);
  assert.equal(businessCalls, 1);
  assert.equal(sessionChecks, 1);
  for (const token of ['invalid', 'a'.repeat(64)]) {
    assert.equal((await fetch(`${base}/auth/session`, { headers: { Authorization: `Bearer ${token}` } })).status, 401);
  }
  available = false;
  assert.equal((await fetch(`${base}/auth/session`, { headers })).status, 200);
  assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers })).status, 500);
  assert.equal(sessions.size, 1);
  assert.equal((await fetch(`${base}/auth/session`, { headers })).status, 200);
  now += 30_000;
  assert.equal((await fetch(`${base}/auth/session`, { headers })).status, 500);
  assert.equal((await login({ username: '0000000001', password })).status, 500);
  available = true;
  const logout = await fetch(`${base}/auth/logout`, { method: 'POST', headers });
  assert.equal(logout.status, 200);
  assert.deepEqual(await logout.json(), { logged_out: true });
  assert.equal(sessions.size, 0);
  assert.equal((await fetch(`${base}/auth/session`, { headers })).status, 401);
  assert.equal((await fetch(`${base}/customers`, { headers })).status, 401);
  assert.equal(businessCalls, 1);
  for (let index = 0; index < 19; index++) assert.equal((await login({})).status, 401);
  const limited = await login({});
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('Retry-After')) > 0);
});

test('session cache is bounded, expires without sliding, shares logout invalidation and rejects unverified tokens', async (context) => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  let calls = 0;
  let available = true;
  let revoked = false;
  let finishLookup;
  let delayLookup = false;
  const user = { id: 1, nickname: 'Cached user' };
  const database = {
    async execute(sql, params) {
      calls++;
      assert.match(sql, /WHERE s.token_hash = \?/);
      if (!available) throw new Error('Synthetic cache lookup outage');
      if (params[0] === sessionHash('f'.repeat(64)) || revoked) return [[]];
      if (delayLookup) await new Promise((resolve) => { finishLookup = resolve; });
      return [[user]];
    },
  };
  const authenticate = requireAuthentication(database);
  const otherInstance = requireAuthentication(database);
  async function check(token = '0'.repeat(64), middleware = authenticate) {
    let status = 200;
    let authorized = false;
    const request = { get: () => `Bearer ${token}` };
    const response = {
      set(name, value) { assert.equal(name, 'Cache-Control'); assert.equal(value, 'no-store'); },
      status(value) { status = value; return this; },
      json(value) { assert.deepEqual(value, { error: 'Vui lòng đăng nhập.' }); },
    };
    await middleware(request, response, () => { authorized = true; });
    if (authorized) {
      assert.deepEqual(request.user, user);
      assert.equal(request.tokenHash, sessionHash(token));
    }
    return status;
  }
  assert.equal(await check('invalid'), 401);
  assert.equal(calls, 0);
  assert.equal(await check(), 200);
  assert.equal(await check(), 200);
  assert.equal(calls, 1);
  now += 29_999;
  assert.equal(await check(), 200);
  assert.equal(calls, 1);
  now++;
  assert.equal(await check(), 200);
  assert.equal(calls, 2);
  assert.equal(await check(undefined, otherInstance), 200);
  assert.equal(calls, 3);
  revoked = true;
  authenticate.invalidateSession(sessionHash('0'.repeat(64)));
  assert.equal(await check(), 401);
  assert.equal(await check(undefined, otherInstance), 200);
  now += 30_000;
  assert.equal(await check(undefined, otherInstance), 401);
  revoked = false;
  for (let index = 0; index <= 1000; index++) {
    assert.equal(await check(index.toString(16).padStart(64, '0')), 200);
  }
  const beforeEviction = calls;
  assert.equal(await check(), 200);
  assert.equal(calls, beforeEviction + 1);
  for (let index = 0; index < 2; index++) assert.equal(await check('f'.repeat(64)), 401);
  assert.equal(calls, beforeEviction + 3);
  available = false;
  now += 30_000;
  await assert.rejects(check(), /Synthetic cache lookup outage/);
  available = true;
  const beforeRecovery = calls;
  assert.equal(await check(), 200);
  assert.equal(calls, beforeRecovery + 1);
  authenticate.invalidateSession(sessionHash('0'.repeat(64)));
  delayLookup = true;
  const pending = check();
  authenticate.invalidateSession(sessionHash('0'.repeat(64)));
  finishLookup();
  assert.equal(await pending, 200);
  delayLookup = false;
  revoked = true;
  assert.equal(await check(), 401);
});
