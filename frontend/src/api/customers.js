import { apiFetch } from './auth.js';

async function request(method, body, { signal, id } = {}) {
  const response = await apiFetch(`/api/customers${id === undefined ? '' : `/${id}`}`, {
    method,
    signal,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu khách hàng.');
  return data;
}

export const listCustomers = (signal) => request('GET', undefined, { signal });
export const createCustomer = (value) => request('POST', value);
export const updateCustomer = (id, value) => request('PUT', value, { id });
export const deleteCustomers = (ids) => request('DELETE', { ids });
