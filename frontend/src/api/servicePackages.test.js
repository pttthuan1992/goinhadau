import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPackage, deletePackages, listPackages, updatePackage } from './servicePackages.js';

test('package API client preserves request shapes and surfaces server errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  let success = true;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return { ok: success, json: async () => success ? { id: 7 } : { error: 'Save failed' } };
  };
  const controller = new AbortController();
  const value = { name: 'Package', price: 100000, employee_discount: 15, notes: '' };
  await listPackages(controller.signal);
  await createPackage(value);
  await updatePackage(7, value);
  await deletePackages([7, 8]);
  assert.deepEqual(calls.map(({ url, method }) => ({ url, method })), [
    { url: '/api/service-packages', method: 'GET' },
    { url: '/api/service-packages', method: 'POST' },
    { url: '/api/service-packages/7', method: 'PUT' },
    { url: '/api/service-packages', method: 'DELETE' },
  ]);
  assert.equal(calls[0].signal, controller.signal);
  assert.deepEqual(JSON.parse(calls[1].body), value);
  assert.deepEqual(JSON.parse(calls[2].body), value);
  assert.deepEqual(JSON.parse(calls[3].body), { ids: [7, 8] });
  success = false;
  await assert.rejects(createPackage(value), /Save failed/);
});
