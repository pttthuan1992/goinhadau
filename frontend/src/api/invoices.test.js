import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelInvoice, createInvoice, listCustomerReport, listEmployeeReport, listInvoices, listRevenueReport, listTopProducts } from './invoices.js';

test('cancel client posts the local cancel time and surfaces errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  let success = true;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/invoices/7/cancel');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { date: '2026-10-12T14:00:00' });
    return { ok: success, json: async () => success ? { id: 7, cancelled_at: '2026-10-12T14:00:00' } : {} };
  };
  assert.deepEqual(await cancelInvoice(7, '2026-10-12T14:00:00'), { id: 7, cancelled_at: '2026-10-12T14:00:00' });
  success = false;
  await assert.rejects(cancelInvoice(7, '2026-10-12T14:00:00'), /Không thể hủy hóa đơn/);
});

test('revenue client preserves exact totals, forwards cancellation and surfaces failures', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const report = { months: [{ month: '2026-10', revenue: '90071992547409930' }] };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/invoices/revenue-report?period=year&exclude_tip=true');
    assert.equal(options.signal, controller.signal);
    return { ok: true, json: async () => report };
  };
  assert.deepEqual(await listRevenueReport(controller.signal), report);
  for (const period of ['7days', 'month', 'year']) {
    for (const excludeTip of [true, false]) {
      globalThis.fetch = async (url, options) => {
        assert.equal(url, `/api/invoices/revenue-report?period=${period}&exclude_tip=${excludeTip}`);
        assert.equal(options.signal, controller.signal);
        return { ok: true, json: async () => report };
      };
      assert.deepEqual(await listRevenueReport(controller.signal, period, excludeTip), report);
    }
  }
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: 'Revenue unavailable' }) });
  await assert.rejects(listRevenueReport(), /Revenue unavailable/);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  await assert.rejects(listRevenueReport(), /Không thể tải thống kê doanh thu/);
  globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
  await assert.rejects(listRevenueReport(controller.signal), { name: 'AbortError' });
});

test('customer report client sends periods and custom dates and surfaces errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const report = { top_by_bills: [], top_by_spending: [
    { customer_key: 'id:1', customer_name: 'Customer', bill_count: '2', total_paid: '90071992547409930' },
  ] };
  for (const period of ['all', 'today', 'month']) {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/api/invoices/customer-report?period=${period}`);
      assert.equal(options.signal, controller.signal);
      return { ok: true, json: async () => report };
    };
    assert.deepEqual(await listCustomerReport(period, controller.signal), report);
  }
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/invoices/customer-report?period=all&from=2026-10-01&to=2026-10-11');
    return { ok: true, json: async () => report };
  };
  assert.deepEqual(await listCustomerReport('all', controller.signal, { from: '2026-10-01', to: '2026-10-11' }), report);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: 'Report unavailable' }) });
  await assert.rejects(listCustomerReport('all'), /Report unavailable/);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  await assert.rejects(listCustomerReport('all'), /Không thể tải thống kê khách hàng/);
  globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
  await assert.rejects(listCustomerReport('all', controller.signal), { name: 'AbortError' });
});

test('employee report client sends period and custom dates, preserving sums and surfacing failures', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const report = { employees: [{ employee_key: 'id:1', bill_count: '2',
    total_tip: '90071992547409930', total_income: '180143985094819860' }], start_date: null, end_date: null };
  for (const period of ['all', 'today', 'month']) {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/api/invoices/employee-report?period=${period}`);
      assert.equal(options.signal, controller.signal);
      return { ok: true, json: async () => report };
    };
    assert.deepEqual(await listEmployeeReport(period, controller.signal), report);
  }
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/invoices/employee-report?period=all&from=2026-10-01&to=2026-10-11');
    return { ok: true, json: async () => report };
  };
  assert.deepEqual(await listEmployeeReport('all', controller.signal, { from: '2026-10-01', to: '2026-10-11' }), report);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: 'Report unavailable' }) });
  await assert.rejects(listEmployeeReport('all'), /Report unavailable/);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  await assert.rejects(listEmployeeReport('all'), /Không thể tải thống kê nhân viên/);
  globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
  await assert.rejects(listEmployeeReport('all', controller.signal), { name: 'AbortError' });
});

test('top-product client requests its own endpoint and preserves exact aggregate quantities', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const products = [{ product_key: 'id:1', product_name: 'Saved product', quantity: '90071992547409930' }];
  for (const period of ['all', 'today', 'month', '30days']) {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/api/invoices/top-products?period=${period}`);
      assert.equal(options.signal, controller.signal);
      return { ok: true, json: async () => products };
    };
    assert.deepEqual(await listTopProducts(period, controller.signal), products);
  }
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: 'Chart unavailable' }) });
  await assert.rejects(listTopProducts('all'), /Chart unavailable/);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  await assert.rejects(listTopProducts('all'), /Không thể tải sản phẩm bán chạy/);
  globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
  await assert.rejects(listTopProducts('all', controller.signal), { name: 'AbortError' });
});

test('pie and invoice clients send the same custom range', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const urls = [];
  globalThis.fetch = async (url, options) => {
    urls.push(url);
    assert.equal(options.signal, controller.signal);
    return { ok: true, json: async () => url.includes('top-products') ? [] : { invoices: [] } };
  };
  const range = { from: '2024-02-29', to: '2024-03-01' };
  await listInvoices('all', controller.signal, range);
  await listTopProducts('all', controller.signal, range);
  assert.deepEqual(urls, [
    '/api/invoices?period=all&from=2024-02-29&to=2024-03-01',
    '/api/invoices/top-products?period=all&from=2024-02-29&to=2024-03-01',
  ]);
});

test('invoice list client requests the selected period, passes cancellation and surfaces errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  const report = { invoices: [], start_date: null, end_date: '2026-10-11' };
  for (const period of ['all', 'today', 'month', '30days', 'a&b']) {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/api/invoices?period=${encodeURIComponent(period)}`);
      assert.equal(options.signal, controller.signal);
      return { ok: true, json: async () => report };
    };
    assert.deepEqual(await listInvoices(period, controller.signal), report);
  }
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: 'Report unavailable' }) });
  await assert.rejects(listInvoices('all'), /Report unavailable/);
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  await assert.rejects(listInvoices('today'), /Không thể tải danh sách hóa đơn/);
  globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
  await assert.rejects(listInvoices('30days', controller.signal), { name: 'AbortError' });
});

test('invoice client sends custom table dates independently of the radio period', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const controller = new AbortController();
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/invoices?period=today&from=2025-01-01&to=2025-01-31');
    assert.equal(options.signal, controller.signal);
    return { ok: true, json: async () => ({ invoices: [] }) };
  };
  assert.deepEqual(await listInvoices('today', controller.signal, { from: '2025-01-01', to: '2025-01-31' }), { invoices: [] });
});

test('invoice client sends identifiers, quantities and expected prices and surfaces save errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const body = {
    request_id: '12345678-1234-1234-1234-123456789abc', date: '2026-10-10T21:28:18',
    customer_id: 1, employee_id: 2, total_received: 220000, items: [{ product_id: 3, quantity: 2, price: 100000, employee_discount: 15 }],
  };
  let success = true;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/invoices');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), body);
    return { ok: success, json: async () => success ? { id: 7 } : { error: 'Price changed' } };
  };
  assert.deepEqual(await createInvoice(body), { id: 7 });
  success = false;
  await assert.rejects(createInvoice(body), /Price changed/);
});
