import React, { useState } from 'react';
import { Grid, Layout } from 'antd';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';

export default function AppLayout({ pages, route, title, user, onLogout, logoutBusy, children }) {
  const mobile = !Grid.useBreakpoint().md;
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <Layout className="app" hasSider>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main-content').focus();
      }}>Đến nội dung chính</a>
      <Sidebar pages={pages} route={route} mobile={mobile} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <Layout.Content className="main-content" id="main-content" tabIndex={-1}>
        <Topbar title={title} user={user} onLogout={onLogout} logoutBusy={logoutBusy}
          onMenuClick={mobile ? () => setMenuOpen(true) : undefined} />
        {children}
      </Layout.Content>
    </Layout>
  );
}
