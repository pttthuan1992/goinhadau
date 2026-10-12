import React from 'react';
import { Empty } from 'antd';

export default function EmptyState({ title, children }) {
  return (
    <Empty className="empty-state" image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={<><h3>{title}</h3><p>{children}</p></>} />
  );
}
