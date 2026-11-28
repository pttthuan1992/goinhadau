import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from './app.js';
import { invoiceQueryRange, invoiceReportRange } from './date.js';

test('invoice pie and list use identical month and inclusive custom date bounds', async (context) => {
  assert.deepEqual(invoiceQueryRange('month', undefined, undefined, new Date('2026-12-31T17:00:00Z')), {
    start_date: '2027-01-01', end_date: '2027-01-01', before_date: '2027-01-02',
  });
  const dates = ['2024-02-28T23:59:59', '2024-02-29T00:00:00', '2024-03-01T23:59:59', '2024-03-02T00:00:00'];
  const queries = [];
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      const filtered = dates.filter((date) => date >= `${params[0]}T00:00:00` &&
        (sql.includes('<= ?') ? date <= params[1].replace(' ', 'T') : date < `${params[1]}T00:00:00`));
      if (sql.includes('SUM(item.quantity)')) return [filtered.length ? [{
        product_key: 'id:1', product_name: 'Product', quantity: String(filtered.length),
      }] : []];
      return [filtered.map((date, index) => ({
        id: index + 1, date, customer_name: 'Customer', employee_name: 'Employee',
        total_amount: '90000', total_received: '100000', item_id: null,
      }))];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices`;
  for (const query of ['period=month', 'period=today', 'period=all&from=2024-02-29&to=2024-03-01']) {
    const list = await fetch(`${url}?${query}`);
    const pie = await fetch(`${url}/top-products?${query}`);
    assert.equal(list.status, 200);
    assert.equal(pie.status, 200);
    assert.deepEqual(queries.at(-1).params, queries.at(-2).params);
    const invoices = (await list.json()).invoices;
    const products = await pie.json();
    assert.equal(products.length ? Number(products[0].quantity) : 0, invoices.length);
    if (query.includes('from')) {
      assert.deepEqual(invoices.map((invoice) => invoice.date), dates.slice(1, 3));
      assert.deepEqual(queries.at(-1).params, ['2024-02-29', '2024-03-01 23:59:59']);
      assert.match(queries.at(-1).sql, /WHERE i.invoice_date >= \? AND i.invoice_date <= \?/);
    } else {
      const range = invoiceQueryRange(query.split('=')[1]);
      assert.deepEqual(queries.at(-1).params, [range.start_date, range.before_date]);
    }
  }
  const count = queries.length;
  for (const query of [
    'period=invalid', 'from=2025-02-29&to=2025-03-01', 'from=2024-03-02&to=2024-03-01',
    'from=2024-03-01', 'from=2024-03-01&from=2024-03-02&to=2024-03-03',
  ]) {
    for (const endpoint of ['', '/top-products']) {
      assert.equal((await fetch(`${url}${endpoint}?${query}`)).status, 400);
    }
  }
  assert.equal(queries.length, count);
});

test('invoice report ranges use Vietnam midnight and 30 inclusive calendar days', () => {
  assert.deepEqual(invoiceReportRange('today', new Date('2026-10-10T16:59:59Z')), {
    start_date: '2026-10-10', end_date: '2026-10-10', before_date: '2026-10-11',
  });
  assert.deepEqual(invoiceReportRange('today', new Date('2026-10-10T17:00:00Z')), {
    start_date: '2026-10-11', end_date: '2026-10-11', before_date: '2026-10-12',
  });
  assert.deepEqual(invoiceReportRange('30days', new Date('2026-10-11T00:00:00Z')), {
    start_date: '2026-09-12', end_date: '2026-10-11', before_date: '2026-10-12',
  });
  assert.deepEqual(invoiceReportRange('30days', new Date('2024-03-01T00:00:00Z')), {
    start_date: '2024-02-01', end_date: '2024-03-01', before_date: '2024-03-02',
  });
  assert.deepEqual(invoiceReportRange('all', new Date('2026-12-31T17:00:00Z')), {
    start_date: null, end_date: '2027-01-01', before_date: '2027-01-02',
  });
  for (const period of ['', 'invalid', [], {}, null]) assert.equal(invoiceReportRange(period), null);
});

test('top products query sums quantities, limits to three and binds the selected period without changing invoice lists', async (context) => {
  const queries = [];
  const products = [
    { product_key: 'id:1', product_name: 'Saved product', quantity: '90071992547409930' },
    { product_key: 'id:2', product_name: 'Other product', quantity: '12' },
    { product_key: 'name:Deleted product', product_name: 'Deleted product', quantity: '10' },
  ];
  let fail = false;
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SUM(item.quantity)')) {
        assert.match(sql, /COALESCE\(CONCAT\('id:', item.product_id\), CONCAT\('name:', item.product_name\)\)/);
        assert.match(sql, /MAX\(item.product_name\) AS product_name, SUM\(item.quantity\) AS quantity/);
        assert.match(sql, /JOIN invoices i ON i.id = item.invoice_id/);
        assert.match(sql, /GROUP BY product_key\s+ORDER BY quantity DESC, product_key ASC\s+LIMIT 3/);
        if (fail) throw new Error('Synthetic chart outage');
        return [products];
      }
      return [[]];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices`;
  for (const period of ['all', 'today', '30days']) {
    const response = await fetch(`${url}/top-products?period=${period}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), products);
    const range = invoiceReportRange(period);
    assert.deepEqual(queries.at(-1).params, range.start_date ? [range.start_date, range.before_date] : []);
    if (range.start_date) assert.match(queries.at(-1).sql, /WHERE i.invoice_date >= \? AND i.invoice_date < \? AND i.cancelled_at IS NULL/);
    else assert.match(queries.at(-1).sql, /WHERE i.cancelled_at IS NULL/);
  }
  const count = queries.length;
  for (const suffix of ['?period=', '?period=unknown', '?period=all&period=today']) {
    assert.equal((await fetch(`${url}/top-products${suffix}`)).status, 400);
  }
  assert.equal(queries.length, count);
  fail = true;
  assert.equal((await fetch(`${url}/top-products`)).status, 500);
  const list = await fetch(`${url}?period=today`);
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).invoices, []);
});

test('invoice reports list snapshots once per invoice, bind date bounds and reject invalid periods', async (context) => {
  const today = invoiceReportRange('today');
  const month = invoiceReportRange('30days');
  const old = new Date(`${month.start_date}T00:00:00Z`);
  old.setUTCDate(old.getUTCDate() - 1);
  const header = {
    customer_name: 'Saved customer', customer_phone: '0981234567', employee_name: 'Saved employee', total_amount: '200000', total_received: '220000',
    item_id: 1, product_name: 'Saved product', quantity: '2',
  };
  const fixtures = [
    { ...header, id: 1, date: `${today.end_date}T00:00:00` },
    { ...header, id: 1, date: `${today.end_date}T00:00:00`, item_id: 2, product_name: 'Other product', quantity: '1' },
    { ...header, id: 2, date: `${old.toISOString().slice(0, 10)}T23:59:59`, item_id: 3 },
    { ...header, id: 3, date: `${month.start_date}T00:00:00`, item_id: 4 },
    { ...header, id: 4, date: `${today.end_date}T23:59:59`, item_id: 5,
      total_amount: String(Number.MAX_SAFE_INTEGER), total_received: String(Number.MAX_SAFE_INTEGER) },
    { ...header, id: 5, date: `${today.before_date}T00:00:00`, item_id: 6 },
    { ...header, id: 6, date: `${today.end_date}T12:00:00`, item_id: null, product_name: null, quantity: null },
  ];
  const queries = [];
  let fail = false;
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      if (fail) throw new Error('Synthetic report database outage');
      assert.match(sql, /LEFT JOIN invoice_items item ON item.invoice_id = i.id/);
      assert.match(sql, /ORDER BY i.invoice_date DESC, i.id DESC, item.line_number/);
      assert.match(sql, /i.total_amount, i.total_received/);
      assert.match(sql, /LEFT JOIN customers customer ON customer.id = i.customer_id/);
      assert.ok(!sql.includes('JOIN service_packages'));
      const filtered = params.length
        ? fixtures.filter((row) => row.date.slice(0, 10) >= params[0] && row.date.slice(0, 10) < params[1])
        : fixtures;
      return [[...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices`;
  for (const suffix of ['', '?period=all', '?period=today', '?period=30days']) {
    const response = await fetch(`${url}${suffix}`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.end_date, today.end_date);
    const selected = suffix.includes('today') ? today : suffix.includes('30days') ? month : invoiceReportRange('all');
    assert.equal(data.start_date, selected.start_date);
    assert.deepEqual(queries.at(-1).params, selected.start_date ? [selected.start_date, selected.before_date] : []);
    assert.equal(data.invoices.length, suffix.includes('today') ? 3 : suffix.includes('30days') ? 4 : 6);
    const invoice = data.invoices.find((row) => row.id === 1);
    assert.deepEqual(invoice, {
      id: 1, date: `${today.end_date}T00:00:00`, customer_name: 'Saved customer', customer_phone: '0981234567',
      employee_name: 'Saved employee', total_amount: 200000, total_received: 220000,
      items: [
        { id: 1, product_name: 'Saved product', quantity: 2 },
        { id: 2, product_name: 'Other product', quantity: 1 },
      ],
    });
    assert.deepEqual(data.invoices.find((row) => row.id === 6).items, []);
    assert.equal(data.invoices.find((row) => row.id === 4).total_received, Number.MAX_SAFE_INTEGER);
    assert.equal(data.invoices.find((row) => row.id === 4).total_amount, Number.MAX_SAFE_INTEGER);
  }
  assert.equal(queries.length, 4);
  for (const suffix of ['?period=', '?period=unknown', '?period=all&period=today', '?period=%27%20OR%201%3D1']) {
    assert.equal((await fetch(`${url}${suffix}`)).status, 400);
  }
  assert.equal(queries.length, 4);
  fail = true;
  const failed = await fetch(url);
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).error, /Không thể xử lý/);
});

test('custom invoice dates override the period, include both full days and reject invalid ranges before querying', async (context) => {
  const fixtures = ['2025-01-01T00:00:00', '2025-01-31T23:59:59', '2024-12-31T23:59:59', '2025-02-01T00:00:00'];
  const queries = [];
  const database = {
    async execute(sql, params) {
      queries.push({ sql, params });
      assert.match(sql, /WHERE i.invoice_date >= \? AND i.invoice_date <= \?/);
      return [fixtures.filter(date => date >= `${params[0]}T00:00:00` && date <= params[1].replace(' ', 'T')).map((date, index) => ({
        id: index + 1, date, customer_name: 'Saved customer', employee_name: 'Saved employee',
        total_amount: '90000', total_received: '100000', item_id: null,
      }))];
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices`;
  for (const period of ['all', 'today', '30days']) {
    const response = await fetch(`${url}?period=${period}&from=2025-01-01&to=2025-01-31`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.start_date, '2025-01-01');
    assert.equal(data.end_date, '2025-01-31');
    assert.deepEqual(data.invoices.map(invoice => invoice.date), fixtures.slice(0, 2));
    assert.deepEqual(queries.at(-1).params, ['2025-01-01', '2025-01-31 23:59:59']);
  }
  const sameDay = await fetch(`${url}?from=2025-01-31&to=2025-01-31`);
  assert.deepEqual((await sameDay.json()).invoices.map(invoice => invoice.date), [fixtures[1]]);
  for (const [from, to] of [['2024-02-29', '2024-03-01'], ['1000-01-01', '9999-12-31']]) {
    assert.equal((await fetch(`${url}?from=${from}&to=${to}`)).status, 200);
  }
  const before = queries.length;
  for (const query of [
    'from=2025-01-01', 'to=2025-01-31', 'from=&to=', 'from=2025-02-01&to=2025-01-31',
    'from=2025-02-29&to=2025-03-01', 'from=2025-01-01T00:00:00&to=2025-01-31',
    'from=0000-01-01&to=2025-01-31', 'from=2025-01-01&from=2025-01-02&to=2025-01-31',
    'from=2025-01-01&to=2025-01-31&to=2025-02-01', 'from=invalid&to=2025-01-31',
  ]) assert.equal((await fetch(`${url}?${query}`)).status, 400);
  assert.equal(queries.length, before);
});

test('invoices save atomic snapshots, recompute money, reject bad input and replay safely', async (context) => {
  let headers = new Map();
  let details = new Map();
  let nextId = 1;
  let calls = 0;
  let transactions = 0;
  let rollbacks = 0;
  let releases = 0;
  let failItems = false;
  const products = new Map([
    [3, { id: 3, name: 'Synthetic package', price: '100000', employee_discount: '15' }],
    [4, { id: 4, name: 'Synthetic rounding', price: '5', employee_discount: '10' }],
  ]);
  async function execute(sql, params, currentHeaders = headers, currentDetails = details) {
    calls++;
    if (sql === 'SELECT id FROM invoices WHERE request_id = ?') {
      return [[...currentHeaders.values()].filter((row) => row.request_id === params[0]).map((row) => ({ id: row.id }))];
    }
    if (sql.includes('WHERE i.id = ?')) {
      assert.ok(sql.includes("DATE_FORMAT(i.invoice_date, '%Y-%m-%dT%H:%i:%s')"));
      assert.match(sql, /LEFT JOIN invoice_items item ON item.invoice_id = i.id/);
      assert.match(sql, /ORDER BY item.line_number/);
      const row = currentHeaders.get(params[0]);
      if (!row) return [[]];
      assert.match(sql, /LEFT JOIN customers customer ON customer.id = i.customer_id/);
      const header = { ...row, customer_phone: row.customer_id === null ? null : '0981234567', date: row.date.replace(' ', 'T') };
      const items = currentDetails.get(params[0]) || [];
      return [items.length ? [...items].sort((a, b) => a.line_number - b.line_number)
        .map(({ id, employee_discount_amount, ...item }) => ({
          ...header, ...item, item_id: id, item_employee_discount_amount: employee_discount_amount,
        })) : [{ ...header, item_id: null }]];
    }
    if (sql.startsWith('UPDATE invoices')) {
      assert.equal(sql, 'UPDATE invoices SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL');
      const row = currentHeaders.get(params[1]);
      if (row && !row.cancelled_at) row.cancelled_at = params[0].replace(' ', 'T');
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql.includes('FROM customers')) return [params[0] === 1 ? [{ id: 1, name: 'Synthetic customer' }] : []];
    if (sql.includes('FROM employees')) return [params[0] === 2 ? [{ id: 2, name: 'Synthetic employee' }] : []];
    if (sql.includes('FROM service_packages')) {
      assert.equal(sql, `SELECT id, name, price, employee_discount FROM service_packages WHERE id IN (${params.map(() => '?').join(', ')}) ORDER BY id FOR UPDATE`);
      return [params.map((id) => products.get(id)).filter(Boolean)];
    }
    if (sql.startsWith('INSERT INTO invoices ')) {
      assert.equal(sql, 'INSERT INTO invoices (request_id, invoice_date, customer_id, customer_name, employee_id, employee_name, total_amount, employee_discount_amount, tip, total_received) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      assert.match(params[1], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      const id = nextId++;
      currentHeaders.set(id, {
        id, request_id: params[0], date: params[1], customer_id: params[2], customer_name: params[3],
        employee_id: params[4], employee_name: params[5], total_amount: String(params[6]), employee_discount_amount: String(params[7]), tip: String(params[8]), total_received: String(params[9]), cancelled_at: null,
      });
      return [{ insertId: id }];
    }
    assert.ok(sql.startsWith('INSERT INTO invoice_items '));
    if (failItems) throw new Error('Synthetic item insert failed');
    assert.equal((sql.match(/\?/g) || []).length, params.length);
    const items = [];
    for (let index = 0; index < params.length; index += 9) {
      items.push({
        id: items.length + 1, line_number: params[index + 1], product_id: params[index + 2], product_name: params[index + 3],
        price: String(params[index + 4]), quantity: String(params[index + 5]), amount: String(params[index + 6]),
        employee_discount: String(params[index + 7]), employee_discount_amount: String(params[index + 8]),
      });
    }
    currentDetails.set(params[0], items);
    return [{ affectedRows: items.length }];
  }
  const database = {
    execute,
    async getConnection() {
      let pendingHeaders;
      let pendingDetails;
      return {
        async beginTransaction() {
          transactions++;
          pendingHeaders = new Map(headers);
          pendingDetails = new Map(details);
        },
        execute: (sql, params) => execute(sql, params, pendingHeaders, pendingDetails),
        async commit() { headers = pendingHeaders; details = pendingDetails; },
        async rollback() { rollbacks++; },
        release() { releases++; },
      };
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/invoices`;
  const send = (body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const input = {
    request_id: randomUUID(), date: '2024-02-29T23:59:58', customer_id: 1, employee_id: 2, total_received: 800015,
    items: [
      { product_id: 3, quantity: 3, price: 100000, employee_discount: 15 },
      { product_id: 4, quantity: 3, price: 5, employee_discount: 10 },
    ],
  };
  const created = await send({ ...input, tip: 1, total_amount: 1, employee_discount_amount: 999999 });
  assert.equal(created.status, 201);
  assert.equal(calls, 7);
  const invoice = await created.json();
  assert.equal(invoice.date, input.date);
  assert.equal(invoice.total_amount, 300015);
  assert.equal(invoice.employee_discount_amount, 45002);
  assert.equal(invoice.tip, 500000);
  assert.equal(invoice.total_received, 800015);
  assert.equal(headers.get(invoice.id).employee_discount_amount, '45002');
  assert.equal(invoice.items[1].employee_discount_amount, 2);
  assert.equal(invoice.items[0].product_name, 'Synthetic package');
  assert.deepEqual(invoice.customer, { id: 1, name: 'Synthetic customer', phone: '0981234567' });
  assert.deepEqual(invoice.items[0], {
    id: 1, line_number: 1, product_id: 3, product_name: 'Synthetic package',
    price: 100000, quantity: 3, amount: 300000, employee_discount: 15, employee_discount_amount: 45000,
  });
  const beforeRead = calls;
  assert.deepEqual(await (await fetch(`${url}/${invoice.id}`)).json(), invoice);
  assert.equal(calls - beforeRead, 1);
  const beforeReplay = calls;
  const replayed = await send(input);
  assert.equal(replayed.status, 200);
  assert.deepEqual(await replayed.json(), { ...invoice, replayed: true });
  assert.equal(calls - beforeReplay, 2);
  assert.equal(headers.size, 1);
  assert.equal(transactions, 1);
  const beforeInvalid = calls;
  for (const body of [
    null, {}, { ...input, request_id: 'invalid' }, { ...input, customer_id: null }, { ...input, employee_id: 0 },
    { ...input, date: '2023-02-29' }, { ...input, date: '0000-01-01' }, { ...input, items: [] },
    ...['2023-02-29T12:00:00', '2024-02-29T24:00:00', '2024-02-29T12:60:00',
      '2024-02-29T12:00:60', '2024-02-29T12:00:00Z', '2024-02-29T12:00:00+07:00',
      '2024-02-29 12:00:00', null].map((date) => ({ ...input, date })),
    ...[undefined, null, -1, 1.5, '100', Number.MAX_SAFE_INTEGER + 1].map((total_received) => ({ ...input, total_received })),
    ...[null, { product_id: 0, quantity: 1, price: 1, employee_discount: 0 },
      ...[null, 0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1].map((quantity) => ({ ...input.items[0], quantity })),
      { ...input.items[0], price: -1 }, { ...input.items[0], employee_discount: 15.5 },
    ].map((item) => ({ ...input, items: [item] })),
  ]) assert.equal((await send(body)).status, 400);
  assert.equal(calls, beforeInvalid);
  for (const id of ['0', '01', 'abc', '4294967296']) assert.equal((await fetch(`${url}/${id}`)).status, 400);
  assert.equal((await fetch(`${url}/99`)).status, 404);
  for (const change of [{ customer_id: 99 }, { employee_id: 99 }, { items: [{ ...input.items[0], product_id: 99 }] }]) {
    assert.equal((await send({ ...input, ...change, request_id: randomUUID() })).status, 400);
  }
  for (const change of [{ price: 1 }, { employee_discount: 20 }]) {
    assert.equal((await send({ ...input, request_id: randomUUID(), items: [{ ...input.items[0], ...change }] })).status, 409);
  }
  assert.equal((await send({ ...input, request_id: randomUUID(), items: [{ ...input.items[0], quantity: Number.MAX_SAFE_INTEGER }] })).status, 400);
  const largeLine = { ...input.items[0], quantity: 60000000000 };
  assert.equal((await send({ ...input, request_id: randomUUID(), items: [largeLine, largeLine] })).status, 400);
  const underpaid = await send({ ...input, request_id: randomUUID(), total_received: 300014 });
  assert.equal(underpaid.status, 400);
  assert.match((await underpaid.json()).error, /Tổng Thu/);
  assert.equal(headers.size, 1);
  failItems = true;
  const failed = await send({ ...input, request_id: randomUUID() });
  assert.equal(failed.status, 500);
  assert.equal(headers.size, 1);
  assert.equal(details.size, 1);
  assert.equal(transactions, releases);
  assert.equal(rollbacks, transactions - 1);
  products.get(3).name = 'Changed catalog name';
  products.get(3).price = '200000';
  assert.deepEqual(await (await fetch(`${url}/${invoice.id}`)).json(), invoice);
  failItems = false;
  const noTip = { ...input, request_id: randomUUID(), total_received: 15, items: [input.items[1]] };
  const defaultTip = await send(noTip);
  assert.equal(defaultTip.status, 201);
  const defaultInvoice = await defaultTip.json();
  assert.equal(defaultInvoice.tip, 0);
  assert.equal(defaultInvoice.employee_discount_amount, 2);
  assert.equal(defaultInvoice.total_received, 15);
  for (const [date, expected] of [
    ['2024-02-29', '2024-02-29T00:00:00'],
    ['2024-02-29T12:34', '2024-02-29T12:34:00'],
  ]) {
    const response = await send({ ...noTip, request_id: randomUUID(), date });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).date, expected);
  }
  const maxReceived = await send({ ...noTip, request_id: randomUUID(), total_received: Number.MAX_SAFE_INTEGER });
  assert.equal(maxReceived.status, 201);
  const maxInvoice = await maxReceived.json();
  assert.equal(maxInvoice.tip, Number.MAX_SAFE_INTEGER - 15);
  assert.equal(maxInvoice.employee_discount_amount, 2);
  const cancel = (id, body) => fetch(`${url}/${id}/cancel`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const beforeCancel = calls;
  const cancelled = await cancel(invoice.id, { date: '2024-03-01T08:00:00' });
  assert.equal(cancelled.status, 200);
  assert.deepEqual(await cancelled.json(), { ...invoice, cancelled_at: '2024-03-01T08:00:00' });
  assert.equal(calls - beforeCancel, 2);
  const again = await cancel(invoice.id, { date: '2024-03-02T08:00:00' });
  assert.equal((await again.json()).cancelled_at, '2024-03-01T08:00:00');
  for (const [id, body] of [['0', { date: '2024-03-01' }], ['abc', { date: '2024-03-01' }], [invoice.id, {}], [invoice.id, { date: 'bad' }]]) {
    assert.equal((await cancel(id, body)).status, 400);
  }
  assert.equal((await cancel(99, { date: '2024-03-01' })).status, 404);
  details.get(invoice.id).reverse();
  assert.deepEqual(await (await fetch(`${url}/${invoice.id}`)).json(), {
    ...invoice, cancelled_at: '2024-03-01T08:00:00',
  });
  details.delete(defaultInvoice.id);
  const header = headers.get(defaultInvoice.id);
  header.customer_id = null;
  header.employee_id = null;
  assert.deepEqual(await (await fetch(`${url}/${defaultInvoice.id}`)).json(), {
    ...defaultInvoice, customer: { id: null, name: defaultInvoice.customer.name, phone: '' },
    employee: { id: null, name: defaultInvoice.employee.name }, items: [],
  });
});
