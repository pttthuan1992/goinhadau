import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from './app.js';

test('employee CRUD validates fields, binds SQL, preserves dates and handles errors', async (context) => {
  const rows = new Map();
  let nextId = 1;
  let calls = 0;
  let available = true;
  const database = {
    async execute(sql, params) {
      calls++;
      if (!available) throw new Error('Test database unavailable');
      if (sql.startsWith('SELECT')) {
        assert.equal(sql, "SELECT id, name, phone, DATE_FORMAT(birth_date, '%Y-%m-%d') AS birth_date, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date FROM employees ORDER BY id DESC");
        return [[...rows.values()].sort((a, b) => b.id - a.id)];
      }
      if (sql.startsWith('INSERT')) {
        assert.equal(sql, 'INSERT INTO employees (name, phone, birth_date, start_date) VALUES (?, ?, ?, ?)');
        const id = nextId++;
        rows.set(id, { id, name: params[0], phone: params[1], birth_date: params[2], start_date: params[3] });
        return [{ insertId: id }];
      }
      if (sql.startsWith('UPDATE')) {
        assert.equal(sql, 'UPDATE employees SET name = ?, phone = ?, birth_date = ?, start_date = ? WHERE id = ?');
        const id = params[4];
        if (!rows.has(id)) return [{ affectedRows: 0 }];
        rows.set(id, { id, name: params[0], phone: params[1], birth_date: params[2], start_date: params[3] });
        return [{ affectedRows: 1 }];
      }
      assert.equal(sql, `DELETE FROM employees WHERE id IN (${params.map(() => '?').join(', ')})`);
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
  const url = `http://127.0.0.1:${server.address().port}/api/employees`;
  const send = (method, body, suffix = '') => fetch(url + suffix, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.deepEqual(await (await fetch(url)).json(), []);
  const input = { name: " Synthetic ' OR 1=1 -- ", phone: ' 0000123 ', birth_date: '2000-02-29', start_date: '2024-02-29' };
  const response = await send('POST', input);
  assert.equal(response.status, 201);
  const first = await response.json();
  assert.deepEqual(first, { id: 1, name: input.name.trim(), phone: '0000123', birth_date: '2000-02-29', start_date: '2024-02-29' });
  const second = await (await send('POST', { name: 'Synthetic optional' })).json();
  assert.deepEqual(second, { id: 2, name: 'Synthetic optional', phone: '', birth_date: null, start_date: null });
  assert.deepEqual(await (await fetch(url)).json(), [second, first]);
  const changed = { name: 'Synthetic changed', phone: '', birth_date: null, start_date: '' };
  const update = await send('PUT', changed, '/1');
  assert.equal(update.status, 200);
  assert.deepEqual(await update.json(), { id: 1, ...changed, start_date: null });
  assert.equal((await send('PUT', changed, '/1')).status, 200);
  assert.equal((await send('PUT', changed, '/99')).status, 404);
  for (const birth_date of ['1000-01-01', '2000-02-29', '']) {
    const result = await send('PUT', { ...changed, birth_date }, '/1');
    assert.equal(result.status, 200);
    assert.equal((await result.json()).birth_date, birth_date || null);
  }
  const beforeInvalid = calls;
  for (const body of [
    null, {}, { ...input, name: ' ' }, { ...input, name: 'a'.repeat(256) },
    { ...input, phone: 123 }, { ...input, phone: '0'.repeat(33) },
    ...[2000, '2000', '2001-02-29', '2000-04-31', '0000-01-01', '9999-12-31',
      '2000-01-01T00:00:00', '2000-1-1', [], {},
    ].map((birth_date) => ({ ...input, birth_date })),
    ...['2023-02-29', '2024-04-31', '2024-13-01', '2024-01-00', '2024-1-2', '0000-01-01', '2024-01-01T00:00:00Z', 2024].map((start_date) => ({ ...input, start_date })),
  ]) assert.equal((await send('POST', body)).status, 400);
  assert.equal((await send('PUT', { ...input, birth_date: '2001-02-29' }, '/1')).status, 400);
  for (const id of ['0', '-1', '1.5', '1e0', '01', '4294967296', 'abc']) {
    assert.equal((await send('PUT', input, `/${id}`)).status, 400);
  }
  for (const ids of [undefined, [], [0], [-1], ['1'], [1.5], [4294967296]]) {
    assert.equal((await send('DELETE', { ids })).status, 400);
  }
  assert.equal(calls, beforeInvalid);
  assert.deepEqual(await (await send('DELETE', { ids: [1, 2, 1] })).json(), { deletedCount: 2 });
  assert.deepEqual(await (await fetch(url)).json(), []);
  assert.deepEqual(await (await send('DELETE', { ids: [99] })).json(), { deletedCount: 0 });
  const malformed = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  available = false;
  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const failed = method === 'GET' ? await fetch(url) : await send(method, method === 'DELETE' ? { ids: [1] } : input, method === 'PUT' ? '/1' : '');
    assert.equal(failed.status, 500);
    assert.match((await failed.json()).error, /Vui lòng thử lại/);
  }
});
