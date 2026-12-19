import React from 'react';
import { Tabs } from 'antd';
import CustomersPage from './CustomersPage.jsx';
import ServicePackagesPage from './ServicePackagesPage.jsx';
import EmployeesPage from './EmployeesPage.jsx';
import ExpensesPage from './ExpensesPage.jsx';

export const managementTabs = ['chi-phi', 'khach-hang', 'goi-dich-vu', 'nhan-vien'];

export default function ManagementPage({ activeTab }) {
  return (
    <div className="management-page" role="region" aria-label="Quản lý tiệm">
      <Tabs activeKey={activeTab}
        onChange={(key) => { window.location.hash = `quan-ly-tiem/${key}`; }}
        items={[
          { key: 'chi-phi', label: 'Chi phí', children: <ExpensesPage /> },
          { key: 'khach-hang', label: 'Khách hàng', children: <CustomersPage /> },
          { key: 'goi-dich-vu', label: 'Gói dịch vụ', children: <ServicePackagesPage /> },
          { key: 'nhan-vien', label: 'Nhân viên', children: <EmployeesPage /> },
        ]} />
    </div>
  );
}
