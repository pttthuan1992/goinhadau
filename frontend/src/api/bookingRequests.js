import { apiFetch } from './auth.js';

async function request(path, method = 'GET', body, signal, publicRequest = false) {
  const response = await (publicRequest ? fetch : apiFetch)(`/api/booking-requests${path}`, {
    method, signal,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể xử lý thông tin đặt lịch. Vui lòng thử lại.');
  return data;
}

export const submitBookingRequest = (value) => request('', 'POST', value, undefined, true);
export const listBookingRequests = (signal) => request('', 'GET', undefined, signal);
export const getBookingUnread = (signal) => request('/unread', 'GET', undefined, signal);
export const markBookingRequestsRead = (ids, signal) => request('/read', 'POST', { ids }, signal);
