import { apiFetch } from './auth.js';

export async function listTopProducts(period, signal, range) {
  const dates = range ? `&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
  const response = await apiFetch(`/api/invoices/top-products?period=${encodeURIComponent(period)}${dates}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải sản phẩm bán chạy.');
  return data;
}

export async function listRevenueReport(signal, period = 'year', excludeTip = true) {
  const response = await apiFetch(`/api/invoices/revenue-report?period=${encodeURIComponent(period)}&exclude_tip=${excludeTip}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải thống kê doanh thu.');
  return data;
}

export async function listEmployeeReport(period, signal, range) {
  const dates = range ? `&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
  const response = await apiFetch(`/api/invoices/employee-report?period=${encodeURIComponent(period)}${dates}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải thống kê nhân viên.');
  return data;
}

export async function listCustomerReport(period, signal, range) {
  const dates = range ? `&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
  const response = await apiFetch(`/api/invoices/customer-report?period=${encodeURIComponent(period)}${dates}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải thống kê khách hàng.');
  return data;
}

export async function listInvoices(period, signal, range) {
  const dates = range ? `&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
  const response = await apiFetch(`/api/invoices?period=${encodeURIComponent(period)}${dates}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải danh sách hóa đơn.');
  return data;
}

export async function getInvoice(id, signal) {
  const response = await apiFetch(`/api/invoices/${encodeURIComponent(id)}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải hóa đơn.');
  return data;
}

export async function cancelInvoice(id, date) {
  const response = await apiFetch(`/api/invoices/${encodeURIComponent(id)}/cancel`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể hủy hóa đơn.');
  return data;
}

export async function createInvoice(value) {
  const response = await apiFetch('/api/invoices', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể lưu hóa đơn.');
  return data;
}
