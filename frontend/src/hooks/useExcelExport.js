import { useState } from 'react';
import { downloadWorkbook } from '../utils/excel.js';

export default function useExcelExport(getWorkbook) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  async function exportExcel() {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await downloadWorkbook(getWorkbook());
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : 'Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  }

  return { exporting, exportError, exportExcel };
}
