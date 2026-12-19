import assert from 'node:assert/strict';
import { test } from 'node:test';
import { list, create, update, remove, getExpenseReport } from './expenses.js';

test('expense client preserves money/date values and propagates server errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  let success = true;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return { ok: success, json: async () => success ? { id: 7 } : { error: 'Save failed' } };
  };
  const controller = new AbortController();
  const value = { name: 'Synthetic expense', category: 'Chi phí tiệm', amount: 125000, expense_date: '2024-02-29' };
  await list(controller.signal);
  await create(value);
  await update(7, { ...value, category: 'Trả tip nhân viên', employee_id: 12, amount: 0 });
  await remove([7, 8]);
  assert.deepEqual(calls.map(({ url, method }) => ({ url, method })), [
    { url: '/api/expenses', method: 'GET' },
    { url: '/api/expenses', method: 'POST' },
    { url: '/api/expenses/7', method: 'PUT' },
    { url: '/api/expenses', method: 'DELETE' },
  ]);
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(calls[1].headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[1].body), value);
  assert.deepEqual(JSON.parse(calls[2].body), { ...value, category: 'Trả tip nhân viên', employee_id: 12, amount: 0 });
  assert.deepEqual(JSON.parse(calls[3].body), { ids: [7, 8] });
  success = false;
  await assert.rejects(create(value), /Save failed/);
});

test('expense report client sends shared periods/custom dates and surfaces errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  const data = { categories: [], tip_payments: [], points: [{ key: '2026-10-16', total_amount: '90071992547409930' }] };
  let success = true;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return { ok: success, json: async () => success ? data : { error: 'Expense report failed' } };
  };
  const controller = new AbortController();
  for (const period of ['7days', 'month', 'year', 'all', 'today']) {
    assert.deepEqual(await getExpenseReport(period, controller.signal), data);
    assert.equal(calls.at(-1).url, `/api/expenses/report?period=${period}`);
    assert.equal(calls.at(-1).signal, controller.signal);
  }
  await getExpenseReport('all', controller.signal, { from: '2024-02-29', to: '2024-03-01' });
  assert.equal(calls.at(-1).url, '/api/expenses/report?period=all&from=2024-02-29&to=2024-03-01');
  success = false;
  await assert.rejects(getExpenseReport('all'), /Expense report failed/);
});
