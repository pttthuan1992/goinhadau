import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTiDBDatabase } from './tidbDatabase.js';

test('TiDB HTTP adapter preserves decimals, write metadata, transaction sessions and duplicate errors', async (context) => {
  const original = globalThis.fetch;
  context.after(() => { globalThis.fetch = original; });
  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const query = JSON.parse(options.body).query;
    requests.push({ query, session: options.headers['TiDB-Session'] });
    if (query === 'DUPLICATE') return Response.json({ message: 'Duplicate entry', code: '1062' }, { status: 400 });
    const result = query.startsWith('SELECT')
      ? { types: [{ name: 'amount', type: 'DECIMAL' }], rows: [['9007199254740991']] }
      : { types: [], rows: [], rowsAffected: 1, sLastInsertID: '7' };
    return Response.json(result, { headers: { 'TiDB-Session': 'test-session' } });
  };
  const database = createTiDBDatabase({
    TIDB_HOST: 'example.test', TIDB_USERNAME: 'synthetic',
    TIDB_PASSWORD: 'synthetic', TIDB_DATABASE: 'synthetic',
  });
  assert.deepEqual(await database.execute('SELECT ? AS amount', ['9007199254740991']),
    [[{ amount: '9007199254740991' }]]);
  assert.deepEqual(await database.execute('INSERT INTO synthetic VALUES (?)', ["a'b"]),
    [{ insertId: 7, affectedRows: 1 }]);
  assert.match(requests.at(-1).query, /a\\'b/);
  const connection = await database.getConnection();
  await connection.beginTransaction();
  assert.throws(() => connection.release(), /unfinished transaction/);
  await connection.execute('INSERT INTO synthetic VALUES (1)');
  assert.equal(requests.at(-1).session, 'test-session');
  await connection.commit();
  assert.equal(requests.at(-1).query, 'COMMIT');
  await connection.execute('SELECT 1');
  await connection.beginTransaction();
  await connection.rollback();
  assert.equal(requests.at(-1).query, 'ROLLBACK');
  connection.release();
  await assert.rejects(database.execute('DUPLICATE'), { code: 'ER_DUP_ENTRY' });
  assert.throws(() => createTiDBDatabase({}), /Missing required binding/);
});
