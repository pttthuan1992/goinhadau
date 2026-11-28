import { Router } from 'express';
import { employeeReportRange, invoiceQueryRange, normalizeLocalDateTime, revenueReportBuckets } from '../date.js';

const validId = (id) => Number.isInteger(id) && id > 0 && id <= 4294967295;
const parseId = (value) => /^[1-9]\d*$/.test(value) ? Number(value) : NaN;
const activeOnly = (where, alias = '') => `${where ? `${where} AND` : 'WHERE'} ${alias}cancelled_at IS NULL`;
const maxMoney = BigInt(Number.MAX_SAFE_INTEGER);

class InvoiceInputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function validInput(body) {
  if (!body || typeof body.request_id !== 'string' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.request_id) ||
      !validId(body.customer_id) || !validId(body.employee_id) ||
      normalizeLocalDateTime(body.date) === null) return false;
  if (!Number.isSafeInteger(body.total_received) || body.total_received < 0) return false;
  return Array.isArray(body.items) && body.items.length > 0 && body.items.every((item) =>
    item && validId(item.product_id) && Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
    Number.isInteger(item.price) && item.price >= 0 && item.price <= 999999999999 &&
    Number.isInteger(item.employee_discount) && item.employee_discount >= 0 && item.employee_discount <= 100);
}

async function readInvoice(database, id) {
  const [rows] = await database.execute(`
    SELECT i.id, DATE_FORMAT(i.invoice_date, '%Y-%m-%dT%H:%i:%s') AS date,
      i.customer_id, i.customer_name, customer.phone AS customer_phone, i.employee_id, i.employee_name,
      i.total_amount, i.employee_discount_amount, i.tip, i.total_received,
      DATE_FORMAT(i.cancelled_at, '%Y-%m-%dT%H:%i:%s') AS cancelled_at,
      item.id AS item_id, item.line_number, item.product_id, item.product_name,
      item.price, item.quantity, item.amount, item.employee_discount,
      item.employee_discount_amount AS item_employee_discount_amount
    FROM invoices i
    LEFT JOIN customers customer ON customer.id = i.customer_id
    LEFT JOIN invoice_items item ON item.invoice_id = i.id
    WHERE i.id = ?
    ORDER BY item.line_number
  `,
    [id],
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: row.id, date: row.date,
    customer: { id: row.customer_id, name: row.customer_name, phone: row.customer_phone ?? '' },
    employee: { id: row.employee_id, name: row.employee_name },
    total_amount: Number(row.total_amount),
    tip: Number(row.tip),
    total_received: Number(row.total_received),
    employee_discount_amount: Number(row.employee_discount_amount),
    cancelled_at: row.cancelled_at,
    items: rows.filter((item) => item.item_id !== null).map((item) => ({
      id: item.item_id, line_number: item.line_number,
      product_id: item.product_id, product_name: item.product_name,
      price: Number(item.price), quantity: Number(item.quantity), amount: Number(item.amount),
      employee_discount: Number(item.employee_discount),
      employee_discount_amount: Number(item.item_employee_discount_amount),
    })),
  };
}

async function replay(database, requestId) {
  const [rows] = await database.execute('SELECT id FROM invoices WHERE request_id = ?', [requestId]);
  if (!rows.length) return null;
  const invoice = await readInvoice(database, rows[0].id);
  if (!invoice) throw new Error('Stored invoice could not be read');
  return { ...invoice, replayed: true };
}

export function createInvoiceRoutes(database) {
  const router = Router();

  router.get('/revenue-report', async (request, response) => {
    const period = request.query.period ?? 'year';
    const excludeTip = request.query.exclude_tip ?? 'true';
    const buckets = revenueReportBuckets(period);
    if (!buckets || !['true', 'false'].includes(excludeTip)) {
      return response.status(400).json({ error: 'Khoảng thời gian hoặc tùy chọn Trừ tip không hợp lệ.' });
    }
    const group = period === 'year' ? "DATE_FORMAT(invoice_date, '%Y-%m')"
      : period === '7days' ? "DATE_FORMAT(invoice_date, '%Y-%m-%d')"
        : 'CAST(LEAST(4, FLOOR((DAY(invoice_date) - 1) / 7) + 1) AS CHAR)';
    const [rows] = await database.execute(`
      SELECT ${group} AS bucket, SUM(${excludeTip === 'true' ? 'total_amount' : 'total_received'}) AS revenue,
        SUM(total_received) AS total_received, SUM(employee_discount_amount) AS employee_discount_amount
      FROM invoices
      WHERE invoice_date >= ? AND invoice_date < ? AND cancelled_at IS NULL
      GROUP BY bucket
    `, [buckets.start_date, buckets.before_date]);
    const totals = new Map(rows.map((row) => [String(row.bucket), row]));
    const points = buckets.keys.map((key) => ({
      key, label: period === 'month' ? `Tuần ${key}` : key.split('-').reverse().join('/'),
      revenue: String(totals.get(key)?.revenue ?? '0'),
      total_received: String(totals.get(key)?.total_received ?? '0'),
      employee_discount_amount: String(totals.get(key)?.employee_discount_amount ?? '0'),
    }));
    response.json({
      period, exclude_tip: excludeTip === 'true', points,
      ...(period === 'year' ? { months: [...points].reverse().map((point) => ({ month: point.key, revenue: point.revenue })) } : {}),
    });
  });

  router.get('/customer-report', async (request, response) => {
    const range = employeeReportRange(request.query.period ?? 'all', request.query.from, request.query.to);
    if (!range) return response.status(400).json({ error: 'Khoảng thời gian khách hàng không hợp lệ; chỉ Tùy chỉnh cho phép chọn khoảng ngày hợp lệ.' });
    const where = !range.start_date ? ''
      : range.before_date ? 'WHERE invoice_date >= ? AND invoice_date < ?'
        : 'WHERE invoice_date >= ? AND invoice_date <= ?';
    const params = !range.start_date ? []
      : [range.start_date, range.before_date || `${range.end_date} 23:59:59`];
    const [rows] = await database.execute(`
      WITH totals AS (
        SELECT COALESCE(CONCAT('id:', customer_id), CONCAT('name:', customer_name)) AS customer_key,
          MAX(customer_name) AS customer_name, COUNT(*) AS bill_count,
          SUM(total_received) AS total_paid
        FROM invoices
        ${activeOnly(where)}
        GROUP BY customer_key
      ), ranked AS (
        SELECT *, ROW_NUMBER() OVER (ORDER BY bill_count DESC, customer_key ASC) AS bill_rank,
          ROW_NUMBER() OVER (ORDER BY total_paid DESC, customer_key ASC) AS paid_rank
        FROM totals
      )
      SELECT customer_key, customer_name, CAST(bill_count AS CHAR) AS bill_count,
        total_paid, bill_rank, paid_rank
      FROM ranked WHERE bill_rank <= 5 OR paid_rank <= 5
    `, params);
    const customers = rows.map((row) => ({
      customer_key: row.customer_key, customer_name: row.customer_name,
      bill_count: String(row.bill_count), total_paid: String(row.total_paid),
    }));
    const ranked = (field) => rows.map((row, index) => ({ rank: Number(row[field]), customer: customers[index] }))
      .filter((row) => row.rank <= 5).sort((a, b) => a.rank - b.rank).map((row) => row.customer);
    response.json({
      top_by_bills: ranked('bill_rank'), top_by_spending: ranked('paid_rank'),
      start_date: range.start_date, end_date: range.end_date,
    });
  });

  router.get('/employee-report', async (request, response) => {
    const range = employeeReportRange(request.query.period ?? 'all', request.query.from, request.query.to);
    if (!range) return response.status(400).json({ error: 'Khoảng thời gian nhân viên không hợp lệ; chỉ Tùy chỉnh cho phép chọn khoảng ngày hợp lệ.' });
    const where = !range.start_date ? ''
      : range.before_date ? 'WHERE invoice_date >= ? AND invoice_date < ?'
        : 'WHERE invoice_date >= ? AND invoice_date <= ?';
    const params = !range.start_date ? []
      : [range.start_date, range.before_date || `${range.end_date} 23:59:59`];
    const [rows] = await database.execute(`
      SELECT COALESCE(CONCAT('id:', employee_id), CONCAT('name:', employee_name)) AS employee_key,
        MAX(employee_name) AS employee_name, CAST(COUNT(*) AS CHAR) AS bill_count,
        SUM(tip) AS total_tip,
        SUM(employee_discount_amount) AS total_discount,
        SUM(tip) + SUM(employee_discount_amount) AS total_income
      FROM invoices
      ${activeOnly(where)}
      GROUP BY employee_key
      ORDER BY employee_name, employee_key
    `, params);
    response.json({
      employees: rows.map((row) => ({
        ...row, bill_count: String(row.bill_count), total_tip: String(row.total_tip),
        total_discount: String(row.total_discount),
        total_income: String(row.total_income),
      })),
      start_date: range.start_date, end_date: range.end_date,
    });
  });

  router.get('/top-products', async (request, response) => {
    const range = invoiceQueryRange(request.query.period ?? 'all', request.query.from, request.query.to);
    if (!range) return response.status(400).json({ error: 'Khoảng thời gian hóa đơn không hợp lệ.' });
    const where = !range.start_date ? ''
      : range.before_date ? 'WHERE i.invoice_date >= ? AND i.invoice_date < ?'
        : 'WHERE i.invoice_date >= ? AND i.invoice_date <= ?';
    const params = !range.start_date ? []
      : [range.start_date, range.before_date || `${range.end_date} 23:59:59`];
    const [products] = await database.execute(`
      SELECT COALESCE(CONCAT('id:', item.product_id), CONCAT('name:', item.product_name)) AS product_key,
        MAX(item.product_name) AS product_name, SUM(item.quantity) AS quantity
      FROM invoice_items item
      JOIN invoices i ON i.id = item.invoice_id
      ${activeOnly(where, 'i.')}
      GROUP BY product_key
      ORDER BY quantity DESC, product_key ASC
      LIMIT 3
    `, params);
    response.json(products.map((product) => ({ ...product, quantity: String(product.quantity) })));
  });

  router.get('/', async (request, response) => {
    const range = invoiceQueryRange(request.query.period ?? 'all', request.query.from, request.query.to);
    if (!range) return response.status(400).json({ error: 'Khoảng thời gian hóa đơn không hợp lệ.' });
    const where = !range.start_date ? ''
      : range.before_date ? 'WHERE i.invoice_date >= ? AND i.invoice_date < ?'
        : 'WHERE i.invoice_date >= ? AND i.invoice_date <= ?';
    const params = !range.start_date ? []
      : [range.start_date, range.before_date || `${range.end_date} 23:59:59`];
    const [rows] = await database.execute(`
      SELECT i.id, DATE_FORMAT(i.invoice_date, '%Y-%m-%dT%H:%i:%s') AS date,
        i.customer_name, customer.phone AS customer_phone, i.employee_name, i.total_amount, i.total_received,
        DATE_FORMAT(i.cancelled_at, '%Y-%m-%dT%H:%i:%s') AS cancelled_at,
        item.id AS item_id, item.product_name, item.quantity
      FROM invoices i
      LEFT JOIN customers customer ON customer.id = i.customer_id
      LEFT JOIN invoice_items item ON item.invoice_id = i.id
      ${where}
      ORDER BY i.invoice_date DESC, i.id DESC, item.line_number
    `, params);
    const invoices = new Map();
    for (const row of rows) {
      if (!invoices.has(row.id)) {
        invoices.set(row.id, {
          id: row.id, date: row.date, customer_name: row.customer_name, customer_phone: row.customer_phone ?? '',
          employee_name: row.employee_name, total_amount: Number(row.total_amount), total_received: Number(row.total_received),
          cancelled_at: row.cancelled_at, items: [],
        });
      }
      if (row.item_id !== null) {
        invoices.get(row.id).items.push({
          id: row.item_id, product_name: row.product_name, quantity: Number(row.quantity),
        });
      }
    }
    response.json({
      invoices: [...invoices.values()], start_date: range.start_date,
      end_date: range.end_date,
    });
  });

  router.get('/:id', async (request, response) => {
    const id = parseId(request.params.id);
    if (!validId(id)) return response.status(400).json({ error: 'Mã hóa đơn không hợp lệ.' });
    const invoice = await readInvoice(database, id);
    if (!invoice) return response.status(404).json({ error: 'Hóa đơn không tồn tại.' });
    response.json(invoice);
  });

  router.post('/:id/cancel', async (request, response) => {
    const id = parseId(request.params.id);
    const date = normalizeLocalDateTime(request.body?.date);
    if (!validId(id) || date === null) return response.status(400).json({ error: 'Mã hóa đơn hoặc thời gian hủy không hợp lệ.' });
    await database.execute('UPDATE invoices SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL', [date.replace('T', ' '), id]);
    const invoice = await readInvoice(database, id);
    if (!invoice) return response.status(404).json({ error: 'Hóa đơn không tồn tại.' });
    response.json(invoice);
  });

  router.post('/', async (request, response) => {
    const body = request.body;
    if (!validInput(body)) return response.status(400).json({
      error: 'Chọn khách hàng, nhân viên và ít nhất một sản phẩm; số lượng phải là số nguyên lớn hơn 0; Tổng Thu phải là số nguyên không âm; ngày giờ và giá sản phẩm phải hợp lệ.',
    });
    const previous = await replay(database, body.request_id);
    if (previous) return response.json(previous);

    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      const [customers] = await connection.execute('SELECT id, name FROM customers WHERE id = ? FOR UPDATE', [body.customer_id]);
      if (!customers.length) throw new InvoiceInputError('Khách hàng không còn tồn tại. Vui lòng tải lại danh mục.');
      const [employees] = await connection.execute('SELECT id, name FROM employees WHERE id = ? FOR UPDATE', [body.employee_id]);
      if (!employees.length) throw new InvoiceInputError('Nhân viên không còn tồn tại. Vui lòng tải lại danh mục.');
      const productIds = [...new Set(body.items.map((item) => item.product_id))].sort((a, b) => a - b);
      const [products] = await connection.execute(
        `SELECT id, name, price, employee_discount FROM service_packages WHERE id IN (${productIds.map(() => '?').join(', ')}) ORDER BY id FOR UPDATE`,
        productIds,
      );
      const catalog = new Map(products.map((product) => [product.id, product]));
      let total = 0n;
      let commission = 0n;
      const items = body.items.map((item, index) => {
        const product = catalog.get(item.product_id);
        if (!product) throw new InvoiceInputError(`Sản phẩm dòng ${index + 1} không còn tồn tại. Vui lòng tải lại danh mục.`);
        const price = Number(product.price);
        const percent = Number(product.employee_discount);
        if (price !== item.price || percent !== item.employee_discount) {
          throw new InvoiceInputError(`Giá hoặc chiết khấu sản phẩm dòng ${index + 1} đã thay đổi. Vui lòng tải lại danh mục và kiểm tra tổng tiền.`, 409);
        }
        const amount = BigInt(price) * BigInt(item.quantity);
        const discount = (amount * BigInt(percent) + 50n) / 100n;
        total += amount;
        commission += discount;
        if (amount > maxMoney || total > maxMoney) throw new InvoiceInputError('Tổng tiền vượt giới hạn tính toán chính xác (9.007.199.254.740.991 đồng).');
        return {
          line_number: index + 1, product_id: product.id, product_name: product.name,
          price, quantity: item.quantity, amount: Number(amount), employee_discount: percent,
          employee_discount_amount: Number(discount),
        };
      });
      const tip = BigInt(body.total_received) - total;
      if (tip < 0n) {
        throw new InvoiceInputError('Tổng Thu phải lớn hơn hoặc bằng Tổng thành tiền.');
      }
      const [insert] = await connection.execute(
        'INSERT INTO invoices (request_id, invoice_date, customer_id, customer_name, employee_id, employee_name, total_amount, employee_discount_amount, tip, total_received) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [body.request_id, normalizeLocalDateTime(body.date).replace('T', ' '), customers[0].id, customers[0].name, employees[0].id, employees[0].name, Number(total), Number(commission), Number(tip), body.total_received],
      );
      await connection.execute(
        `INSERT INTO invoice_items (invoice_id, line_number, product_id, product_name, price, quantity, amount, employee_discount, employee_discount_amount) VALUES ${items.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
        items.flatMap((item) => [
          insert.insertId, item.line_number, item.product_id, item.product_name, item.price,
          item.quantity, item.amount, item.employee_discount, item.employee_discount_amount,
        ]),
      );
      await connection.commit();
      response.status(201).json(await readInvoice(connection, insert.insertId));
    } catch (error) {
      await connection.rollback();
      if (error instanceof InvoiceInputError) return response.status(error.status).json({ error: error.message });
      if (error.code === 'ER_DUP_ENTRY') {
        const previous = await replay(connection, body.request_id);
        if (previous) return response.json(previous);
      }
      throw error;
    } finally {
      connection.release();
    }
  });

  return router;
}
