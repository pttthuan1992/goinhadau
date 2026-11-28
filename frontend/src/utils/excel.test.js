import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloadWorkbook, expenseWorkbook, invoiceWorkbook } from './excel.js';
import { filterInvoices } from './invoiceReport.js';

const invoice = {
  id: 1, date: '2024-02-29T23:15:42', customer_name: 'Đặng Ánh', employee_name: 'Nguyễn Mai',
  total_amount: 100000, total_received: 125000, cancelled_at: null,
  items: [{ id: 1, product_name: 'Gội đầu', quantity: 2 }, { id: 2, product_name: 'Massage', quantity: 1 }],
};
const expense = {
  id: 1, name: 'Tiền thuê', category: 'Chi phí tiệm', employee_name: null,
  amount: 3000000, expense_date: '2024-02-29',
};
const values = (row) => row.map((cell) => cell.value);

test('invoice export includes every filtered row beyond the first page and identifies cancellations', () => {
  const invoices = Array.from({ length: 40 }, (_value, index) => ({
    ...invoice, id: index + 1, customer_name: index < 27 ? invoice.customer_name : 'Khách khác',
    cancelled_at: index === 26 ? '2024-03-01T12:00:00' : null,
  }));
  const filtered = filterInvoices(invoices, 'dang anh');
  const before = structuredClone(filtered);
  const workbook = invoiceWorkbook(filtered);
  assert.equal(workbook.sheet, 'Hóa đơn');
  assert.match(workbook.fileName, /^hoa-don-\d{4}-\d{2}-\d{2}\.xlsx$/);
  assert.equal(workbook.data.length, 28);
  assert.deepEqual(values(workbook.data[0]), ['Ngày', 'Mã đơn', 'Khách hàng', 'Sản phẩm', 'Thành tiền', 'Tổng thu', 'Nhân viên', 'Trạng thái']);
  assert.equal(invoiceWorkbook(filterInvoices(invoices, 'dang anh', ['Other employee'])).data.length, 1);
  assert.deepEqual(workbook.data.slice(1).map((row) => row[1].value), Array.from({ length: 27 }, (_value, index) => 27 - index));
  assert.equal(workbook.data[1][0].type, Date);
  assert.equal(workbook.data[1][0].value.toISOString(), '2024-02-29T00:00:00.000Z');
  assert.equal(workbook.data[1][0].format, 'dd/mm/yyyy');
  assert.equal(workbook.data[1][3].value, 'Gội đầu × 2\nMassage × 1');
  assert.equal(workbook.data[1][3].wrap, true);
  assert.equal(workbook.data[1][4].type, Number);
  assert.equal(workbook.data[1][4].value, 100000);
  assert.equal(workbook.data[1][5].type, Number);
  assert.equal(workbook.data[1][5].value, 125000);
  assert.equal(workbook.data[1][7].value, 'Đã hủy');
  assert.equal(workbook.data[2][7].value, 'Còn hiệu lực');
  const large = invoiceWorkbook([{ ...invoice, total_amount: Number.MAX_SAFE_INTEGER, total_received: Number.MAX_SAFE_INTEGER }]);
  assert.equal(large.data[1][4].value, String(Number.MAX_SAFE_INTEGER));
  assert.equal(large.data[1][5].value, String(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(filtered, before);
});

test('expense export preserves employee snapshots, dates, zero amounts and exact large money', () => {
  const rows = [
    expense,
    { ...expense, id: 2, category: 'Trả tip nhân viên', employee_name: 'Saved employee', amount: 0 },
    { ...expense, id: 3, category: 'Trả tip nhân viên', amount: Number.MAX_SAFE_INTEGER, expense_date: '2024-03-01' },
  ];
  const workbook = expenseWorkbook(rows);
  assert.equal(workbook.sheet, 'Chi phí');
  assert.match(workbook.fileName, /^chi-phi-\d{4}-\d{2}-\d{2}\.xlsx$/);
  assert.deepEqual(values(workbook.data[0]), ['STT', 'Loại chi phí', 'Mục', 'Nhân viên', 'Số tiền', 'Ngày']);
  assert.deepEqual(workbook.data.slice(1).map((row) => row[0].value), [1, 2, 3]);
  assert.equal(workbook.data[1][3].value, 'Chưa xác định');
  assert.equal(workbook.data[1][4].type, String);
  assert.equal(workbook.data[1][4].value, String(Number.MAX_SAFE_INTEGER));
  assert.equal(workbook.data[2][3].value, 'Saved employee');
  assert.equal(workbook.data[2][4].type, Number);
  assert.equal(workbook.data[2][4].value, 0);
  assert.equal(workbook.data[3][3].value, '—');
  for (const [amount, type] of [[999999999999999, Number], [1000000000000000, String]]) {
    assert.equal(expenseWorkbook([{ ...expense, amount }]).data[1][4].type, type);
  }
});

test('exported user text is never a formula and Excel limits fail explicitly without truncation', () => {
  for (const name of ['=SUM(A1:A2)', '+cmd', '-1+1', '@SUM(A1)', '<tag> & "Tiếng Việt"']) {
    const row = expenseWorkbook([{ ...expense, name }]).data[1];
    assert.equal(row[1].value, name);
    assert.equal(row[1].type, String);
    assert.ok(row.every((cell) => cell.type !== 'Formula'));
  }
  assert.equal(expenseWorkbook([{ ...expense, name: 'a'.repeat(32767) }]).data[1][1].value.length, 32767);
  assert.throws(() => expenseWorkbook([{ ...expense, name: 'a'.repeat(32768) }]), /32.767/);
  const tooManyRows = { length: 1048576 };
  assert.throws(() => invoiceWorkbook(tooManyRows), /1.048.575/);
  assert.throws(() => expenseWorkbook(tooManyRows), /1.048.575/);
  for (const amount of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '100']) {
    assert.throws(() => expenseWorkbook([{ ...expense, amount }]), /Số tiền không hợp lệ/);
  }
  assert.throws(() => expenseWorkbook([{ ...expense, expense_date: '2023-02-29' }]), /Ngày không hợp lệ/);
  const early = expenseWorkbook([{ ...expense, expense_date: '1000-01-01' }]).data[1][5];
  assert.equal(early.type, String);
  assert.equal(early.value, '01/01/1000');
  assert.equal(invoiceWorkbook([]).data.length, 1);
});

test('browser download produces an XLSX ZIP and cleans up links/URLs even if clicking fails', async (context) => {
  const originals = {
    document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL,
  };
  context.after(() => {
    if (originals.document === undefined) delete globalThis.document;
    else globalThis.document = originals.document;
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
  });
  const blobs = [];
  const links = [];
  const revoked = [];
  let failClick = false;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'a');
      const link = {
        removed: false,
        click() { if (failClick) throw new Error('Synthetic download failure'); },
        remove() { this.removed = true; },
      };
      links.push(link);
      return link;
    },
    body: { append(link) { assert.ok(links.includes(link)); } },
  };
  URL.createObjectURL = (blob) => {
    assert.ok(blob instanceof Blob);
    blobs.push(blob);
    return `blob:export-${blobs.length}`;
  };
  URL.revokeObjectURL = (url) => revoked.push(url);
  const workbook = expenseWorkbook([expense]);
  await downloadWorkbook(workbook);
  assert.equal(links[0].download, workbook.fileName);
  assert.equal(links[0].href, 'blob:export-1');
  assert.equal(links[0].removed, true);
  assert.deepEqual([...new Uint8Array(await blobs[0].arrayBuffer()).slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  failClick = true;
  await assert.rejects(downloadWorkbook(workbook), /Synthetic download failure/);
  assert.equal(links[1].removed, true);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.deepEqual(revoked, ['blob:export-1', 'blob:export-2']);
});
