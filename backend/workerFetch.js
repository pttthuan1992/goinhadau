import { AsyncLocalStorage } from 'node:async_hooks';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app.js';
import { createTiDBDatabase } from './tidbDatabase.js';

const databases = new AsyncLocalStorage();
let handler;

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api' && !path.startsWith('/api/')) return env.ASSETS.fetch(request);
    return databases.run(createTiDBDatabase(env), async () => {
      if (!handler) {
        const app = createApp({
          execute: (...args) => databases.getStore().execute(...args),
          getConnection: () => databases.getStore().getConnection(),
        });
        app.set('trust proxy', 1);
        app.listen(8080);
        handler = httpServerHandler({ port: 8080 });
      }
      return handler.fetch(request);
    });
  },
};
