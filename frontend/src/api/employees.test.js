import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmployee, deleteEmployees, listEmployees, updateEmployee } from './employees.js';

test('employee API client preserves optional fields, date strings and server failures', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  let success = true;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return { ok: success, json: async () => success ? { id: 7 } : { error: 'Save failed' } };
  };
  const controller = new AbortController();
  const value = { name: 'Synthetic employee', phone: '0000123', birth_date: '2000-02-29', start_date: '2024-02-29' };
  await listEmployees(controller.signal);
  await createEmployee(value);
  await updateEmployee(7, { ...value, start_date: null });
  await deleteEmployees([7, 8]);
  assert.deepEqual(calls.map(({ url, method }) => ({ url, method })), [
    { url: '/api/employees', method: 'GET' },
    { url: '/api/employees', method: 'POST' },
    { url: '/api/employees/7', method: 'PUT' },
    { url: '/api/employees', method: 'DELETE' },
  ]);
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(calls[1].headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[1].body), value);
  assert.deepEqual(JSON.parse(calls[2].body), { ...value, start_date: null });
  assert.deepEqual(JSON.parse(calls[3].body), { ids: [7, 8] });
  success = false;
  await assert.rejects(createEmployee(value), /Save failed/);
});
