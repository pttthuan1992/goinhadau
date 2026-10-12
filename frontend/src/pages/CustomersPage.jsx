import React from 'react';
import { Alert, Button, Card, Checkbox, Form, Input, Modal } from 'antd';
import DataTable from '../components/DataTable.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import useCustomers from '../hooks/useCustomers.js';
import { displayDate, displayDateTime, localDateTime } from '../utils/date.js';
import { customerRules } from '../components/CustomerFields.jsx';
import LocalDatePicker from '../components/LocalDatePicker.jsx';

export default function CustomersPage() {
  const {
    query, selected, loading, busy, error, message, mode, chosen, inlineEditing, rows,
    isEditing, load, search, select, open, close, cancel, save, remove, dismissMessage,
  } = useCustomers();
  const [form] = Form.useForm();

  function start(nextMode) {
    form.resetFields();
    form.setFieldsValue(nextMode === 'edit'
      ? { ...chosen[0], birth_date: chosen[0].birth_date || '', registration_date: chosen[0].registration_date || '' }
      : { name: '', phone: '', birth_date: '', registration_date: localDateTime() });
    open(nextMode);
  }

  const columns = [
    {
      title: 'Họ tên', dataIndex: 'name', width: '30%',
      render: (name, item) => isEditing(item) ? (
        <Form.Item name="name" rules={customerRules.name}>
          <Input autoFocus aria-label="Họ tên" maxLength={255} />
        </Form.Item>
      ) : <Checkbox checked={selected.includes(item.id)} disabled={busy || mode !== null}
        aria-label={`Chọn khách hàng ${name}`} onChange={(event) => select(item.id, event.target.checked)}>{name}</Checkbox>,
    },
    {
      title: 'Số điện thoại', dataIndex: 'phone', width: '25%',
      render: (phone, item) => isEditing(item) ? (
        <Form.Item name="phone" rules={customerRules.phone}>
          <Input type="tel" aria-label="Số điện thoại" maxLength={32} />
        </Form.Item>
      ) : phone,
    },
    {
      title: 'Ngày sinh', dataIndex: 'birth_date', width: '20%',
      render: (date, item) => isEditing(item) ? (
        <Form.Item name="birth_date" rules={customerRules.birth_date}>
          <LocalDatePicker aria-label="Ngày sinh" birthDate />
        </Form.Item>
      ) : displayDate(date),
    },
    {
      title: 'Ngày đăng ký', dataIndex: 'registration_date',
      render: (date, item) => isEditing(item) ? (
        <Form.Item name="registration_date" rules={customerRules.registration_date}>
          <LocalDatePicker aria-label="Ngày đăng ký" withTime />
        </Form.Item>
      ) : displayDateTime(date),
    },
  ];

  return (
    <Card className="panel records-panel" role="region" aria-label="Danh sách khách hàng">
      <Form form={form} onFinish={save} disabled={busy}>
        <TableToolbar searchValue={query} onSearchChange={search} searchDisabled={busy || mode !== null}>
          {inlineEditing ? (
            <>
              <Button key="save" htmlType="submit" loading={busy} disabled={busy}>Lưu</Button>
              <Button key="cancel" disabled={busy} onClick={cancel}>Hủy</Button>
            </>
          ) : (
            <>
              <Button key="add" disabled={loading || busy || mode !== null} onClick={() => start('add')}>Thêm</Button>
              <Button key="edit" disabled={loading || busy || mode !== null || chosen.length !== 1} onClick={() => start('edit')}>Sửa</Button>
              <Button key="delete" disabled={loading || busy || mode !== null || chosen.length === 0} onClick={() => start('delete')}>Xóa</Button>
            </>
          )}
        </TableToolbar>
        {error && mode !== 'delete' && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
          action={!inlineEditing && <Button disabled={loading} onClick={() => load()}>Tải lại</Button>} />}
        {message && <Alert className="records-notice" type="success" role="status" showIcon title={message}
          closable={{ onClose: dismissMessage, 'aria-label': 'Đóng thông báo' }} />}
        <DataTable columns={columns} rows={rows} loading={loading} label="Bảng khách hàng"
          rowClassName={(item) => isEditing(item) || selected.includes(item.id) ? 'ant-table-row-selected' : ''}
          emptyText={error ? 'Không thể tải danh sách.' : query.trim() ? 'Không tìm thấy khách hàng phù hợp.' : 'Chưa có khách hàng'} />
      </Form>
      <Modal className="records-dialog" open={mode === 'delete'} title="Xóa khách hàng" footer={null}
        onCancel={() => { if (!busy) close(); }} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
        <p>Bạn có chắc muốn xóa {chosen.length} khách hàng đã chọn?</p>
        {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error} />}
        <div className="table-actions">
          <Button disabled={busy} onClick={close}>Hủy</Button>
          <Button onClick={remove} loading={busy} disabled={busy}>Xóa</Button>
        </div>
      </Modal>
    </Card>
  );
}
