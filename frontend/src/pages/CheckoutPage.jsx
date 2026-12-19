import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Form, Input, InputNumber, Popconfirm, Select, Table, Tag } from 'antd';
import DataTable from '../components/DataTable.jsx';
import CustomerCreateModal from '../components/CustomerCreateModal.jsx';
import useCheckout from '../hooks/useCheckout.js';
import { displayDateTime, localDateTime } from '../utils/date.js';
import { currency, customerLabel, searchable } from '../utils/format.js';
import { isBlankLine, lineAmounts, totalAmounts } from '../utils/checkout.js';

const filterOption = (input, option) => searchable(option.label).includes(searchable(input));
const options = (items) => items.map((item) => ({ value: item.id, label: item.name }));
const removeIcon = <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
  <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2" />
</svg>;

export default function CheckoutPage({ invoiceId }) {
  const {
    customers, employees, products, loading, catalogError, error, busy, invoice, message,
    load, save, cancel, newInvoice, dismissMessage, addCustomer,
  } = useCheckout(invoiceId);
  const [form] = Form.useForm();
  const copyRef = useRef(null);
  const [source, setSource] = useState(null);
  function applyCopy() {
    const copy = copyRef.current;
    copyRef.current = null;
    form.resetFields();
    setSource(copy && { id: copy.id, date: copy.date });
    if (copy) form.setFieldsValue(copy.values);
  }
  useEffect(() => { applyCopy(); }, [form, invoiceId]);
  function startNew(copy = null) {
    copyRef.current = copy;
    newInvoice();
    if (invoiceId) window.location.hash = 'tinh-tien';
    else applyCopy();
  }
  function recreate(source = invoice) {
    startNew({
      id: source.id, date: source.date,
      values: {
        customer_id: source.customer.id ?? undefined, employee_id: source.employee.id ?? undefined,
        total_received: source.total_received,
        items: [...source.items.filter((item) => item.product_id != null)
          .map((item) => ({ product_id: item.product_id, quantity: item.quantity })), {}],
      },
    });
  }
  async function cancelAndRecreate() {
    const cancelled = await cancel();
    if (cancelled) recreate(cancelled);
  }
  const [customerOpen, setCustomerOpen] = useState(false);
  const customerId = Form.useWatch('customer_id', form);
  const employeeId = Form.useWatch('employee_id', form);
  const totalReceived = Form.useWatch('total_received', form) ?? 0;
  const watchedItems = Form.useWatch('items', form);
  const items = watchedItems || [];
  const locked = busy || loading || Boolean(catalogError) || Boolean(invoice);
  useEffect(() => {
    if (!locked && watchedItems && watchedItems.every((item) => item?.product_id != null)) {
      form.setFieldValue('items', [...watchedItems, {}]);
    }
  }, [form, locked, watchedItems]);
  const productMap = new Map(products.map((product) => [product.id, product]));
  let calculationError = '';
  const calculated = invoice ? invoice.items : items.map((item) => {
    const product = productMap.get(item?.product_id);
    if (!product || !Number.isSafeInteger(item?.quantity) || item.quantity <= 0) return { ...item, price: product?.price };
    try {
      return { ...item, price: product.price, ...lineAmounts(product.price, item.quantity, product.employee_discount) };
    } catch (failure) {
      if (!(failure instanceof RangeError)) throw failure;
      calculationError = failure.message;
      return { ...item, price: product.price };
    }
  });
  let totals;
  try {
    totals = invoice
      ? { amount: invoice.total_amount, tip: invoice.tip, employee_discount_amount: invoice.employee_discount_amount }
      : totalAmounts(calculated.filter((item) => item.amount !== undefined), totalReceived);
  } catch (failure) {
    if (!(failure instanceof RangeError)) throw failure;
    calculationError = failure.message;
  }
  const activeItems = items.filter((item) => !isBlankLine(item));
  const paymentError = !invoice && activeItems.length > 0 && totals?.tip < 0
    ? 'Tổng Thu phải lớn hơn hoặc bằng Tổng thành tiền.' : '';
  const canSave = !locked && !customerOpen && !calculationError && !paymentError &&
    customers.some((customer) => customer.id === customerId) &&
    employees.some((employee) => employee.id === employeeId) &&
    activeItems.length > 0 && activeItems.every((item) =>
      productMap.has(item?.product_id) && Number.isSafeInteger(item?.quantity) && item.quantity > 0);

  function finish(values) {
    if (!canSave) return;
    save({
      date: source?.date || localDateTime(), customer_id: values.customer_id, employee_id: values.employee_id, total_received: values.total_received ?? 0,
      items: values.items.filter((item) => !isBlankLine(item)).map((item) => {
        const product = productMap.get(item.product_id);
        return { product_id: item.product_id, quantity: item.quantity, price: product.price, employee_discount: product.employee_discount };
      }),
    });
  }

  const summary = () => <Table.Summary fixed="bottom">
    <Table.Summary.Row>
      <Table.Summary.Cell index={0} colSpan={4} className="checkout-total-label">Tổng cộng</Table.Summary.Cell>
      <Table.Summary.Cell index={4}>
        <span className="checkout-total checkout-total-amount" aria-label="Tổng thành tiền">{totals ? currency.format(totals.amount) : ''}</span>
      </Table.Summary.Cell>
      <Table.Summary.Cell index={5}>
        <span className="checkout-total checkout-total-discount" aria-label="Tổng chiết khấu nhân viên">{totals ? currency.format(totals.employee_discount_amount) : ''}</span>
      </Table.Summary.Cell>
      <Table.Summary.Cell index={6} />
    </Table.Summary.Row>
  </Table.Summary>;

  return (
    <Card className="panel records-panel checkout-panel" role="region" aria-label="Tính tiền">
      <Form form={form} onFinish={finish} initialValues={{ total_received: 0, items: [{}] }} layout="vertical" disabled={locked}>
        <div className="checkout-fields">
          <div className="checkout-date"><span>Ngày:</span><span aria-label="Ngày">{displayDateTime(invoice?.date || source?.date || localDateTime())}</span>
            {invoice?.cancelled_at && <Tag color="red">Đã hủy lúc {displayDateTime(invoice.cancelled_at)}</Tag>}
            {invoice && <span className="checkout-invoice-id">Mã số: {invoice.id}</span>}
            {!invoice && source && <span className="checkout-invoice-id">Tạo lại từ #{source.id} (đã hủy)</span>}</div>
          <div className="checkout-people">
          <div className="checkout-customer">
            <Form.Item label="Khách hàng" name={invoice ? undefined : 'customer_id'}
              rules={invoice ? undefined : [{ required: true, message: 'Chọn khách hàng.' }, {
                validator: (_rule, value) => !value || customers.some((item) => item.id === value)
                  ? Promise.resolve() : Promise.reject(new Error('Khách hàng không còn tồn tại.')),
              }]}>
              <Select aria-label="Khách hàng" showSearch={{ filterOption }} placeholder="Chọn khách hàng"
                options={invoice ? [{ value: 'saved', label: customerLabel(invoice.customer.name, invoice.customer.phone) }]
                  : customers.map((customer) => ({ value: customer.id, label: customerLabel(customer.name, customer.phone) }))}
                {...(invoice && { value: 'saved' })} loading={loading} />
            </Form.Item>
            <Button type="link" disabled={locked} onClick={() => setCustomerOpen(true)} className="checkout-customer-link">Thêm khách mới</Button>
          </div>
          <Form.Item label="Tổng Thu" name={invoice ? undefined : 'total_received'}
            rules={invoice ? undefined : [{ type: 'integer', min: 0, max: Number.MAX_SAFE_INTEGER, message: 'Tổng Thu phải là số nguyên không âm.' }]}>
            <InputNumber aria-label="Tổng Thu" step={100000} className="checkout-received"
              {...(invoice && { value: invoice.total_received })}
              formatter={(value) => value == null ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
              parser={(value) => value?.replace(/,/g, '') ?? ''} />
          </Form.Item>
          <Form.Item label="Nhân viên phục vụ" name={invoice ? undefined : 'employee_id'}
            rules={invoice ? undefined : [{ required: true, message: 'Chọn nhân viên phục vụ.' }, {
              validator: (_rule, value) => !value || employees.some((item) => item.id === value)
                ? Promise.resolve() : Promise.reject(new Error('Nhân viên không còn tồn tại.')),
            }]}>
            <Select aria-label="Nhân viên phục vụ" showSearch={{ filterOption }} placeholder="Chọn nhân viên"
              options={invoice ? [{ value: 'saved', label: invoice.employee.name }] : options(employees)}
              {...(invoice && { value: 'saved' })} loading={loading} />
          </Form.Item>
          </div>
        </div>
        {catalogError && !invoice && <Alert className="records-notice" type="error" role="alert" showIcon title={catalogError}
          action={<Button disabled={loading || busy} onClick={() => load()}>Tải lại danh mục</Button>} />}
        {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
          action={<Button disabled={loading || busy} onClick={() => load()}>Tải lại danh mục</Button>} />}
        {calculationError && <Alert className="records-notice" type="error" role="alert" showIcon title={calculationError} />}
        {paymentError && <Alert className="records-notice" type="error" role="alert" showIcon title={paymentError} />}
        {message && <Alert className="records-notice" type="success" role="status" showIcon title={message}
          closable={{ onClose: dismissMessage, 'aria-label': 'Đóng thông báo' }} />}
        <Form.List name="items">
          {(fields, { remove }) => {
            const rows = invoice
              ? invoice.items.map((item, index) => ({ ...item, index }))
              : fields.map((field) => ({ ...calculated[field.name], id: field.key, index: field.name }));
            const columns = [
              { title: 'STT', width: 60, render: (_value, item) => item.index + 1 },
              {
                title: 'Sản phẩm', width: 280,
                render: (_value, item) => invoice ? (
                  <Select disabled aria-label={`Sản phẩm dòng ${item.index + 1}`} value="saved"
                    options={[{ value: 'saved', label: item.product_name }]} className="checkout-product" />
                ) : (
                  <Form.Item name={[item.index, 'product_id']} rules={[{ required: !isBlankLine(items[item.index]), message: 'Chọn sản phẩm.' }, {
                    validator: (_rule, value) => !value || productMap.has(value)
                      ? Promise.resolve() : Promise.reject(new Error('Sản phẩm không còn tồn tại.')),
                  }]}>
                    <Select aria-label={`Sản phẩm dòng ${item.index + 1}`} showSearch={{ filterOption }} allowClear
                      onChange={(value) => {
                        if (value == null || items[item.index]?.product_id == null) {
                          form.setFieldValue(['items', item.index, 'quantity'], value == null ? null : 1);
                        }
                      }}
                      options={options([...products].sort((a, b) =>
                        Number(/\bcombo\b/i.test(b.name)) - Number(/\bcombo\b/i.test(a.name)) ||
                        a.price - b.price
                      ))} placeholder="Chọn sản phẩm" />
                  </Form.Item>
                ),
              },
              {
                title: 'Giá', width: 116,
                render: (_value, item) => <Input disabled className="checkout-price" aria-label={`Giá dòng ${item.index + 1}`}
                  value={item.price === undefined ? '' : currency.format(item.price)} />,
              },
              {
                title: 'Số lượng', width: 76,
                render: (_value, item) => invoice ? (
                  <InputNumber disabled aria-label={`Số lượng dòng ${item.index + 1}`} value={item.quantity} className="checkout-quantity" />
                ) : (
                  <Form.Item name={[item.index, 'quantity']} rules={[
                    { required: !isBlankLine(items[item.index]), type: 'integer', min: 1, max: Number.MAX_SAFE_INTEGER, message: 'Nhập số lớn hơn 0' },
                  ]}>
                    <InputNumber aria-label={`Số lượng dòng ${item.index + 1}`} step={1} className="checkout-quantity"
                      disabled={locked || items[item.index]?.product_id == null} />
                  </Form.Item>
                ),
              },
              {
                title: 'Thành tiền', width: 176,
                render: (_value, item) => <Input disabled className="checkout-amount" aria-label={`Thành tiền dòng ${item.index + 1}`}
                  value={item.amount === undefined ? '' : currency.format(item.amount)} />,
              },
              {
                title: 'Chiết khấu nhân viên', width: 136,
                render: (_value, item) => <Input disabled className="checkout-discount" aria-label={`Chiết khấu nhân viên dòng ${item.index + 1}`}
                  value={item.employee_discount_amount === undefined ? '' : currency.format(item.employee_discount_amount)} />,
              },
              {
                title: '', width: 60,
                render: (_value, item) => <Button icon={removeIcon} disabled={locked}
                  aria-label={`Xóa dòng ${item.index + 1}`} title={`Xóa dòng ${item.index + 1}`} onClick={() => remove(item.index)} />,
              },
            ];
            return (
              <DataTable columns={columns} rows={rows} loading={loading && !invoice} label="Bảng tính tiền"
                emptyText="Chưa có dòng sản phẩm." scrollWidth={904} summary={summary} bordered />
            );
          }}
        </Form.List>
        <div className="checkout-tip" aria-label="Tip">
          {totals ? `Tip: ${currency.format(totals.tip)}` : ''}
        </div>
        <div className="checkout-save">
          {invoice ? <>
              {invoice.cancelled_at
                ? <Button key="recreate" disabled={busy} onClick={() => recreate()}>Tạo lại</Button>
                : <Popconfirm title="Hủy hóa đơn này và tạo lại?"
                    description="Hóa đơn bị hủy sẽ không được tính vào thống kê. Bạn muốn tiếp tục không?"
                    okText="Xác nhận" cancelText="Không" onConfirm={cancelAndRecreate}
                    okButtonProps={{ danger: true, disabled: false }} cancelButtonProps={{ disabled: false }}>
                    <Button key="cancel" danger disabled={busy} loading={busy}>Hủy và tạo lại</Button>
                  </Popconfirm>}
              <Button key="new" disabled={busy} onClick={() => startNew()}>Hóa đơn mới</Button>
            </>
            : <Button key="save" type="primary" htmlType="submit" loading={busy} disabled={!canSave}>Lưu hóa đơn</Button>}
        </div>
      </Form>
      {customerOpen && <CustomerCreateModal onCancel={() => setCustomerOpen(false)} onCreated={(customer) => {
        addCustomer(customer);
        form.setFieldValue('customer_id', customer.id);
        setCustomerOpen(false);
      }} />}
    </Card>
  );
}
