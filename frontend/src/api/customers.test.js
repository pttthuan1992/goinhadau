import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCustomer, deleteCustomers, listCustomers, updateCustomer } from './customers.js';

test('customer client preserves phone/local datetime strings, optional fields and server errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  let success = true;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return { ok: success, json: async () => success ? { id: 7 } : { error: 'Save failed' } };
  };
  const controller = new AbortController();
  const value = { name: 'Synthetic customer', phone: '0000123', birth_date: '2000-02-29', registration_date: '2024-02-29T23:15:42' };
  await listCustomers(controller.signal);
  await createCustomer(value);
  await updateCustomer(7, { ...value, registration_date: null });
  await deleteCustomers([7, 8]);
  assert.deepEqual(calls.map(({ url, method }) => ({ url, method })), [
    { url: '/api/customers', method: 'GET' },
    { url: '/api/customers', method: 'POST' },
    { url: '/api/customers/7', method: 'PUT' },
    { url: '/api/customers', method: 'DELETE' },
  ]);
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(calls[1].headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[1].body), value);
  assert.deepEqual(JSON.parse(calls[2].body), { ...value, registration_date: null });
  assert.deepEqual(JSON.parse(calls[3].body), { ids: [7, 8] });
  success = false;
  await assert.rejects(createCustomer(value), /Save failed/);
});
