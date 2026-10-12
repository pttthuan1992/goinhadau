import { apiFetch } from './auth.js';

async function request(method, body, { signal, id } = {}) {
  const response = await apiFetch(`/api/service-packages${id === undefined ? '' : `/${id}`}`, {
    method,
    signal,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể tải gói dịch vụ.');
  return data;
}

export const listPackages = (signal) => request('GET', undefined, { signal });
export const createPackage = (value) => request('POST', value);
export const updatePackage = (id, value) => request('PUT', value, { id });
export const deletePackages = (ids) => request('DELETE', { ids });
