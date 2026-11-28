import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from './app.js';
import { initializeDatabase } from './database.js';
import { employeeReportRange, revenueReportBuckets } from './date.js';

test('expense CRUD validates money, dates and employee payouts while preserving name snapshots', async (context) => {
  const rows = new Map();
  const employees = new Map([[7, { id: 7, name: 'Original employee' }], [8, { id: 8, name: 'Other employee' }]]);
  let nextId = 1;
  let calls = 0;
  let available = true;
  let failWrite = false;
  let transactions = 0;
  let commits = 0;
  let rollbacks = 0;
  let releases = 0;
  const database = {
    async getConnection() {
      let snapshot;
      let active = false;
      return {
        async beginTransaction() {
          transactions++;
          active = true;
          snapshot = new Map([...rows].map(([id, row]) => [id, { ...row }]));
        },
        async execute(sql, params) {
          assert.equal(active, true);
          return database.execute(sql, params);
        },
        async commit() {
          commits++;
          active = false;
        },
        async rollback() {
          rollbacks++;
          rows.clear();
          for (const [id, row] of snapshot) rows.set(id, row);
          active = false;
        },
        release() {
          assert.equal(active, false);
          releases++;
        },
      };
    },
    async execute(sql, params) {
      calls++;
      if (!available) throw new Error('Test database unavailable');
      if (sql === 'SELECT id, name FROM employees WHERE id = ? FOR UPDATE') {
        return [employees.has(params[0]) ? [employees.get(params[0])] : []];
      }
      if (sql === 'SELECT employee_id, employee_name FROM expenses WHERE id = ? FOR UPDATE') {
        return [rows.has(params[0]) ? [rows.get(params[0])] : []];
      }
      if (sql.startsWith('SELECT')) {
        assert.equal(sql, "SELECT id, name, category, employee_id, employee_name, amount, DATE_FORMAT(expense_date, '%Y-%m-%d') AS expense_date FROM expenses ORDER BY expense_date DESC, id DESC");
        return [[...rows.values()].sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id)
          .map((row) => ({ ...row, amount: String(row.amount) }))];
      }
      if (sql.startsWith('INSERT')) {
        assert.equal(sql, 'INSERT INTO expenses (name, category, employee_id, employee_name, amount, expense_date) VALUES (?, ?, ?, ?, ?, ?)');
        const id = nextId++;
        rows.set(id, { id, name: params[0], category: params[1], employee_id: params[2], employee_name: params[3], amount: params[4], expense_date: params[5] });
        if (failWrite) throw new Error('Synthetic write failure');
        return [{ insertId: id }];
      }
      if (sql.startsWith('UPDATE')) {
        assert.equal(sql, 'UPDATE expenses SET name = ?, category = ?, employee_id = ?, employee_name = ?, amount = ?, expense_date = ? WHERE id = ?');
        const id = params[6];
        if (!rows.has(id)) return [{ affectedRows: 0 }];
        rows.set(id, { id, name: params[0], category: params[1], employee_id: params[2], employee_name: params[3], amount: params[4], expense_date: params[5] });
        if (failWrite) throw new Error('Synthetic write failure');
        return [{ affectedRows: 1 }];
      }
      assert.equal(sql, `DELETE FROM expenses WHERE id IN (${params.map(() => '?').join(', ')})`);
      assert.equal(new Set(params).size, params.length);
      let affectedRows = 0;
      for (const id of params) if (rows.delete(id)) affectedRows++;
      return [{ affectedRows }];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/expenses`;
  const send = (method, body, suffix = '') => fetch(url + suffix, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.deepEqual(await (await fetch(url)).json(), []);
  const input = { name: " Synthetic ' OR 1=1 -- ", amount: 125000, expense_date: '2024-02-29' };
  const created = await send('POST', input);
  assert.equal(created.status, 201);
  const first = await created.json();
  assert.deepEqual(first, { id: 1, ...input, name: input.name.trim(), category: 'Chi phí tiệm', employee_id: null, employee_name: null });
  const second = await (await send('POST', { ...input, expense_date: '2020-01-01', category: 'khác' })).json();
  const tip = { ...input, category: 'Trả tip nhân viên', employee_id: 7 };
  const third = await (await send('POST', { ...tip, employee_name: 'Forged name' })).json();
  assert.equal(third.employee_id, 7);
  assert.equal(third.employee_name, 'Original employee');
  assert.deepEqual(await (await fetch(url)).json(), [third, first, second]);
  const changed = { name: 'Changed', category: 'khác', amount: Number.MAX_SAFE_INTEGER, expense_date: '9999-12-31' };
  const updated = await send('PUT', changed, '/2');
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { id: 2, ...changed, employee_id: null, employee_name: null });
  assert.equal((await send('PUT', changed, '/2')).status, 200);
  assert.equal((await (await fetch(url)).json())[0].id, 2);
  assert.equal((await send('PUT', changed, '/99')).status, 404);
  assert.equal((await send('PUT', { ...changed, amount: 0 }, '/2')).status, 200);
  employees.get(7).name = 'Renamed employee';
  const unchangedEmployee = await send('PUT', { ...tip, amount: 200000, employee_name: 'Forged again' }, '/3');
  assert.equal(unchangedEmployee.status, 200);
  assert.equal((await unchangedEmployee.json()).employee_name, 'Original employee');
  const reassigned = await send('PUT', { ...tip, employee_id: 8 }, '/3');
  assert.equal(reassigned.status, 200);
  assert.equal((await reassigned.json()).employee_name, 'Other employee');
  const cleared = await send('PUT', { ...input, category: 'khác', employee_id: null }, '/3');
  assert.equal(cleared.status, 200);
  assert.equal((await cleared.json()).employee_name, null);
  assert.equal(rows.get(3).employee_id, null);
  await send('PUT', { ...tip, employee_id: 8 }, '/3');
  employees.delete(8);
  rows.get(3).employee_id = null; // Emulate the database's ON DELETE SET NULL.
  const historical = (await (await fetch(url)).json()).find((row) => row.id === 3);
  assert.equal(historical.employee_name, 'Other employee');
  assert.equal(historical.employee_id, null);
  assert.equal((await send('PUT', { ...tip, employee_id: 8 }, '/3')).status, 400);
  assert.equal((await send('POST', { ...tip, employee_id: 99 })).status, 400);
  assert.equal((await send('PUT', tip, '/99')).status, 404);
  rows.set(100, { id: 100, ...tip, name: 'Legacy tip', employee_id: null, employee_name: null });
  assert.equal((await (await fetch(url)).json()).find((row) => row.id === 100).employee_name, null);
  assert.equal((await send('PUT', { ...tip, employee_id: null }, '/100')).status, 400);
  rows.delete(100);
  const beforeFailure = [...rows.values()].map((row) => ({ ...row }));
  failWrite = true;
  assert.equal((await send('POST', tip)).status, 500);
  assert.deepEqual([...rows.values()], beforeFailure);
  assert.equal((await send('PUT', tip, '/3')).status, 500);
  assert.deepEqual([...rows.values()], beforeFailure);
  failWrite = false;
  const beforeInvalid = calls;
  const transactionsBeforeInvalid = transactions;
  for (const body of [
    null, {}, { ...input, name: ' ' }, { ...input, name: 'a'.repeat(256) }, { ...input, name: 123 },
    ...[-1, 0.5, '1000', null, Number.MAX_SAFE_INTEGER + 1].map((amount) => ({ ...input, amount })),
    ...['', 'Other', 1, {}].map((category) => ({ ...input, category })),
    { ...input, employee_id: 7 }, { ...input, category: 'khác', employee_id: 7 },
    ...[undefined, null, '', '7', 0, -1, 1.5, 4294967296, {}].map((employee_id) => ({ ...tip, employee_id })),
    ...['2023-02-29', '2024-04-31', '2024-13-01', '0000-01-01', '2024-1-1', '', null,
      '2024-01-01T00:00:00', '2024-01-01Z'].map((expense_date) => ({ ...input, expense_date })),
  ]) assert.equal((await send('POST', body)).status, 400);
  assert.equal((await send('PUT', { ...changed, amount: -1 }, '/1')).status, 400);
  for (const id of ['0', '-1', '1.5', '01', '1e0', '4294967296', 'abc']) {
    assert.equal((await send('PUT', input, `/${id}`)).status, 400);
  }
  for (const ids of [undefined, [], [0], [-1], ['1'], [1.5], [4294967296]]) {
    assert.equal((await send('DELETE', { ids })).status, 400);
  }
  assert.equal(calls, beforeInvalid);
  assert.equal(transactions, transactionsBeforeInvalid);
  assert.deepEqual(await (await send('DELETE', { ids: [1, 2, 3, 1] })).json(), { deletedCount: 3 });
  assert.deepEqual(await (await fetch(url)).json(), []);
  assert.deepEqual(await (await send('DELETE', { ids: [99] })).json(), { deletedCount: 0 });
  available = false;
  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const failed = method === 'GET' ? await fetch(url) : await send(method,
      method === 'DELETE' ? { ids: [1] } : input, method === 'PUT' ? '/1' : '');
    assert.equal(failed.status, 500);
    assert.match((await failed.json()).error, /Vui lòng thử lại/);
  }
  const protectedServer = createApp(database).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve) => protectedServer.close(resolve)));
  await once(protectedServer, 'listening');
  assert.equal((await fetch(`http://127.0.0.1:${protectedServer.address().port}/api/expenses`)).status, 401);
  assert.equal(transactions, commits + rollbacks);
  assert.equal(transactions, releases);
});

test('expense schema persists exact whole-dong amounts and constrained categories', async () => {
  let schema;
  let employeesCreated = false;
  await initializeDatabase({
    async execute(sql) {
      if (sql.includes('CREATE TABLE IF NOT EXISTS employees')) employeesCreated = true;
      if (sql.includes('CREATE TABLE IF NOT EXISTS expenses')) {
        assert.equal(employeesCreated, true);
        schema = sql;
      }
      return [[{}]];
    },
  });
  assert.match(schema, /amount DECIMAL\(16, 0\) NOT NULL/);
  assert.match(schema, /CHECK \(amount BETWEEN 0 AND 9007199254740991\)/);
  assert.match(schema, /category IN \('Chi phí tiệm', 'Trả tip nhân viên', 'khác'\)/);
  assert.match(schema, /expense_date DATE NOT NULL/);
  assert.match(schema, /INDEX expenses_date \(expense_date, id\)/);
  assert.match(schema, /employee_id INT UNSIGNED NULL/);
  assert.match(schema, /employee_name VARCHAR\(255\) NULL/);
  assert.match(schema, /CONSTRAINT expenses_employee FOREIGN KEY \(employee_id\) REFERENCES employees\(id\) ON DELETE SET NULL/);
});

test('employee payout migration is restart-safe and leaves legacy expenses unassigned', async () => {
  const columns = new Set();
  let foreignKey = false;
  const alters = [];
  const database = {
    async execute(sql) {
      if (sql.includes("TABLE_NAME = 'expenses'") && sql.includes('information_schema.COLUMNS')) {
        return [[...columns].map((COLUMN_NAME) => ({ COLUMN_NAME }))];
      }
      if (sql.includes("CONSTRAINT_NAME = 'expenses_employee'")) {
        return [foreignKey ? [{ CONSTRAINT_NAME: 'expenses_employee' }] : []];
      }
      if (sql.startsWith('ALTER TABLE expenses')) {
        alters.push(sql);
        if (sql.includes('ADD COLUMN employee_id')) columns.add('employee_id');
        else if (sql.includes('ADD COLUMN employee_name')) columns.add('employee_name');
        else if (sql.includes('ADD CONSTRAINT expenses_employee')) foreignKey = true;
        else assert.fail(`Unexpected expense migration: ${sql}`);
      }
      assert.doesNotMatch(sql, /UPDATE expenses/);
      return [[{}]];
    },
  };
  await initializeDatabase(database);
  assert.equal(alters.length, 3);
  assert.match(alters[0], /employee_id INT UNSIGNED NULL/);
  assert.match(alters[1], /employee_name VARCHAR\(255\) NULL/);
  assert.match(alters[2], /ON DELETE SET NULL/);
  await initializeDatabase(database);
  assert.equal(alters.length, 3);
});

test('expense reports aggregate exact category totals and named payouts over shared date filters', async (context) => {
  const queries = [];
  const fixtures = [
    { category: 'Chi phí tiệm', employee_id: null, employee_name: null, amount: '100', expense_date: '2024-02-28' },
    { category: 'Chi phí tiệm', employee_id: null, employee_name: null, amount: '1000', expense_date: '2024-02-29' },
    { category: 'Trả tip nhân viên', employee_id: 7, employee_name: 'Original name', amount: '90071992547409930', expense_date: '2024-02-29' },
    { category: 'Trả tip nhân viên', employee_id: 7, employee_name: 'Same name', amount: '200', expense_date: '2024-03-01' },
    { category: 'Trả tip nhân viên', employee_id: 8, employee_name: 'Same name', amount: '300', expense_date: '2024-03-01' },
    { category: 'Trả tip nhân viên', employee_id: null, employee_name: 'Deleted employee', amount: '400', expense_date: '2024-03-01' },
    { category: 'Trả tip nhân viên', employee_id: null, employee_name: null, amount: '50', expense_date: '2024-03-01' },
    { category: 'khác', employee_id: null, employee_name: null, amount: '600', expense_date: '2024-03-01' },
    { category: 'khác', employee_id: null, employee_name: null, amount: '700', expense_date: '2024-03-02' },
  ];
  let fail = false;
  let empty = false;
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('GROUP BY bucket')) return [[]];
      assert.match(sql, /COALESCE\(CONCAT\('id:', employee_id\), CONCAT\('name:', employee_name\), 'unassigned'\)/);
      assert.match(sql, /MAX\(employee_name\) AS employee_name, SUM\(amount\) AS total_amount/);
      assert.match(sql, /FROM expenses\s/);
      assert.match(sql, /GROUP BY category, employee_key/);
      assert.doesNotMatch(sql, /JOIN|invoices/);
      if (fail) throw new Error('Synthetic expense report outage');
      const groups = new Map();
      for (const row of empty ? [] : fixtures) {
        if (params.length && (row.expense_date < params[0] ||
            (sql.includes('expense_date < ?') ? row.expense_date >= params[1] : row.expense_date > params[1]))) continue;
        const employee_key = row.employee_id !== null ? `id:${row.employee_id}`
          : row.employee_name !== null ? `name:${row.employee_name}` : 'unassigned';
        const key = `${row.category}:${employee_key}`;
        const group = groups.get(key) || { category: row.category, employee_key, employee_name: null, total_amount: 0n };
        group.total_amount += BigInt(row.amount);
        if (row.employee_name && (!group.employee_name || row.employee_name > group.employee_name)) {
          group.employee_name = row.employee_name;
        }
        groups.set(key, group);
      }
      return [[...groups.values()].map((row) => ({ ...row, total_amount: String(row.total_amount) }))];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/expenses/report`;
  const all = await (await fetch(url)).json();
  assert.deepEqual(all.categories, [
    { category: 'Chi phí tiệm', total_amount: '1100' },
    { category: 'Trả tip nhân viên', total_amount: '90071992547410880' },
    { category: 'khác', total_amount: '1300' },
  ]);
  assert.deepEqual(all.tip_payments, [
    { employee_key: 'id:7', employee_name: 'Same name', total_paid: '90071992547410130' },
    { employee_key: 'id:8', employee_name: 'Same name', total_paid: '300' },
    { employee_key: 'name:Deleted employee', employee_name: 'Deleted employee', total_paid: '400' },
    { employee_key: 'unassigned', employee_name: 'Chưa xác định', total_paid: '50' },
  ]);
  for (const period of ['all', 'today', 'month', '7days', 'year']) {
    const response = await fetch(`${url}?period=${period}`);
    assert.equal(response.status, 200);
    const range = ['7days', 'year'].includes(period) ? revenueReportBuckets(period) : employeeReportRange(period);
    assert.deepEqual(queries.at(-1).params, range.start_date ? [range.start_date, range.before_date] : []);
    if (period === 'all') assert.doesNotMatch(queries.at(-1).sql, /WHERE/);
    else assert.match(queries.at(-1).sql, /WHERE expense_date >= \? AND expense_date < \?/);
  }
  const custom = await fetch(`${url}?period=all&from=2024-02-29&to=2024-03-01`);
  assert.equal(custom.status, 200);
  assert.deepEqual(queries.at(-1).params, ['2024-02-29', '2024-03-01']);
  assert.match(queries.at(-1).sql, /WHERE expense_date >= \? AND expense_date <= \?/);
  assert.deepEqual((await custom.json()).categories, [
    { category: 'Chi phí tiệm', total_amount: '1000' },
    { category: 'Trả tip nhân viên', total_amount: '90071992547410880' },
    { category: 'khác', total_amount: '600' },
  ]);
  const beforeInvalid = queries.length;
  for (const suffix of [
    '?period=invalid', '?period=all&period=today', '?from=2025-02-29&to=2025-03-01',
    '?from=2024-03-02&to=2024-03-01', '?from=2024-03-01',
    '?period=today&from=2024-02-29&to=2024-03-01', '?period=year&from=2024-02-29&to=2024-03-01',
    '?period=7days&from=2024-02-29&to=2024-03-01', '?from=2024-02-29&from=2024-03-01&to=2024-03-02',
    "?from=2024-02-29%27%20OR%201%3D1&to=2024-03-01",
  ]) assert.equal((await fetch(url + suffix)).status, 400);
  assert.equal(queries.length, beforeInvalid);
  empty = true;
  assert.deepEqual(await (await fetch(url)).json(), {
    categories: ['Chi phí tiệm', 'Trả tip nhân viên', 'khác'].map((category) => ({ category, total_amount: '0' })),
    tip_payments: [],
  });
  fail = true;
  const failed = await fetch(url);
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).error, /Vui lòng thử lại/);
});

test('expense timeline matches revenue buckets, sums all categories exactly and zero-fills missing periods', async (context) => {
  let period = '7days';
  let failTimeline = false;
  let empty = false;
  let expected;
  const database = {
    async execute(sql, params) {
      if (!sql.includes('GROUP BY bucket')) return [[]];
      if (failTimeline) throw new Error('Synthetic expense timeline outage');
      const buckets = revenueReportBuckets(period);
      assert.deepEqual(params, [buckets.start_date, buckets.before_date]);
      assert.match(sql, /SUM\(amount\) AS total_amount/);
      assert.match(sql, /FROM expenses\s+WHERE expense_date >= \? AND expense_date < \?/);
      assert.doesNotMatch(sql, /JOIN|category|employee_id|invoices/);
      if (period === 'month') assert.match(sql, /LEAST\(4, FLOOR\(\(DAY\(expense_date\) - 1\) \/ 7\) \+ 1\)/);
      else assert.ok(sql.includes(period === 'year' ? "'%Y-%m'" : "'%Y-%m-%d'"));
      const last = new Date(`${buckets.before_date}T00:00:00Z`);
      last.setUTCDate(last.getUTCDate() - 1);
      const fixtures = empty ? [] : [
        { date: buckets.start_date, category: 'Chi phí tiệm', amount: '90071992547409930' },
        { date: buckets.start_date, category: 'Trả tip nhân viên', amount: '200' },
        { date: last.toISOString().slice(0, 10), category: 'khác', amount: '300' },
        { date: buckets.before_date, category: 'Chi phí tiệm', amount: '999' },
        { date: '1000-01-01', category: 'khác', amount: '999' },
      ];
      const totals = new Map();
      for (const row of fixtures) {
        if (row.date < params[0] || row.date >= params[1]) continue;
        const key = period === 'year' ? row.date.slice(0, 7) : period === '7days' ? row.date
          : String(Math.min(4, Math.floor((Number(row.date.slice(-2)) - 1) / 7) + 1));
        totals.set(key, (totals.get(key) ?? 0n) + BigInt(row.amount));
      }
      expected = buckets.keys.map((key) => ({ key, total_amount: String(totals.get(key) ?? 0n) }));
      return [[...totals].map(([bucket, total]) => ({ bucket, total_amount: String(total) }))];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/expenses/report`;
  for (period of ['7days', 'month', 'year']) {
    const response = await fetch(`${url}?period=${period}`);
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.deepEqual(report.points, expected);
    assert.equal(report.points.reduce((sum, point) => sum + BigInt(point.total_amount), 0n), 90071992547410430n);
    assert.ok(report.points.some((point) => point.total_amount === '0'));
  }
  empty = true;
  const report = await (await fetch(`${url}?period=year`)).json();
  assert.ok(report.points.every((point) => point.total_amount === '0'));
  failTimeline = true;
  assert.equal((await fetch(`${url}?period=year`)).status, 500);
});
