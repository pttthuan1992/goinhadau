import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from './app.js';

test('health endpoint checks MySQL and reports connection failures', async (context) => {
  let available = true;
  const database = {
    async execute(sql) {
      assert.equal(sql, 'SELECT 1');
      if (!available) throw new Error('Test database unavailable');
    },
  };
  const server = createApp(database, (_request, _response, next) => next()).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const healthy = await fetch(`${url}/api/health`);
  assert.equal(healthy.status, 200);
  assert.deepEqual(await healthy.json(), { status: 'ok', database: 'connected' });

  available = false;
  const unhealthy = await fetch(`${url}/api/health`);
  assert.equal(unhealthy.status, 503);
  assert.deepEqual(await unhealthy.json(), { status: 'error', database: 'disconnected' });

  const missing = await fetch(`${url}/api/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Not found' });
});

test('service packages validate whole VND, bind SQL, and support CRUD and bulk deletion', async (context) => {
  const rows = new Map();
  let nextId = 1;
  let available = true;
  let calls = 0;
  const database = {
    async execute(sql, params) {
      calls++;
      if (!available) throw new Error('Test database unavailable');
      if (sql.startsWith('SELECT id')) {
        return [[...rows.values()].sort((a, b) => b.id - a.id).map((row) => ({ ...row, price: String(row.price), employee_discount: String(row.employee_discount) }))];
      }
      if (sql.startsWith('INSERT')) {
        assert.equal(sql, 'INSERT INTO service_packages (name, price, employee_discount, notes) VALUES (?, ?, ?, ?)');
        const id = nextId++;
        rows.set(id, { id, name: params[0], price: params[1], employee_discount: params[2], notes: params[3] });
        return [{ insertId: id }];
      }
      if (sql.startsWith('UPDATE')) {
        assert.equal(sql, 'UPDATE service_packages SET name = ?, price = ?, employee_discount = ?, notes = ? WHERE id = ?');
        const id = params[4];
        if (!rows.has(id)) return [{ affectedRows: 0 }];
        rows.set(id, { id, name: params[0], price: params[1], employee_discount: params[2], notes: params[3] });
        return [{ affectedRows: 1 }];
      }
      assert.equal(sql, `DELETE FROM service_packages WHERE id IN (${params.map(() => '?').join(', ')})`);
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
  const url = `http://127.0.0.1:${server.address().port}/api/service-packages`;
  const send = (method, body, suffix = '') => fetch(url + suffix, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  assert.deepEqual(await (await fetch(url)).json(), []);
  const input = { name: " Gội đầu ' OR 1=1 -- ", price: 150000, employee_discount: 15, notes: ' Chăm sóc tóc ' };
  const created = await send('POST', input);
  assert.equal(created.status, 201);
  const first = await created.json();
  assert.deepEqual(first, { id: 1, name: input.name.trim(), price: 150000, employee_discount: 15, notes: 'Chăm sóc tóc' });
  const second = await (await send('POST', { name: 'Gói miễn phí', price: 0, notes: '' })).json();
  assert.equal(second.employee_discount, 0);
  assert.deepEqual(await (await fetch(url)).json(), [second, first]);
  const changed = { name: 'Gội đầu dưỡng sinh', price: 999999999999, employee_discount: 100, notes: '' };
  const update = await send('PUT', changed, '/1');
  assert.equal(update.status, 200);
  assert.deepEqual(await update.json(), { id: 1, ...changed });
  assert.equal((await send('PUT', changed, '/1')).status, 200);
  assert.equal((await send('PUT', changed, '/99')).status, 404);

  const beforeInvalid = calls;
  for (const body of [
    null, {}, { ...changed, name: ' ' }, { ...changed, name: 'a'.repeat(256) },
    { ...changed, notes: 'a'.repeat(2001) }, { ...changed, notes: null },
    ...[-1, 1.5, 1000000000000, '100', null].map((price) => ({ ...changed, price })),
    ...[-1, 101, 100.01, 12.25, 1.234, '15', null].map((employee_discount) => ({ ...changed, employee_discount })),
  ]) assert.equal((await send('POST', body)).status, 400);
  assert.equal((await send('PUT', { ...changed, employee_discount: 15.5 }, '/1')).status, 400);
  for (const id of ['0', '-1', '1.5', '1e0', '01', '4294967296', 'abc']) {
    assert.equal((await send('PUT', changed, `/${id}`)).status, 400);
  }
  for (const ids of [undefined, [], [0], [-1], ['1'], [1.5], [4294967296]]) {
    assert.equal((await send('DELETE', { ids })).status, 400);
  }
  assert.equal(calls, beforeInvalid);
  const removed = await send('DELETE', { ids: [1, 2, 1] });
  assert.equal(removed.status, 200);
  assert.deepEqual(await removed.json(), { deletedCount: 2 });
  assert.deepEqual(await (await fetch(url)).json(), []);
  assert.deepEqual(await (await send('DELETE', { ids: [99] })).json(), { deletedCount: 0 });

  const malformed = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  available = false;
  const failed = await fetch(url);
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
});
