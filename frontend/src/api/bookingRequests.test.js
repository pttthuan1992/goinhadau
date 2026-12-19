import assert from 'node:assert/strict';
import { test } from 'node:test';
import { submitBookingRequest, listBookingRequests, getBookingUnread, markBookingRequestsRead } from './bookingRequests.js';
import { tokenKey } from './auth.js';

test('booking client submits publicly and protects staff reads, propagating errors and abort signals', async (context) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  context.after(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  globalThis.window = { localStorage: { getItem: (key) => key === tokenKey ? 'synthetic-session' : null } };
  const calls = [];
  let success = true;
  const controller = new AbortController();
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return {
      ok: success, status: success ? 200 : 500,
      json: async () => success ? { has_unread: true } : { error: 'Synthetic booking failure' },
    };
  };
  const value = { request_id: '01234567-89ab-4def-8123-456789abcdef', name: 'Synthetic name', phone: '0380000000' };
  await submitBookingRequest(value);
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].body), value);
  assert.deepEqual(await getBookingUnread(controller.signal), { has_unread: true });
  await listBookingRequests(controller.signal);
  await markBookingRequestsRead([1, 2], controller.signal);
  assert.deepEqual(calls.map(({ url, method }) => ({ url, method })), [
    { url: '/api/booking-requests', method: 'POST' },
    { url: '/api/booking-requests/unread', method: 'GET' },
    { url: '/api/booking-requests', method: 'GET' },
    { url: '/api/booking-requests/read', method: 'POST' },
  ]);
  for (const call of calls.slice(1)) {
    assert.ok(call.headers.Authorization.endsWith('synthetic-session'));
    assert.equal(call.signal, controller.signal);
  }
  assert.deepEqual(JSON.parse(calls[3].body), { ids: [1, 2] });
  success = false;
  for (const action of [
    () => submitBookingRequest(value), () => getBookingUnread(), () => listBookingRequests(), () => markBookingRequestsRead([1]),
  ]) await assert.rejects(action, /Synthetic booking failure/);
});
