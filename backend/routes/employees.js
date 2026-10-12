import { Router } from 'express';
import { isBirthDate } from '../date.js';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;

function employeeInput(body) {
  if (!body || typeof body.name !== 'string') return null;
  const name = body.name.trim();
  const phone = body.phone ?? '';
  const birth_date = body.birth_date === '' ? null : body.birth_date ?? null;
  const start_date = body.start_date === '' ? null : body.start_date ?? null;
  if (!name || [...name].length > 255 || typeof phone !== 'string' || [...phone.trim()].length > 32 ||
      (birth_date !== null && !isBirthDate(birth_date))) return null;
  if (start_date !== null) {
    if (typeof start_date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(start_date)) return null;
    const date = new Date(`${start_date}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== start_date) return null;
  }
  return { name, phone: phone.trim(), birth_date, start_date };
}

export function createEmployeeRoutes(database) {
  const router = Router();

  router.get('/', async (_request, response) => {
    const [rows] = await database.execute(
      "SELECT id, name, phone, DATE_FORMAT(birth_date, '%Y-%m-%d') AS birth_date, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date FROM employees ORDER BY id DESC",
    );
    response.json(rows);
  });

  router.post('/', async (request, response) => {
    const value = employeeInput(request.body);
    if (!value) return response.status(400).json({ error: 'Họ tên bắt buộc (tối đa 255 ký tự); số điện thoại tối đa 32 ký tự; ngày sinh phải hợp lệ và không ở tương lai; ngày bắt đầu phải là ngày hợp lệ.' });
    const [result] = await database.execute(
      'INSERT INTO employees (name, phone, birth_date, start_date) VALUES (?, ?, ?, ?)',
      [value.name, value.phone, value.birth_date, value.start_date],
    );
    response.status(201).json({ id: result.insertId, ...value });
  });

  router.put('/:id', async (request, response) => {
    const id = /^[1-9]\d*$/.test(request.params.id) ? Number(request.params.id) : NaN;
    const value = employeeInput(request.body);
    if (!validId(id) || !value) return response.status(400).json({ error: 'Mã nhân viên, họ tên, số điện thoại, ngày sinh hoặc ngày bắt đầu không hợp lệ.' });
    const [result] = await database.execute(
      'UPDATE employees SET name = ?, phone = ?, birth_date = ?, start_date = ? WHERE id = ?',
      [value.name, value.phone, value.birth_date, value.start_date, id],
    );
    if (!result.affectedRows) return response.status(404).json({ error: 'Nhân viên không còn tồn tại. Vui lòng tải lại danh sách.' });
    response.json({ id, ...value });
  });

  router.delete('/', async (request, response) => {
    const ids = request.body?.ids;
    if (!Array.isArray(ids) || !ids.length || !ids.every(validId)) {
      return response.status(400).json({ error: 'Vui lòng chọn ít nhất một nhân viên hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids)];
    const [result] = await database.execute(
      `DELETE FROM employees WHERE id IN (${uniqueIds.map(() => '?').join(', ')})`,
      uniqueIds,
    );
    response.json({ deletedCount: result.affectedRows });
  });

  return router;
}
