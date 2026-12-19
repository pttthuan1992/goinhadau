import { apiFetch } from './auth.js';

async function request(method, body, { signal, id } = {}) {
  const response = await apiFetch(`/api/expenses${id === undefined ? '' : `/${id}`}`, {
    method,
    signal,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu chi phí.');
  return data;
}

export const list = (signal) => request('GET', undefined, { signal });
export const create = (value) => request('POST', value);
export const update = (id, value) => request('PUT', value, { id });
export const remove = (ids) => request('DELETE', { ids });

export async function getExpenseReport(period, signal, range) {
  const dates = range ? `&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}` : '';
  const response = await apiFetch(`/api/expenses/report?period=${encodeURIComponent(period)}${dates}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải thống kê chi phí.');
  return data;
}
