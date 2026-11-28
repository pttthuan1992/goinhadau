import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';
import { employeeReportRange } from './date.js';

test('employee report dates use Vietnam days, calendar months and validated custom ranges', () => {
  assert.deepEqual(employeeReportRange('all'), { start_date: null, end_date: null, before_date: null });
  assert.deepEqual(employeeReportRange('today', undefined, undefined, new Date('2026-10-10T17:00:00Z')), {
    start_date: '2026-10-11', end_date: '2026-10-11', before_date: '2026-10-12',
  });
  assert.deepEqual(employeeReportRange('month', undefined, undefined, new Date('2026-12-31T17:00:00Z')), {
    start_date: '2027-01-01', end_date: '2027-01-01', before_date: '2027-01-02',
  });
  assert.deepEqual(employeeReportRange('month', undefined, undefined, new Date('2024-02-29T10:00:00Z')), {
    start_date: '2024-02-01', end_date: '2024-02-29', before_date: '2024-03-01',
  });
  assert.deepEqual(employeeReportRange('all', '2024-02-29', '2024-02-29'), {
    start_date: '2024-02-29', end_date: '2024-02-29', before_date: null,
  });
  for (const period of ['', '30days', [], {}, null]) assert.equal(employeeReportRange(period), null);
  for (const [from, to] of [
    ['2025-02-29', '2025-03-01'], ['2026-10-12', '2026-10-11'],
    ['2026-10-11', undefined], [undefined, '2026-10-11'],
    [['2026-10-11'], '2026-10-11'], ['2026-10-11T00:00:00', '2026-10-11'],
    ['', ''], ['invalid', '2026-10-11'],
  ]) assert.equal(employeeReportRange('all', from, to), null);
  for (const period of ['today', 'month']) {
    assert.equal(employeeReportRange(period, '2026-10-01', '2026-10-11'), null);
  }
});

test('employee report aggregates headers once, preserves exact sums and binds dates', async (context) => {
  const queries = [];
  const employees = [
    { employee_key: 'id:1', employee_name: 'Same name', bill_count: '2', total_tip: '100000', total_discount: '30000', total_income: '130000' },
    { employee_key: 'id:2', employee_name: 'Same name', bill_count: '1', total_tip: '0', total_discount: '15000', total_income: '15000' },
    { employee_key: 'name:Deleted', employee_name: 'Deleted', bill_count: '90071992547409930',
      total_tip: '90071992547409930', total_discount: '90071992547409930', total_income: '180143985094819860' },
  ];
  let fail = false;
  let empty = false;
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      assert.match(sql, /COALESCE\(CONCAT\('id:', employee_id\), CONCAT\('name:', employee_name\)\)/);
      assert.match(sql, /CAST\(COUNT\(\*\) AS CHAR\) AS bill_count/);
      assert.match(sql, /SUM\(tip\) AS total_tip/);
      assert.match(sql, /SUM\(employee_discount_amount\) AS total_discount/);
      assert.match(sql, /SUM\(tip\) \+ SUM\(employee_discount_amount\) AS total_income/);
      assert.match(sql, /FROM invoices\s/);
      assert.doesNotMatch(sql, /JOIN|invoice_items/);
      assert.match(sql, /GROUP BY employee_key\s+ORDER BY employee_name, employee_key/);
      if (fail) throw new Error('Synthetic employee report outage');
      return [empty ? [] : employees];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices/employee-report`;
  for (const period of ['all', 'today', 'month']) {
    const response = await fetch(`${url}?period=${period}`);
    assert.equal(response.status, 200);
    const range = employeeReportRange(period);
    assert.deepEqual(await response.json(), { employees, start_date: range.start_date, end_date: range.end_date });
    assert.deepEqual(queries.at(-1).params, range.start_date ? [range.start_date, range.before_date] : []);
    if (period === 'all') assert.match(queries.at(-1).sql, /WHERE cancelled_at IS NULL/);
    else assert.match(queries.at(-1).sql, /WHERE invoice_date >= \? AND invoice_date < \? AND cancelled_at IS NULL/);
  }
  const custom = await fetch(`${url}?period=all&from=2024-02-29&to=2024-02-29`);
  assert.equal(custom.status, 200);
  assert.deepEqual(queries.at(-1).params, ['2024-02-29', '2024-02-29 23:59:59']);
  assert.match(queries.at(-1).sql, /WHERE invoice_date >= \? AND invoice_date <= \?/);
  const count = queries.length;
  for (const suffix of [
    '?period=invalid', '?period=all&period=today', '?from=2025-02-29&to=2025-03-01',
    '?from=2026-10-12&to=2026-10-11', '?from=2026-10-11',
    '?period=today&from=2026-10-01&to=2026-10-11',
    '?period=month&from=2026-10-01&to=2026-10-11',
    "?from=2026-10-01%27%20OR%201%3D1&to=2026-10-11",
  ]) assert.equal((await fetch(`${url}${suffix}`)).status, 400);
  assert.equal(queries.length, count);
  empty = true;
  assert.deepEqual(await (await fetch(url)).json(), { employees: [], start_date: null, end_date: null });
  fail = true;
  assert.equal((await fetch(url)).status, 500);
});
