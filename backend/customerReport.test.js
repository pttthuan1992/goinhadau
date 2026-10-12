import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';
import { employeeReportRange } from './date.js';

test('customer reports rank bills and total received independently, bind dates and preserve exact sums', async (context) => {
  const queries = [];
  const rows = Array.from({ length: 7 }, (_, index) => ({
    customer_key: `id:${index + 1}`, customer_name: index < 2 ? 'Same name' : `Customer ${index}`,
    bill_count: String(7 - index), total_paid: String(90071992547409930n + BigInt(index)),
    bill_rank: index + 1, paid_rank: 7 - index,
  })).reverse();
  let empty = false;
  let fail = false;
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      assert.match(sql, /COALESCE\(CONCAT\('id:', customer_id\), CONCAT\('name:', customer_name\)\)/);
      assert.match(sql, /COUNT\(\*\) AS bill_count/);
      assert.match(sql, /SUM\(total_received\) AS total_paid/);
      assert.doesNotMatch(sql, /JOIN|invoice_items/);
      assert.match(sql, /ROW_NUMBER\(\) OVER \(ORDER BY bill_count DESC, customer_key ASC\)/);
      assert.match(sql, /ROW_NUMBER\(\) OVER \(ORDER BY total_paid DESC, customer_key ASC\)/);
      assert.match(sql, /WHERE bill_rank <= 5 OR paid_rank <= 5/);
      if (fail) throw new Error('Synthetic customer report outage');
      return [empty ? [] : rows];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices/customer-report`;
  for (const period of ['all', 'today', 'month']) {
    const response = await fetch(`${url}?period=${period}`);
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.deepEqual(report.top_by_bills.map((row) => row.customer_key), ['id:1', 'id:2', 'id:3', 'id:4', 'id:5']);
    assert.deepEqual(report.top_by_spending.map((row) => row.customer_key), ['id:7', 'id:6', 'id:5', 'id:4', 'id:3']);
    assert.equal(report.top_by_spending[0].total_paid, '90071992547409936');
    const range = employeeReportRange(period);
    assert.equal(report.start_date, range.start_date);
    assert.equal(report.end_date, range.end_date);
    assert.deepEqual(queries.at(-1).params, range.start_date ? [range.start_date, range.before_date] : []);
  }
  assert.equal((await fetch(`${url}?from=2024-02-29&to=2024-02-29`)).status, 200);
  assert.deepEqual(queries.at(-1).params, ['2024-02-29', '2024-02-29 23:59:59']);
  assert.match(queries.at(-1).sql, /WHERE invoice_date >= \? AND invoice_date <= \?/);
  const count = queries.length;
  for (const suffix of [
    '?period=invalid', '?period=all&period=today', '?from=2025-02-29&to=2025-03-01',
    '?from=2026-10-12&to=2026-10-11', '?from=2026-10-11',
    '?period=today&from=2026-10-01&to=2026-10-11',
    '?period=month&from=2026-10-01&to=2026-10-11',
  ]) assert.equal((await fetch(`${url}${suffix}`)).status, 400);
  assert.equal(queries.length, count);
  empty = true;
  assert.deepEqual(await (await fetch(url)).json(), {
    top_by_bills: [], top_by_spending: [], start_date: null, end_date: null,
  });
  fail = true;
  assert.equal((await fetch(url)).status, 500);
});
