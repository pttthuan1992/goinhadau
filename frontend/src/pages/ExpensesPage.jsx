import React, { useEffect, useId, useState } from 'react';
import { Alert, Button, Card, Checkbox, Form, Input, InputNumber, Modal, Select, Typography } from 'antd';
import DataTable from '../components/DataTable.jsx';
import ExcelExportButton from '../components/ExcelExportButton.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import LocalDatePicker from '../components/LocalDatePicker.jsx';
import useTableRecords from '../hooks/useTableRecords.js';
import * as expenseApi from '../api/expenses.js';
import { listEmployees } from '../api/employees.js';
import { displayDate, isDateOnly, localToday } from '../utils/date.js';
import { currency, searchable } from '../utils/format.js';
import { expenseWorkbook } from '../utils/excel.js';
import useExcelExport from '../hooks/useExcelExport.js';

const categories = ['Chi phí tiệm', 'Trả tip nhân viên', 'khác'];
const searchText = (item) => `${item.name} ${item.category} ${item.employee_name ?? ''} ${item.amount} ${currency.format(item.amount)} ${item.expense_date} ${displayDate(item.expense_date)}`;
const prepare = (values) => ({
  name: values.name.trim(), category: values.category, amount: values.amount, expense_date: values.expense_date,
  employee_id: values.category === categories[1] ? values.employee_id : null,
});
const filterOption = (input, option) => searchable(option.label).includes(searchable(input));

export default function ExpensesPage() {
  const {
    records, query, selected, loading, busy, error, message, mode, chosen, inlineEditing, rows,
    isEditing, load, search, select, open, close, cancel, save, remove, dismissMessage,
  } = useTableRecords(expenseApi, searchText, prepare, 'chi phí');
  const [form] = Form.useForm();
  const isTip = Form.useWatch('category', form) === categories[1];
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeeError, setEmployeeError] = useState('');
  const nameListId = useId();
  const names = [...new Set(records.map((item) => item.name))];
  const sortedRows = [...rows].sort((a, b) => a.id === 'new' ? -1 : b.id === 'new' ? 1
    : b.expense_date.localeCompare(a.expense_date) || b.id - a.id);
  const { exporting, exportError, exportExcel } = useExcelExport(() => expenseWorkbook(sortedRows));

  async function loadEmployees(signal) {
    setEmployeesLoading(true);
    setEmployeeError('');
    try {
      setEmployees(await listEmployees(signal));
    } catch (failure) {
      if (failure.name !== 'AbortError') setEmployeeError(failure.message);
    } finally {
      if (!signal?.aborted) setEmployeesLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadEmployees(controller.signal);
    return () => controller.abort();
  }, []);

  function start(nextMode) {
    form.resetFields();
    form.setFieldsValue(nextMode === 'edit'
      ? { ...chosen[0], employee_id: chosen[0].employee_id ?? null }
      : { name: '', category: categories[0], employee_id: null, amount: null, expense_date: localToday() });
    open(nextMode);
  }

  const columns = [
    { title: 'STT', width: 70, render: (_value, item, index) => isEditing(item) && mode === 'add' ? '' : index + (mode === 'add' ? 0 : 1) },
    {
      title: 'Loại chi phí', dataIndex: 'name', width: '23%',
      render: (name, item) => isEditing(item) ? (
        <Form.Item name="name" rules={[{ required: true, whitespace: true, max: 255, message: 'Nhập loại chi phí (tối đa 255 ký tự).' }]}>
          <Input autoFocus aria-label="Loại chi phí" maxLength={255} list={nameListId} autoComplete="on" />
        </Form.Item>
      ) : (
        <>
          <Checkbox checked={selected.includes(item.id)} disabled={busy || mode !== null}
            aria-label={`Chọn chi phí ${name}`} onChange={(event) => select(item.id, event.target.checked)} />{' '}
          <Typography.Text copyable={{ text: name, tooltips: ['Sao chép loại chi phí', 'Đã sao chép'] }}>{name}</Typography.Text>
        </>
      ),
    },
    {
      title: 'Mục', dataIndex: 'category', width: '20%',
      render: (category, item) => isEditing(item) ? (
        <Form.Item name="category" rules={[{ required: true, type: 'enum', enum: categories, message: 'Chọn mục chi phí.' }]}>
          <Select aria-label="Mục" options={categories.map((value) => ({ value, label: value }))}
            onChange={(value) => { if (value !== categories[1]) form.setFieldsValue({ employee_id: null }); }} />
        </Form.Item>
      ) : category,
    },
    {
      title: 'Nhân viên', dataIndex: 'employee_name', width: '20%',
      render: (name, item) => isEditing(item) ? (
        <Form.Item name="employee_id" dependencies={['category']} rules={[{
          validator: (_rule, value) => !isTip || (!employeesLoading && !employeeError && employees.some((employee) => employee.id === value))
            ? Promise.resolve() : Promise.reject(new Error('Chọn nhân viên hợp lệ để trả tip.')),
        }]}>
          <Select aria-label="Nhân viên" placeholder={isTip ? 'Chọn nhân viên' : '—'}
            disabled={busy || !isTip || employeesLoading || Boolean(employeeError)} loading={employeesLoading}
            showSearch={{ filterOption }} options={employees.map((employee) => ({
              value: employee.id, label: employee.name,
            }))}
            notFoundContent="Chưa có nhân viên" />
        </Form.Item>
      ) : item.category === categories[1] ? name || 'Chưa xác định' : '—',
    },
    {
      title: 'Số tiền', dataIndex: 'amount', width: '20%',
      render: (amount, item) => isEditing(item) ? (
        <Form.Item name="amount" rules={[{ required: true, type: 'integer', min: 0, max: Number.MAX_SAFE_INTEGER, message: 'Nhập số tiền nguyên, không âm trong giới hạn chính xác.' }]}>
          <InputNumber aria-label="Số tiền (đồng)" min={0} max={Number.MAX_SAFE_INTEGER} step={1} className="table-number" />
        </Form.Item>
      ) : currency.format(amount),
    },
    {
      title: 'Ngày', dataIndex: 'expense_date',
      render: (date, item) => isEditing(item) ? (
        <Form.Item name="expense_date" rules={[{
          validator: (_rule, value) => isDateOnly(value) ? Promise.resolve() : Promise.reject(new Error('Nhập ngày hợp lệ.')),
        }]}>
          <LocalDatePicker aria-label="Ngày" />
        </Form.Item>
      ) : displayDate(date),
    },
  ];

  return (
    <Card className="panel records-panel" role="region" aria-label="Danh sách chi phí">
      <datalist id={nameListId}>{names.map((name) => <option key={name} value={name} />)}</datalist>
      <Form form={form} onFinish={save} disabled={busy}>
        <TableToolbar searchValue={query} onSearchChange={search} searchDisabled={busy || mode !== null}>
          {inlineEditing ? (
            <>
              <Button key="save" htmlType="submit" loading={busy}
                disabled={busy || (isTip && (employeesLoading || Boolean(employeeError)))}>Lưu</Button>
              <Button key="cancel" disabled={busy} onClick={cancel}>Hủy</Button>
            </>
          ) : (
            <>
              <Button key="add" disabled={loading || busy || mode !== null} onClick={() => start('add')}>Thêm</Button>
              <Button key="edit" disabled={loading || busy || mode !== null || chosen.length !== 1} onClick={() => start('edit')}>Sửa</Button>
              <Button key="delete" disabled={loading || busy || mode !== null || chosen.length === 0} onClick={() => start('delete')}>Xóa</Button>
              <ExcelExportButton key="export" loading={exporting}
                disabled={exporting || loading || busy || mode !== null || sortedRows.length === 0}
                onClick={exportExcel} />
            </>
          )}
        </TableToolbar>
        {exportError && <Alert className="records-notice" type="error" role="alert" showIcon title={`Không thể xuất Excel: ${exportError}`} />}
        {employeeError && <Alert className="records-notice" type="error" role="alert" showIcon
          title={`Không thể tải danh sách nhân viên: ${employeeError}`}
          action={<Button disabled={busy || employeesLoading} onClick={() => loadEmployees()}>Tải lại nhân viên</Button>} />}
        {error && mode !== 'delete' && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
          action={!inlineEditing && <Button disabled={loading} onClick={() => load()}>Tải lại</Button>} />}
        {message && <Alert className="records-notice" type="success" role="status" showIcon title={message}
          closable={{ onClose: dismissMessage, 'aria-label': 'Đóng thông báo' }} />}
        <DataTable columns={columns} rows={sortedRows} loading={loading} label="Bảng chi phí" scrollWidth={1000}
          rowClassName={(item) => isEditing(item) || selected.includes(item.id) ? 'ant-table-row-selected' : ''}
          emptyText={error ? 'Không thể tải danh sách.' : query.trim() ? 'Không tìm thấy chi phí phù hợp.' : 'Chưa có chi phí'} />
      </Form>
      <Modal className="records-dialog" open={mode === 'delete'} title="Xóa chi phí" footer={null}
        onCancel={() => { if (!busy) close(); }} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
        <p>Bạn có chắc muốn xóa {chosen.length} chi phí đã chọn?</p>
        {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error} />}
        <div className="table-actions">
          <Button disabled={busy} onClick={close}>Hủy</Button>
          <Button onClick={remove} loading={busy} disabled={busy}>Xóa</Button>
        </div>
      </Modal>
    </Card>
  );
}
