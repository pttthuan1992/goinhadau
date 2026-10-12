import React, { useState } from 'react';
import { Alert, Button, Form, Modal } from 'antd';
import CustomerFields from './CustomerFields.jsx';
import useFormValid from '../hooks/useFormValid.js';
import { createCustomer } from '../api/customers.js';
import { localDateTime } from '../utils/date.js';

export default function CustomerCreateModal({ onCreated, onCancel }) {
  const [form] = Form.useForm();
  const valid = useFormValid(form);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(values) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const customer = await createCustomer({
        name: values.name, phone: values.phone || '', birth_date: values.birth_date || null,
        registration_date: values.registration_date || null,
      });
      onCreated(customer);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Thêm khách mới" footer={null} className="records-dialog"
      onCancel={() => { if (!busy) onCancel(); }} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
      <Form form={form} layout="vertical" disabled={busy} onFinish={save}
        initialValues={{ name: '', phone: '', birth_date: '', registration_date: localDateTime() }}>
        <CustomerFields />
        {error && <Alert className="records-notice" role="alert" type="error" showIcon title={error} />}
        <div className="table-actions">
          <Button htmlType="submit" disabled={!valid || busy} loading={busy}>Lưu thông tin</Button>
          <Button disabled={busy} onClick={onCancel}>Hủy bỏ</Button>
        </div>
      </Form>
    </Modal>
  );
}
