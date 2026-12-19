import React from 'react';
import { Grid, Table } from 'antd';

export default function DataTable({ columns, rows, loading, label, emptyText, rowClassName, scrollWidth = 720, summary, bordered = false, pagination = false, onChange }) {
  const mobile = !Grid.useBreakpoint().md;
  const labeled = columns.map((column) => ({
    ...column,
    onCell: (record, index) => ({
      ...column.onCell?.(record, index),
      'data-label': typeof column.title === 'string' ? column.title : '',
    }),
  }));
  return (
    <div tabIndex={0} role="region" aria-label={label} aria-busy={loading}>
      <Table className="data-table" rowKey="id" columns={labeled} dataSource={rows}
        loading={loading} pagination={pagination} scroll={mobile ? undefined : { x: scrollWidth, y: '55dvh' }}
        rowClassName={rowClassName} locale={{ emptyText }} summary={summary} bordered={bordered} onChange={onChange} />
    </div>
  );
}
