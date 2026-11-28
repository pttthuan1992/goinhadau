import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from './app.js';
import { initializeBookingRequests } from './database.js';

async function serve(context, database, authenticate) {
  const server = createApp(database, authenticate).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/booking-requests`;
  return (path = '', method = 'GET', body) => fetch(base + path, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
}

const booking = {
  request_id: '01234567-89ab-4def-8123-456789abcdef',
  name: ' Synthetic customer ',
  phone: '0380000000',
};

test('booking schema is additive and keeps requests separate from customers', async () => {
  const statements = [];
  await initializeBookingRequests({ execute: async (sql) => { statements.push(sql); } });
  assert.equal(statements.length, 1);
  assert.match(statements[0], /CREATE TABLE IF NOT EXISTS booking_requests/);
  assert.match(statements[0], /request_id CHAR\(36\)[^\n]*UNIQUE/);
  assert.match(statements[0], /is_read BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.ok(!/DROP|ALTER|DELETE|customers/.test(statements[0]));
});

test('public bookings persist once; staff lists and acknowledges only displayed requests for everyone', async (context) => {
  const rows = [];
  let injectNewBooking = false;
  const database = {
    async execute(sql, params = []) {
      if (sql.startsWith('INSERT')) {
        if (rows.some((row) => row.request_id === params[0])) {
          throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
        }
        rows.push({ id: rows.length + 1, request_id: params[0], name: params[1], phone: params[2], created_at: `${params[3].replace(' ', 'T')}Z`, is_read: 0 });
        return [{ insertId: rows.length }];
      }
      if (sql.startsWith('SELECT name')) {
        return [rows.filter((row) => row.request_id === params[0]).map(({ name, phone }) => ({ name, phone }))];
      }
      if (sql.includes('SELECT EXISTS')) return [[{ has_unread: String(Number(rows.some((row) => !row.is_read))) }]];
      if (sql.startsWith('UPDATE')) {
        if (injectNewBooking) {
          rows.push({ ...rows[0], id: 2, request_id: 'new-arrival', is_read: 0 });
          injectNewBooking = false;
        }
        for (const row of rows) if (params.includes(row.id)) row.is_read = 1;
        return [{ affectedRows: params.length }];
      }
      assert.match(sql, /FROM booking_requests ORDER BY created_at DESC, id DESC/);
      return [[...rows].reverse().map(({ request_id, ...row }) => row)];
    },
  };
  const send = await serve(context, database, (_request, _response, next) => next());
  const saved = await send('', 'POST', booking);
  assert.equal(saved.status, 201);
  assert.deepEqual(await saved.json(), { submitted: true });
  assert.equal((await send('', 'POST', booking)).status, 201);
  assert.equal(rows.length, 1);
  assert.equal((await send('', 'POST', { ...booking, name: 'Different name' })).status, 409);
  assert.deepEqual(await (await send('/unread')).json(), { has_unread: true });
  const listed = await (await send()).json();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, booking.name.trim());
  assert.equal(listed[0].is_read, false);
  assert.match(listed[0].created_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.equal(listed[0].request_id, undefined);
  injectNewBooking = true;
  assert.deepEqual(await (await send('/read', 'POST', { ids: [1, 1] })).json(), { has_unread: true });
  assert.equal(rows[1].is_read, 0);
  assert.deepEqual(await (await send('/read', 'POST', { ids: [2] })).json(), { has_unread: false });
  assert.deepEqual(await (await send('/unread')).json(), { has_unread: false });
  assert.equal((await (await send()).json()).length, 2);
  const anotherStaff = await serve(context, database, (_request, _response, next) => next());
  assert.deepEqual(await (await anotherStaff('/unread')).json(), { has_unread: false });
});

test('only submission is public; customer information and read updates require authentication', async (context) => {
  let inserts = 0;
  const send = await serve(context, {
    execute: async (sql) => {
      assert.ok(sql.startsWith('INSERT INTO booking_requests'));
      inserts++;
      return [{ insertId: 1 }];
    },
  });
  assert.equal((await send('', 'POST', booking)).status, 201);
  for (const path of ['', '/unread']) {
    const response = await send(path);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'Vui lòng đăng nhập.' });
  }
  assert.equal((await send('/read', 'POST', { ids: [1] })).status, 401);
  assert.equal(inserts, 1);
});

test('booking input validation, read validation, throttling, and database failures are explicit', async (context) => {
  let calls = 0;
  const database = { execute: async () => { calls++; return [{ insertId: 1 }]; } };
  const send = await serve(context, database, (_request, _response, next) => next());
  for (const body of [
    { ...booking, name: ' ' }, { ...booking, name: 'a'.repeat(256) },
    { ...booking, phone: 'invalid' }, { ...booking, phone: '0380000000\n' }, { ...booking, request_id: 'invalid' },
  ]) assert.equal((await send('', 'POST', body)).status, 400);
  assert.equal(calls, 0);
  const limited = await send('', 'POST', booking);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  for (const ids of [null, [0], ['1'], [-1], [1.5], [4294967296]]) {
    assert.equal((await send('/read', 'POST', { ids })).status, 400);
  }
  assert.equal(calls, 0);
  const failing = await serve(context, {
    execute: async () => { throw new Error('Synthetic booking database failure'); },
  }, (_request, _response, next) => next());
  for (const [path, method, body] of [
    ['', 'POST', booking], ['', 'GET'], ['/unread', 'GET'], ['/read', 'POST', { ids: [1] }],
  ]) {
    const response = await failing(path, method, body);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
  }
});
