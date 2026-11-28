import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';
import { revenueReportBuckets, revenueReportMonths } from './date.js';

test('revenue months include exactly twelve descending Vietnam calendar months across year boundaries', () => {
  const before = revenueReportMonths(new Date('2026-12-31T16:59:59Z'));
  assert.equal(before.length, 12);
  assert.equal(before[0], '2026-12');
  assert.equal(before[11], '2026-01');
  assert.deepEqual(revenueReportMonths(new Date('2026-12-31T17:00:00Z')), [
    '2027-01', '2026-12', '2026-11', '2026-10', '2026-09', '2026-08',
    '2026-07', '2026-06', '2026-05', '2026-04', '2026-03', '2026-02',
  ]);
  assert.equal(revenueReportMonths(new Date('2024-03-31T12:00:00Z'))[1], '2024-02');
});

test('revenue API sums product totals without Tip, binds twelve months and zero-fills gaps', async (context) => {
  const months = revenueReportMonths();
  let empty = false;
  let fail = false;
  const database = {
    async execute(sql, params) {
      assert.match(sql, /SUM\(total_amount\) AS revenue/);
      assert.doesNotMatch(sql, /tip|JOIN|invoice_items/);
      assert.match(sql, /SUM\(total_received\) AS total_received/);
      assert.match(sql, /SUM\(employee_discount_amount\) AS employee_discount_amount/);
      assert.match(sql, /WHERE invoice_date >= \? AND invoice_date < \?/);
      assert.equal(params[0], `${months[11]}-01`);
      const next = new Date(`${months[0]}-01T00:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1);
      assert.equal(params[1], next.toISOString().slice(0, 10));
      if (fail) throw new Error('Synthetic revenue outage');
      return [empty ? [] : [
        { bucket: months[0], revenue: '90071992547409930' },
        { bucket: months[11], revenue: '100000' },
      ]];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices/revenue-report`;
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).months, months.map((month, index) => ({
    month, revenue: index === 0 ? '90071992547409930' : index === 11 ? '100000' : '0',
  })));
  empty = true;
  assert.deepEqual((await (await fetch(url)).json()).months, months.map((month) => ({ month, revenue: '0' })));
  fail = true;
  assert.equal((await fetch(url)).status, 500);
});

test('revenue bucket ranges cover seven days, four month weeks and twelve months in Vietnam', () => {
  assert.deepEqual(revenueReportBuckets('7days', new Date('2026-12-31T17:00:00Z')), {
    keys: ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'],
    start_date: '2026-12-26', before_date: '2027-01-02',
  });
  for (const day of ['01', '07', '14', '21', '28', '31']) {
    const buckets = revenueReportBuckets('month', new Date(`2026-10-${day}T12:00:00Z`));
    assert.deepEqual(buckets.keys, ['1', '2', '3', '4']);
    assert.equal(buckets.start_date, '2026-10-01');
    const tomorrow = new Date(`2026-10-${day}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    assert.equal(buckets.before_date, tomorrow.toISOString().slice(0, 10));
  }
  assert.equal(revenueReportBuckets('year', new Date('2024-02-29T12:00:00Z')).keys.length, 12);
  for (const period of ['', 'today', [], null]) assert.equal(revenueReportBuckets(period), null);
});

test('revenue periods and Tip switch select correct sums and validate before querying', async (context) => {
  const queries = [];
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      const match = sql.match(/SUM\((total_amount|total_received)\)/);
      assert.ok(match);
      const key = sql.includes('LEAST(4') ? '4'
        : sql.includes("'%Y-%m-%d'") ? revenueReportBuckets('7days').keys[6]
          : revenueReportBuckets('year').keys[11];
      return [[{ bucket: key, revenue: match[1] === 'total_amount' ? '100000' : '130000',
        total_received: '130000', employee_discount_amount: '20000' }]];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices/revenue-report`;
  for (const [period, count] of [['7days', 7], ['month', 4], ['year', 12]]) {
    for (const excludeTip of ['true', 'false']) {
      const response = await fetch(`${url}?period=${period}&exclude_tip=${excludeTip}`);
      assert.equal(response.status, 200);
      const report = await response.json();
      assert.equal(report.period, period);
      assert.equal(report.exclude_tip, excludeTip === 'true');
      assert.equal(report.points.length, count);
      assert.equal(report.points.at(-1).revenue, excludeTip === 'true' ? '100000' : '130000');
      assert.equal(report.points.at(-1).total_received, '130000');
      assert.equal(report.points.at(-1).employee_discount_amount, '20000');
      assert.ok(report.points.slice(0, -1).every((point) => point.total_received === '0' && point.employee_discount_amount === '0'));
      assert.ok(report.points.slice(0, -1).every((point) => point.revenue === '0'));
      const buckets = revenueReportBuckets(period);
      assert.deepEqual(report.points.map((point) => point.key), buckets.keys);
      assert.deepEqual(queries.at(-1).params, [buckets.start_date, buckets.before_date]);
      if (period === 'month') {
        assert.match(queries.at(-1).sql, /LEAST\(4, FLOOR\(\(DAY\(invoice_date\) - 1\) \/ 7\) \+ 1\)/);
        assert.deepEqual(report.points.map((point) => point.label), ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4']);
      }
    }
  }
  const before = queries.length;
  for (const query of ['period=invalid', 'exclude_tip=yes', 'exclude_tip=', 'period=year&period=month', 'exclude_tip=true&exclude_tip=false']) {
    assert.equal((await fetch(`${url}?${query}`)).status, 400);
  }
  assert.equal(queries.length, before);
});
