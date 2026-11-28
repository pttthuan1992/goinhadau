import express from 'express';
import { createHealthRoutes } from './routes/health.js';
import { createServicePackageRoutes } from './routes/servicePackages.js';
import { createEmployeeRoutes } from './routes/employees.js';
import { createCustomerRoutes } from './routes/customers.js';
import { createExpenseRoutes } from './routes/expenses.js';
import { createInvoiceRoutes } from './routes/invoices.js';
import { createAuthRoutes, requireAuthentication } from './auth.js';
import { createPublicBookingRoutes, createBookingRoutes } from './routes/bookingRequests.js';

export function createApp(database, authenticate) {
  const sessionAuthentication = requireAuthentication(database);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', createHealthRoutes(database));
  app.use('/api/auth', createAuthRoutes(database, sessionAuthentication));
  app.use('/api/booking-requests', createPublicBookingRoutes(database));
  app.use('/api', authenticate ?? sessionAuthentication);
  app.use('/api/booking-requests', createBookingRoutes(database));
  app.use('/api/service-packages', createServicePackageRoutes(database));
  app.use('/api/employees', createEmployeeRoutes(database));
  app.use('/api/customers', createCustomerRoutes(database));
  app.use('/api/expenses', createExpenseRoutes(database));
  app.use('/api/invoices', createInvoiceRoutes(database));

  app.use((_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  app.use((error, _request, response, _next) => {
    console.error('API request failed:', error.type || error.code || error.message);
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Dữ liệu JSON không hợp lệ.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ error: 'Dữ liệu gửi lên quá lớn.' });
    }
    response.status(500).json({ error: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
  });

  return app;
}
