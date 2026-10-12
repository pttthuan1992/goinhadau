import { Router } from 'express';
import { isBirthDate, normalizeLocalDateTime } from '../date.js';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;

function customerInput(body) {
  if (!body || typeof body.name !== 'string') return null;
  const name = body.name.trim();
  const phone = body.phone ?? '';
  const birth_date = body.birth_date === '' ? null : body.birth_date ?? null;
  let registration_date = body.registration_date === '' ? null : body.registration_date ?? null;
  if (!name || [...name].length > 255 || typeof phone !== 'string' || [...phone.trim()].length > 32) return null;
  if (birth_date !== null && !isBirthDate(birth_date)) return null;
  if (registration_date !== null) {
    registration_date = normalizeLocalDateTime(registration_date);
    if (registration_date === null) return null;
  }
  return { name, phone: phone.trim(), birth_date, registration_date };
}

export function createCustomerRoutes(database) {
  const router = Router();

  router.get('/', async (_request, response) => {
    const [rows] = await database.execute(
      "SELECT id, name, phone, DATE_FORMAT(birth_date, '%Y-%m-%d') AS birth_date, DATE_FORMAT(registration_date, '%Y-%m-%dT%H:%i:%s') AS registration_date FROM customers ORDER BY id DESC",
    );
    response.json(rows);
  });

  router.post('/', async (request, response) => {
    const value = customerInput(request.body);
    if (!value) return response.status(400).json({ error: 'Họ tên bắt buộc (tối đa 255 ký tự); số điện thoại tối đa 32 ký tự; ngày sinh phải hợp lệ và không ở tương lai; ngày đăng ký phải là ngày hợp lệ.' });
    const [result] = await database.execute(
      'INSERT INTO customers (name, phone, birth_date, registration_date) VALUES (?, ?, ?, ?)',
      [value.name, value.phone, value.birth_date, value.registration_date?.replace('T', ' ') ?? null],
    );
    response.status(201).json({ id: result.insertId, ...value });
  });

  router.put('/:id', async (request, response) => {
    const id = /^[1-9]\d*$/.test(request.params.id) ? Number(request.params.id) : NaN;
    const value = customerInput(request.body);
    if (!validId(id) || !value) return response.status(400).json({ error: 'Mã khách hàng, họ tên, số điện thoại, ngày sinh hoặc ngày đăng ký không hợp lệ.' });
    const [result] = await database.execute(
      'UPDATE customers SET name = ?, phone = ?, birth_date = ?, registration_date = ? WHERE id = ?',
      [value.name, value.phone, value.birth_date, value.registration_date?.replace('T', ' ') ?? null, id],
    );
    if (!result.affectedRows) return response.status(404).json({ error: 'Khách hàng không còn tồn tại. Vui lòng tải lại danh sách.' });
    response.json({ id, ...value });
  });

  router.delete('/', async (request, response) => {
    const ids = request.body?.ids;
    if (!Array.isArray(ids) || !ids.length || !ids.every(validId)) {
      return response.status(400).json({ error: 'Vui lòng chọn ít nhất một khách hàng hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids)];
    const [result] = await database.execute(
      `DELETE FROM customers WHERE id IN (${uniqueIds.map(() => '?').join(', ')})`,
      uniqueIds,
    );
    response.json({ deletedCount: result.affectedRows });
  });

  return router;
}
