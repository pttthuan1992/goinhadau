import { apiFetch } from './auth.js';

async function request(method, body, { signal, id } = {}) {
  const response = await apiFetch(`/api/employees${id === undefined ? '' : `/${id}`}`, {
    method,
    signal,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu nhân viên.');
  return data;
}

export const listEmployees = (signal) => request('GET', undefined, { signal });
export const createEmployee = (value) => request('POST', value);
export const updateEmployee = (id, value) => request('PUT', value, { id });
export const deleteEmployees = (ids) => request('DELETE', { ids });
