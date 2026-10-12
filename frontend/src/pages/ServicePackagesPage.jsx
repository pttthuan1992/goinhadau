import React from 'react';
import { Alert, Button, Card, Checkbox, Form, Input, InputNumber, Modal } from 'antd';
import DataTable from '../components/DataTable.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import useServicePackages from '../hooks/useServicePackages.js';
import { discountText } from '../utils/discount.js';
import { currency } from '../utils/format.js';

export default function ServicePackagesPage() {
  const {
    query, selected, loading, busy, error, message, mode, chosen, inlineEditing, rows,
    isEditing, load, search, select, open, close, cancel, save, remove, dismissMessage,
  } = useServicePackages();
  const [form] = Form.useForm();

  function start(nextMode) {
    form.resetFields();
    form.setFieldsValue(nextMode === 'edit'
      ? chosen[0] : { name: '', price: null, employee_discount: 0, notes: '' });
    open(nextMode);
  }

  const columns = [
    {
      title: 'Tên gói', dataIndex: 'name', width: '32%',
      render: (name, item) => isEditing(item) ? (
        <Form.Item name="name" rules={[{ required: true, whitespace: true, max: 255, message: 'Nhập tên sản phẩm' }]}>
          <Input autoFocus aria-label="Tên gói" maxLength={255} />
        </Form.Item>
      ) : <Checkbox checked={selected.includes(item.id)} disabled={busy || mode !== null}
        aria-label={`Chọn gói ${name}`} onChange={(event) => select(item.id, event.target.checked)}>{name}</Checkbox>,
    },
    {
      title: 'Giá', dataIndex: 'price', width: '20%',
      render: (price, item) => isEditing(item) ? (
        <Form.Item name="price" rules={[{ required: true, type: 'integer', min: 0, max: 999999999999, message: 'Nhập giá sản phẩm' }]}>
          <InputNumber aria-label="Giá (đồng)" min={0} max={999999999999} step={1} className="table-number" />
        </Form.Item>
      ) : currency.format(price),
    },
    {
      title: 'Chiết khấu nhân viên', dataIndex: 'employee_discount', width: '25%',
      render: (percent, item) => isEditing(item) ? (
        <>
          <Form.Item name="employee_discount" rules={[
            { required: true, type: 'integer', min: 0, max: 100, message: 'Chiết khấu phải là số nguyên từ 0 đến 100%.' },
          ]}>
            <InputNumber aria-label="Chiết khấu nhân viên (%)" min={0} max={100} step={1} className="table-number" />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(before, after) => before.price !== after.price || before.employee_discount !== after.employee_discount}>
            {({ getFieldValue }) => {
              const price = getFieldValue('price');
              const percent = getFieldValue('employee_discount');
              return Number.isSafeInteger(price) && price >= 0 &&
                Number.isInteger(percent) && percent >= 0 && percent <= 100
                ? <span>{discountText(price, percent)}</span> : null;
            }}
          </Form.Item>
        </>
      ) : discountText(item.price, percent),
    },
    {
      title: 'Ghi chú', dataIndex: 'notes',
      render: (notes, item) => isEditing(item) ? (
        <Form.Item name="notes" rules={[{ max: 2000, message: 'Ghi chú không được vượt quá 2000 ký tự.' }]}>
          <Input.TextArea aria-label="Ghi chú" maxLength={2000} autoSize={{ minRows: 1, maxRows: 4 }} />
        </Form.Item>
      ) : notes,
    },
  ];

  return (
    <Card className="panel records-panel" role="region" aria-label="Danh sách gói dịch vụ">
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
        <DataTable columns={columns} rows={rows} loading={loading} label="Bảng gói dịch vụ"
          rowClassName={(item) => isEditing(item) || selected.includes(item.id) ? 'ant-table-row-selected' : ''}
          emptyText={error ? 'Không thể tải danh sách.' : query.trim() ? 'Không tìm thấy gói dịch vụ phù hợp.' : 'Chưa có gói dịch vụ'} />
      </Form>
      <Modal className="records-dialog" open={mode === 'delete'} title="Xóa gói dịch vụ" footer={null}
        onCancel={() => { if (!busy) close(); }} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
        <p>Bạn có chắc muốn xóa {chosen.length} gói dịch vụ đã chọn?</p>
        {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error} />}
        <div className="table-actions">
          <Button disabled={busy} onClick={close}>Hủy</Button>
          <Button onClick={remove} loading={busy} disabled={busy}>Xóa</Button>
        </div>
      </Modal>
    </Card>
  );
}
