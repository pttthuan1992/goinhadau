import { Router } from 'express';

export function createHealthRoutes(database) {
  const router = Router();

  router.get('/health', async (_request, response) => {
    try {
      await database.execute('SELECT 1');
      response.json({ status: 'ok', database: 'connected' });
    } catch (error) {
      console.error('Database health check failed:', error);
      response.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  return router;
}
