import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('booking popup renders all customer details safely, with Vietnam times, empty and error states', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { BookingNotificationList } = await server.ssrLoadModule('/src/components/BookingNotifications.jsx');
    const requests = [
      { id: 1, name: '<script>Synthetic</script>', phone: '0380000000', created_at: '2026-10-18T08:00:00Z' },
      { id: 2, name: 'Another request', phone: '+84380000001', created_at: '2026-10-18T09:00:00Z' },
    ];
    const render = (props) => renderToStaticMarkup(React.createElement(BookingNotificationList, { requests, loading: false, error: '', ...props }));
    const html = render();
    assert.equal((html.match(/<li>/g) || []).length, 2);
    assert.ok(html.includes('&lt;script&gt;Synthetic&lt;/script&gt;'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('href="tel:0380000000"'));
    assert.ok(html.includes('href="tel:+84380000001"'));
    assert.match(html, /<a href="tel:0380000000"><strong title="[^"]*">&lt;script&gt;Synthetic&lt;\/script&gt;<\/strong><span>0380000000<\/span><\/a>/);
    assert.match(html, /<a href="tel:\+84380000001"><strong title="Another request">Another request<\/strong><span>\+84380000001<\/span><\/a>/);
    assert.match(html, /datetime="2026-10-18T08:00:00Z"/i);
    assert.ok(html.includes('15:00'));
    assert.ok(render({ requests: [] }).includes('Chưa có thông tin đặt lịch.'));
    const failed = render({ requests: [], error: 'Synthetic read error' });
    assert.ok(failed.includes('role="alert"'));
    assert.ok(failed.includes('Thử lại'));
    assert.ok(!failed.includes('Chưa có thông tin đặt lịch.'));
    assert.ok(render({ loading: true }).includes('aria-busy="true"'));

    const { default: Topbar } = await server.ssrLoadModule('/src/components/Topbar.jsx');
    const topbar = renderToStaticMarkup(React.createElement(Topbar, { title: 'Tính tiền', user: { nickname: 'Synthetic staff' } }));
    assert.ok(topbar.includes('booking-notification-button'));
    assert.ok(topbar.includes('Thông báo đặt lịch'));
    assert.ok(topbar.includes('Menu tài khoản'));
    assert.ok(topbar.includes('Synthetic staff'));
    assert.ok(!topbar.includes('user-avatar'));
  } finally {
    await server.close();
  }
});

test('notification badge is binary and only displayed unread rows are acknowledged', async () => {
  const source = await readFile(new URL('./BookingNotifications.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('count={hasUnread ? 1 : 0}'));
  assert.match(source, /rows\.filter\(\(row\) => !row\.is_read\)\.map\(\(row\) => row\.id\)/);
  assert.ok(source.includes('markBookingRequestsRead(unreadIds, signal)'));
  assert.ok(source.includes('window.setTimeout(refresh, 10_000)'));
  assert.ok(source.includes('controller.abort()'));
  const styles = await readFile(new URL('../styles.scss', import.meta.url), 'utf8');
  assert.match(styles, /\.booking-notifications a\s*\{[^}]*display: flex;[^}]*white-space: nowrap;/);
  assert.match(styles, /\.booking-notifications a strong\s*\{[^}]*text-overflow: ellipsis;/);
  assert.match(styles, /\.booking-notifications a span\s*\{[^}]*flex-shrink: 0;/);
});

test('polling pauses on unread bookings, resumes when opened, retries errors and stops on unmount', async () => {
  const source = await readFile(new URL('./BookingNotifications.jsx', import.meta.url), 'utf8');
  const effect = source.match(/useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[open, reload\]\);/);
  assert.ok(effect, 'Exercise the actual notification effect without a browser DOM');
  const timers = new Map();
  const state = {};
  let nextTimer = 0;
  let unread = false;
  let failure = false;
  let unreadCalls = 0;
  let listCalls = 0;
  let readCalls = 0;
  const scope = {
    AbortController,
    open: false,
    window: {
      setTimeout(callback, delay) {
        assert.equal(delay, 10_000);
        timers.set(++nextTimer, callback);
        return nextTimer;
      },
      clearTimeout(id) { timers.delete(id); },
    },
    setHasUnread: (value) => { state.hasUnread = value; },
    setError: (value) => { state.error = value; },
    setLoading: (value) => { state.loading = value; },
    setRequests: (value) => { state.requests = value; },
    async getBookingUnread() {
      unreadCalls++;
      if (failure) throw new Error('Synthetic polling failure');
      return { has_unread: unread };
    },
    async listBookingRequests() {
      listCalls++;
      return [{ id: 1, is_read: false }, { id: 2, is_read: false }, { id: 3, is_read: true }];
    },
    async markBookingRequestsRead(ids) {
      readCalls++;
      assert.deepEqual(Array.from(ids), [1, 2]);
      unread = false;
      return { has_unread: false };
    },
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const mount = () => runInNewContext(`(() => {${effect[1]}\n})()`, scope);
  async function tick() {
    assert.equal(timers.size, 1);
    const [[id, callback]] = timers;
    timers.delete(id);
    await callback();
  }
  let cleanup = mount();
  try {
    await settle();
    assert.equal(unreadCalls, 1);
    assert.equal(state.hasUnread, false);
    failure = true;
    await tick();
    assert.equal(state.error, 'Synthetic polling failure');
    assert.equal(timers.size, 1);
    failure = false;
    unread = true;
    await tick();
    assert.equal(state.hasUnread, true);
    assert.equal(state.error, '');
    assert.equal(timers.size, 0);
    await settle();
    assert.equal(unreadCalls, 3);
    assert.equal(listCalls, 0);

    cleanup();
    scope.open = true;
    cleanup = mount();
    await settle();
    assert.equal(listCalls, 1);
    assert.equal(readCalls, 1);
    assert.equal(state.requests.length, 3);
    assert.equal(state.hasUnread, false);
    assert.equal(timers.size, 1);

    cleanup();
    scope.open = false;
    cleanup = mount();
    await settle();
    assert.equal(state.hasUnread, false);
    assert.equal(timers.size, 1);
    await tick();
    assert.equal(unreadCalls, 5);
    assert.equal(timers.size, 1);
  } finally {
    cleanup();
  }
  assert.equal(timers.size, 0);
});
