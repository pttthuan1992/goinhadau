import React from 'react';
import { Avatar, Button, Dropdown, Layout } from 'antd';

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
        <Dropdown trigger={['click']} menu={{
          items: [{ key: 'logout', label: 'Đăng xuất', disabled: logoutBusy }],
          onClick: onLogout,
        }}>
          <Button type="text" className="user-menu-button" aria-label="Menu tài khoản" disabled={logoutBusy}>
            <Avatar className="user-avatar" size={36} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
              </svg>
            </Avatar>
          </Button>
        </Dropdown>
        <span>{user.nickname}</span>
      </div>
    </Layout.Header>
  );
}
