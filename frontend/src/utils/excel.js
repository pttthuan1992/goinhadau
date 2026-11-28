import { displayDate, isDateOnly, localToday } from './date.js';

function text(value) {
  const content = String(value ?? '');
  if (content.length > 32767) throw new Error('Một ô vượt giới hạn 32.767 ký tự của Excel. Không có dữ liệu nào được xuất.');
  return { value: content, type: String };
}

function money(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Số tiền không hợp lệ để xuất Excel.');
  // Excel only preserves 15 significant digits in numeric cells.
  return value >= 1e15 ? text(value) : { value, type: Number, format: '#,##0 "₫"' };
}

function date(value) {
  if (!isDateOnly(value)) throw new Error('Ngày không hợp lệ để xuất Excel.');
  // Keep early dates as text to avoid Excel's 1900 leap-year date-system quirk.
  return value < '1900-03-01' ? text(displayDate(value))
    : { value: new Date(`${value}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' };
}

function checkRows(rows) {
  if (rows.length > 1048575) throw new Error('Dữ liệu vượt giới hạn 1.048.575 dòng (không gồm tiêu đề) của Excel. Hãy thu hẹp bộ lọc.');
}

const header = (labels) => labels.map((value) => ({ ...text(value), fontWeight: 'bold' }));
const columns = (widths) => widths.map((width) => ({ width }));

export function invoiceWorkbook(rows) {
  checkRows(rows);
  return {
    sheet: 'Hóa đơn', fileName: `hoa-don-${localToday()}.xlsx`,
    columns: columns([14, 16, 28, 55, 24, 24, 28, 18]),
    data: [
      header(['Ngày', 'Mã đơn', 'Khách hàng', 'Sản phẩm', 'Thành tiền', 'Tổng thu', 'Nhân viên', 'Trạng thái']),
      ...[...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map((row) => [
        date(row.date.slice(0, 10)), { value: row.id, type: Number }, text(row.customer_name),
        { ...text(row.items.map((item) => `${item.product_name} × ${item.quantity}`).join('\n')), wrap: true },
        money(row.total_amount), money(row.total_received), text(row.employee_name), text(row.cancelled_at ? 'Đã hủy' : 'Còn hiệu lực'),
      ]),
    ],
  };
}

export function expenseWorkbook(rows) {
  checkRows(rows);
  return {
    sheet: 'Chi phí', fileName: `chi-phi-${localToday()}.xlsx`,
    columns: columns([8, 36, 24, 28, 24, 14]),
    data: [
      header(['STT', 'Loại chi phí', 'Mục', 'Nhân viên', 'Số tiền', 'Ngày']),
      ...[...rows].sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id).map((row, index) => [
        { value: index + 1, type: Number }, text(row.name), text(row.category),
        text(row.category === 'Trả tip nhân viên' ? row.employee_name || 'Chưa xác định' : '—'),
        money(row.amount), date(row.expense_date),
      ]),
    ],
  };
}

export async function downloadWorkbook({ data, columns, sheet, fileName }) {
  const { default: writeExcelFile } = await import('write-excel-file/universal');
  const blob = await writeExcelFile(data, { sheet, columns }).toBlob();
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
