import { Router } from 'express';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;

async function unreadStatus(database) {
  const [rows] = await database.execute(
    'SELECT EXISTS(SELECT 1 FROM booking_requests WHERE is_read = FALSE) AS has_unread',
  );
  return { has_unread: Boolean(Number(rows[0].has_unread)) };
}

export function createPublicBookingRoutes(database) {
  const router = Router();
  // ponytail: per-instance throttling; use a shared limiter if public booking traffic grows.
  const attempts = new Map();
  router.post('/', async (request, response) => {
    response.set('Cache-Control', 'no-store');
    const now = Date.now();
    for (const [ip, value] of attempts) if (value.until <= now) attempts.delete(ip);
    const limit = attempts.get(request.ip) || { count: 0, until: now + 15 * 60 * 1000 };
    if (limit.count >= 5 || (!attempts.has(request.ip) && attempts.size >= 1000)) {
      response.set('Retry-After', String(Math.ceil((limit.until - now) / 1000)));
      return response.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút hoặc gọi trực tiếp cho tiệm.' });
    }
    limit.count++;
    attempts.set(request.ip, limit);

    const { name, phone, request_id } = request.body || {};
    if (typeof name !== 'string' || !name.trim() || [...name.trim()].length > 255 ||
        typeof phone !== 'string' || phone !== phone.trim() || !/^(?:0[35789][0-9]{8}|\+84[35789][0-9]{8})$/.test(phone) ||
        typeof request_id !== 'string' || request_id.length !== 36 || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(request_id)) {
      return response.status(400).json({ error: 'Vui lòng nhập họ tên (tối đa 255 ký tự), số di động Việt Nam hợp lệ và mã yêu cầu hợp lệ.' });
    }
    try {
      await database.execute(
        'INSERT INTO booking_requests (request_id, name, phone, created_at) VALUES (?, ?, ?, ?)',
        [request_id, name.trim(), phone, new Date().toISOString().slice(0, 19).replace('T', ' ')],
      );
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const [existing] = await database.execute(
        'SELECT name, phone FROM booking_requests WHERE request_id = ?', [request_id],
      );
      if (!existing.length || existing[0].name !== name.trim() || existing[0].phone !== phone) {
        return response.status(409).json({ error: 'Yêu cầu đã được gửi với thông tin khác. Vui lòng đóng rồi mở lại biểu mẫu.' });
      }
    }
    response.status(201).json({ submitted: true });
  });
  return router;
}

export function createBookingRoutes(database) {
  const router = Router();
  router.get('/unread', async (_request, response) => {
    response.json(await unreadStatus(database));
  });
  router.get('/', async (_request, response) => {
    const [rows] = await database.execute(`
      SELECT id, name, phone, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at, is_read
      FROM booking_requests ORDER BY created_at DESC, id DESC
    `);
    response.json(rows.map((row) => ({ ...row, is_read: Boolean(Number(row.is_read)) })));
  });
  router.post('/read', async (request, response) => {
    const ids = request.body?.ids;
    if (!Array.isArray(ids) || !ids.every(validId)) {
      return response.status(400).json({ error: 'Danh sách thông tin đã xem không hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length) {
      await database.execute(
        `UPDATE booking_requests SET is_read = TRUE WHERE id IN (${uniqueIds.map(() => '?').join(', ')})`,
        uniqueIds,
      );
    }
    response.json(await unreadStatus(database));
  });
  return router;
}
