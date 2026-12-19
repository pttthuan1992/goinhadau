import React from 'react';
import { Drawer, Layout, Menu } from 'antd';
import logo from '../resource/img/logo.png';

export default function Sidebar({ pages, route, mobile, open, onClose }) {
  const content = (
    <>
      <a className="brand" href="#tinh-tien" aria-label="Gội Nhà Dậu - Tính Tiền" onClick={onClose}>
        <img className="brand-logo" src={logo} alt="" />
        <span>Gội Nhà Dậu</span>
      </a>
      <nav className="sidebar" aria-label="Điều hướng chính">
        <Menu theme="dark" mode="inline" selectedKeys={[route]} onClick={onClose} items={pages.map((item) => ({
          key: item.id,
          label: <a href={`#${item.id}`} aria-current={route === item.id ? 'page' : undefined}>{item.title}</a>,
        }))} />
      </nav>
    </>
  );
  if (mobile) {
    return (
      <Drawer rootClassName="sidebar-drawer" placement="left" size={198.4} open={open} onClose={onClose} closable={false}>
        {content}
      </Drawer>
    );
  }
  return <Layout.Sider className="sidebar-column" width="clamp(8rem, 16vw, 12.4rem)">{content}</Layout.Sider>;
}
