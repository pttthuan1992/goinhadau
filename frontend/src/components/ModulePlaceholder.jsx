import React from 'react';
import { Card, Tag } from 'antd';
import EmptyState from './EmptyState.jsx';

export default function ModulePlaceholder({ title }) {
  return (
    <Card className="panel module-panel" title={<h2>{title}</h2>} extra={<Tag>KHỞI TẠO</Tag>}>
      <EmptyState title="Không gian đã sẵn sàng">
        Điều hướng đã được thiết lập. Chức năng {title.toLocaleLowerCase('vi')} và dữ liệu nghiệp vụ sẽ được xây dựng ở bước tiếp theo.
      </EmptyState>
    </Card>
  );
}
