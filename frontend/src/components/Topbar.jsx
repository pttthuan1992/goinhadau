import React from 'react';
import { Button, Dropdown, Layout } from 'antd';
import BookingNotifications from './BookingNotifications.jsx';

export default function Topbar({ title, user, onLogout, logoutBusy, onMenuClick }) {
  return (
    <Layout.Header className="topbar">
      {onMenuClick && (
        <Button type="text" className="menu-button" aria-label="Mở menu điều hướng" onClick={onMenuClick}
          icon={<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>} />
      )}
      <span className="eyebrow">Page / {title ?? 'Trang không tồn tại'}</span>
      <div className="user-profile">
        <BookingNotifications />
        <Dropdown trigger={['click']} menu={{
          items: [{ key: 'logout', label: 'Đăng xuất', disabled: logoutBusy }],
          onClick: onLogout,
        }}>
          <Button type="text" className="user-menu-button" aria-label="Menu tài khoản" disabled={logoutBusy}>
            {user.nickname}
          </Button>
        </Dropdown>
      </div>
    </Layout.Header>
  );
}
