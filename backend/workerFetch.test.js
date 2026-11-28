import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('production Worker serves assets without DB access and shares fetch-only API across request-local databases', async () => {
  const source = await readFile(new URL('./workerFetch.js', import.meta.url), 'utf8');
  const config = JSON.parse(await readFile(new URL('./wrangler.production.json', import.meta.url), 'utf8'));
  assert.equal(config.main, 'workerFetch.js');
  assert.equal(config.keep_vars, true);
  assert.equal(config.triggers, undefined);
  assert.equal(config.r2_buckets, undefined);
  assert.ok(!source.includes('initializeDatabase'));
  let created = 0;
  let databaseCalls = 0;
  let database;
  const worker = runInNewContext(source.replace(/^import .*;\r?$/gm, '').replace('export default', 'globalThis.worker ='), {
    AsyncLocalStorage,
    createTiDBDatabase(env) {
      databaseCalls++;
      return { execute: async () => env.label, getConnection: () => env.label };
    },
    createApp(value) {
      created++;
      database = value;
      return {
        set: (name, value) => { assert.equal(name, 'trust proxy'); assert.equal(value, 1); },
        listen: (port) => { assert.equal(port, 8080); },
      };
    },
    httpServerHandler: () => ({
      async fetch() {
        await new Promise((resolve) => setImmediate(resolve));
        return [await database.execute('SELECT 1'), database.getConnection()];
      },
    }),
    URL,
  });
  const asset = await worker.fetch(new Request('https://goinhadau.com/'), {
    ASSETS: { fetch: async () => 'homepage' },
  });
  assert.equal(asset, 'homepage');
  assert.equal(databaseCalls, 0);
  const responses = await Promise.all(['first', 'second'].map((label) =>
    worker.fetch(new Request('https://goinhadau.com/api/health'), { label })));
  assert.deepEqual(responses, [['first', 'first'], ['second', 'second']]);
  assert.equal(created, 1);
  assert.equal(databaseCalls, 2);
  assert.deepEqual(Object.keys(worker), ['fetch']);
});
