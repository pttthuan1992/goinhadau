import { Router } from 'express';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;

function packageInput(body) {
  if (!body || typeof body.name !== 'string' || typeof body.notes !== 'string') return null;
  const name = body.name.trim();
  const notes = body.notes.trim();
  if (!name || [...name].length > 255 || [...notes].length > 2000 ||
      !Number.isSafeInteger(body.price) || body.price < 0 || body.price > 999999999999) return null;
  const employee_discount = body.employee_discount === undefined ? 0 : body.employee_discount;
  if (!Number.isInteger(employee_discount) || employee_discount < 0 || employee_discount > 100) return null;
  return { name, price: body.price, employee_discount, notes };
}

export function createServicePackageRoutes(database) {
  const router = Router();

  router.get('/', async (_request, response) => {
    const [rows] = await database.execute('SELECT id, name, price, employee_discount, notes FROM service_packages ORDER BY id DESC');
    response.json(rows.map((row) => ({ ...row, price: Number(row.price), employee_discount: Number(row.employee_discount) })));
  });

  router.post('/', async (request, response) => {
    const value = packageInput(request.body);
    if (!value) return response.status(400).json({ error: 'Tên gói và ghi chú phải hợp lệ; giá phải là số nguyên từ 0 đến 999999999999 đồng; chiết khấu phải là số nguyên từ 0 đến 100%.' });
    const [result] = await database.execute(
      'INSERT INTO service_packages (name, price, employee_discount, notes) VALUES (?, ?, ?, ?)',
      [value.name, value.price, value.employee_discount, value.notes],
    );
    response.status(201).json({ id: result.insertId, ...value });
  });

  router.put('/:id', async (request, response) => {
    const id = /^[1-9]\d*$/.test(request.params.id) ? Number(request.params.id) : NaN;
    const value = packageInput(request.body);
    if (!validId(id) || !value) return response.status(400).json({ error: 'Mã gói, tên gói, giá, chiết khấu hoặc ghi chú không hợp lệ.' });
    const [result] = await database.execute(
      'UPDATE service_packages SET name = ?, price = ?, employee_discount = ?, notes = ? WHERE id = ?',
      [value.name, value.price, value.employee_discount, value.notes, id],
    );
    if (!result.affectedRows) return response.status(404).json({ error: 'Gói dịch vụ không còn tồn tại. Vui lòng tải lại danh sách.' });
    response.json({ id, ...value });
  });

  router.delete('/', async (request, response) => {
    const ids = request.body?.ids;
    if (!Array.isArray(ids) || !ids.length || !ids.every(validId)) {
      return response.status(400).json({ error: 'Vui lòng chọn ít nhất một gói dịch vụ hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids)];
    const [result] = await database.execute(
      `DELETE FROM service_packages WHERE id IN (${uniqueIds.map(() => '?').join(', ')})`,
      uniqueIds,
    );
    response.json({ deletedCount: result.affectedRows });
  });

  return router;
}
