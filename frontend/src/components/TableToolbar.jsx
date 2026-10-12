import React from 'react';
import { Input } from 'antd';

export default function TableToolbar({ searchValue, onSearchChange, searchDisabled, children }) {
  return (
    <div className="table-toolbar">
      <Input className="table-search" type="search" aria-label="Tìm kiếm" placeholder="Search in table"
        value={searchValue} disabled={searchDisabled} onChange={(event) => onSearchChange(event.target.value)} />
      <div className="table-actions">{children}</div>
    </div>
  );
}
