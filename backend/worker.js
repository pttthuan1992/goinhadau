import workerFetch from './workerFetch.js';
import { createTiDBDatabase } from './tidbDatabase.js';

export default {
  ...workerFetch,

  async scheduled(controller, env) {
    const conn = await createTiDBDatabase(env).getConnection();
    await conn.beginTransaction(); // consistent snapshot across tables
    const data = {};
    try {
      for (const t of ['login_users', 'customers', 'employees', 'service_packages', 'expenses', 'invoices', 'invoice_items']) {
        [data[t]] = await conn.execute(`SELECT * FROM ${t}`);
      }
    } finally { await conn.rollback(); }
    const gz = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'));
    await env.BACKUPS.put(`backup-${new Date().toISOString()}.json.gz`, await new Response(gz).arrayBuffer());

    const { objects } = await env.BACKUPS.list({ prefix: 'backup-' });
    const old = objects.map((o) => o.key).sort().slice(0, -30);
    if (old.length) await env.BACKUPS.delete(old);
  },
};
