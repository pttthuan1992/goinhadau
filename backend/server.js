import { createApp } from './app.js';
import { createDatabase, initializeDatabase } from './database.js';

const database = createDatabase();
await initializeDatabase(database);

const server = createApp(database).listen(3000, process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Spa API listening on port 3000');
});

function shutdown() {
  server.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed:', error);
      process.exitCode = 1;
    }
    try {
      await database.end();
    } catch (error) {
      console.error('Database shutdown failed:', error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
