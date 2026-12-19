import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Empty, Popover, Spin } from 'antd';
import { getBookingUnread, listBookingRequests, markBookingRequestsRead } from '../api/bookingRequests.js';

const submittedTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
});

export function BookingNotificationList({ requests, loading, error, onRetry }) {
  return (
    <div id="booking-notification-options" className="booking-notifications" aria-busy={loading}>
      {error && <Alert type="error" role="alert" title={error} action={<Button size="small" onClick={onRetry}>Thử lại</Button>} />}
      {loading && <Spin size="small" />}
      {!loading && !error && !requests.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông tin đặt lịch." />}
      <ul aria-label="Khách để lại thông tin">
        {requests.map((request) => (
          <li key={request.id}>
            <a href={`tel:${request.phone}`}>
              <strong title={request.name}>{request.name}</strong>
              <span>{request.phone}</span>
            </a>
            <time dateTime={request.created_at}>{submittedTime.format(new Date(request.created_at))}</time>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function BookingNotifications() {
  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    async function refresh() {
      let pausePolling = false;
      if (open) setLoading(true);
      try {
        let status;
        if (open) {
          const rows = await listBookingRequests(signal);
          if (signal.aborted) return;
          setRequests(rows);
          const unreadIds = rows.filter((row) => !row.is_read).map((row) => row.id);
          status = unreadIds.length
            ? await markBookingRequestsRead(unreadIds, signal)
            : await getBookingUnread(signal);
        } else {
          status = await getBookingUnread(signal);
        }
        if (!signal.aborted) {
          setHasUnread(status.has_unread);
          setError('');
          pausePolling = !open && status.has_unread;
        }
      } catch (failure) {
        if (!signal.aborted) setError(failure.message);
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          if (!pausePolling) timer = window.setTimeout(refresh, 10_000);
        }
      }
    }
    refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, reload]);

  return (
    <>
      <Popover trigger="click" placement="bottomRight" title="Thông tin đặt lịch" open={open}
        onOpenChange={setOpen} content={<BookingNotificationList requests={requests} loading={loading} error={error}
          onRetry={() => setReload((value) => value + 1)} />}>
        <Button type="text" className="booking-notification-button" aria-label={hasUnread ? 'Thông báo: có thông tin đặt lịch mới' : 'Thông báo đặt lịch'}
          aria-expanded={open} aria-controls="booking-notification-options">
          <Badge count={hasUnread ? 1 : 0} size="small">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 2a6 6 0 0 0-6 6v5l-2 4v1h16v-1l-2-4V8a6 6 0 0 0-6-6Zm-3 18a3 3 0 0 0 6 0Z" />
            </svg>
          </Badge>
        </Button>
      </Popover>
      {error && !open && <span className="booking-notification-error" role="alert">{error}</span>}
    </>
  );
}
