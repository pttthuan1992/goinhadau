import { Router } from 'express';
import { employeeReportRange, normalizeLocalDateTime, revenueReportBuckets } from '../date.js';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;
const categories = ['Chi phí tiệm', 'Trả tip nhân viên', 'khác'];

class ExpenseInputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function expenseInput(body) {
  if (!body || typeof body.name !== 'string') return null;
  const name = body.name.trim();
  const category = body.category ?? categories[0];
  const employee_id = body.employee_id ?? null;
  if (!name || [...name].length > 255 || !categories.includes(category) ||
      (category === categories[1] ? !validId(employee_id) : employee_id !== null) ||
      !Number.isSafeInteger(body.amount) || body.amount < 0 ||
      typeof body.expense_date !== 'string' || body.expense_date.length !== 10 ||
      normalizeLocalDateTime(body.expense_date) === null) return null;
  return { name, category, employee_id, amount: body.amount, expense_date: body.expense_date };
}

export function createExpenseRoutes(database) {
  const router = Router();

  router.get('/report', async (request, response) => {
    const period = request.query.period ?? 'all';
    const custom = request.query.from !== undefined || request.query.to !== undefined;
    const buckets = !custom ? revenueReportBuckets(period) : null;
    const range = buckets
      || employeeReportRange(period, request.query.from, request.query.to);
    if (!range) return response.status(400).json({ error: 'Khoảng thời gian chi phí không hợp lệ; chỉ Tùy chỉnh cho phép chọn khoảng ngày hợp lệ.' });
    const where = !range.start_date ? ''
      : range.before_date ? 'WHERE expense_date >= ? AND expense_date < ?'
        : 'WHERE expense_date >= ? AND expense_date <= ?';
    const params = range.start_date ? [range.start_date, range.before_date || range.end_date] : [];
    const [rows] = await database.execute(`
      SELECT category,
        COALESCE(CONCAT('id:', employee_id), CONCAT('name:', employee_name), 'unassigned') AS employee_key,
        MAX(employee_name) AS employee_name, SUM(amount) AS total_amount
      FROM expenses
      ${where}
      GROUP BY category, employee_key
      ORDER BY category, employee_key
    `, params);
    let points;
    if (buckets) {
      const group = period === 'year' ? "DATE_FORMAT(expense_date, '%Y-%m')"
        : period === '7days' ? "DATE_FORMAT(expense_date, '%Y-%m-%d')"
          : 'CAST(LEAST(4, FLOOR((DAY(expense_date) - 1) / 7) + 1) AS CHAR)';
      const [totals] = await database.execute(`
        SELECT ${group} AS bucket, SUM(amount) AS total_amount
        FROM expenses
        ${where}
        GROUP BY bucket
      `, params);
      const amounts = new Map(totals.map((row) => [String(row.bucket), String(row.total_amount)]));
      points = buckets.keys.map((key) => ({ key, total_amount: amounts.get(key) ?? '0' }));
    }
    response.json({
      ...(points && { points }),
      categories: categories.map((category) => ({
        category,
        total_amount: String(rows.filter((row) => row.category === category)
          .reduce((sum, row) => sum + BigInt(row.total_amount), 0n)),
      })),
      tip_payments: rows.filter((row) => row.category === categories[1]).map((row) => ({
        employee_key: row.employee_key, employee_name: row.employee_name || 'Chưa xác định',
        total_paid: String(row.total_amount),
      })),
    });
  });

  router.get('/', async (_request, response) => {
    const [rows] = await database.execute(
      "SELECT id, name, category, employee_id, employee_name, amount, DATE_FORMAT(expense_date, '%Y-%m-%d') AS expense_date FROM expenses ORDER BY expense_date DESC, id DESC",
    );
    response.json(rows.map((row) => ({ ...row, amount: Number(row.amount) })));
  });

  async function save(request, response) {
    const id = request.params.id === undefined ? null
      : /^[1-9]\d*$/.test(request.params.id) ? Number(request.params.id) : NaN;
    const value = expenseInput(request.body);
    if ((id !== null && !validId(id)) || !value) return response.status(400).json({
      error: 'Loại chi phí bắt buộc (tối đa 255 ký tự); số tiền phải là số nguyên không âm trong giới hạn chính xác; ngày phải hợp lệ. Trả tip nhân viên phải chọn nhân viên; các mục khác không được gắn nhân viên.',
    });
    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      let employee_name = null;
      if (value.employee_id !== null) {
        const [employees] = await connection.execute('SELECT id, name FROM employees WHERE id = ? FOR UPDATE', [value.employee_id]);
        if (!employees.length) throw new ExpenseInputError('Nhân viên không còn tồn tại. Vui lòng tải lại danh sách nhân viên.');
        employee_name = employees[0].name;
      }
      if (id !== null) {
        const [existing] = await connection.execute('SELECT employee_id, employee_name FROM expenses WHERE id = ? FOR UPDATE', [id]);
        if (!existing.length) throw new ExpenseInputError('Chi phí không còn tồn tại. Vui lòng tải lại danh sách.', 404);
        if (value.employee_id !== null && existing[0].employee_id === value.employee_id && existing[0].employee_name) {
          employee_name = existing[0].employee_name;
        }
      }
      const params = [value.name, value.category, value.employee_id, employee_name, value.amount, value.expense_date];
      const [result] = id === null
        ? await connection.execute(
          'INSERT INTO expenses (name, category, employee_id, employee_name, amount, expense_date) VALUES (?, ?, ?, ?, ?, ?)', params,
        )
        : await connection.execute(
          'UPDATE expenses SET name = ?, category = ?, employee_id = ?, employee_name = ?, amount = ?, expense_date = ? WHERE id = ?', [...params, id],
        );
      await connection.commit();
      response.status(id === null ? 201 : 200).json({ id: id ?? result.insertId, ...value, employee_name });
    } catch (error) {
      await connection.rollback();
      if (error instanceof ExpenseInputError) return response.status(error.status).json({ error: error.message });
      throw error;
    } finally {
      connection.release();
    }
  }

  router.post('/', save);
  router.put('/:id', save);

  router.delete('/', async (request, response) => {
    const ids = request.body?.ids;
    if (!Array.isArray(ids) || !ids.length || !ids.every(validId)) {
      return response.status(400).json({ error: 'Vui lòng chọn ít nhất một chi phí hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids)];
    const [result] = await database.execute(
      `DELETE FROM expenses WHERE id IN (${uniqueIds.map(() => '?').join(', ')})`,
      uniqueIds,
    );
    response.json({ deletedCount: result.affectedRows });
  });

  return router;
}
