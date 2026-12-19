import React from 'react';
import { Button } from 'antd';

export default function ExcelExportButton(props) {
  return (
    <Button {...props} color="green" variant="solid" aria-label="Xuất Excel" title="Xuất Excel"
      icon={<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
        strokeWidth="2" aria-hidden="true" focusable="false">
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      </svg>} />
  );
}
