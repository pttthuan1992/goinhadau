import React from 'react';
import { Form, Input } from 'antd';
import { isBirthDate, isLocalDateTime } from '../utils/date.js';
import LocalDatePicker from './LocalDatePicker.jsx';

export const customerRules = {
  name: [{ required: true, whitespace: true, max: 255, message: 'Nhập họ tên khách hàng (tối đa 255 ký tự).' }],
  phone: [{ max: 32, message: 'Số điện thoại tối đa 32 ký tự.' }],
  birth_date: [{
    validator: (_rule, value) => !value || isBirthDate(value)
      ? Promise.resolve() : Promise.reject(new Error('Ngày sinh phải hợp lệ và không ở tương lai.')),
  }],
  registration_date: [{
    validator: (_rule, value) => !value || isLocalDateTime(value)
      ? Promise.resolve() : Promise.reject(new Error('Ngày đăng ký không hợp lệ.')),
  }],
};

export default function CustomerFields() {
  return <>
    <Form.Item label="Họ tên" name="name" rules={customerRules.name}>
      <Input autoFocus aria-label="Họ tên" maxLength={255} />
    </Form.Item>
    <Form.Item label="Số điện thoại" name="phone" rules={customerRules.phone}>
      <Input type="tel" aria-label="Số điện thoại" maxLength={32} />
    </Form.Item>
    <Form.Item label="Ngày sinh" name="birth_date" rules={customerRules.birth_date}>
      <LocalDatePicker aria-label="Ngày sinh" birthDate />
    </Form.Item>
    <Form.Item label="Ngày đăng ký" name="registration_date" rules={customerRules.registration_date}>
      <LocalDatePicker aria-label="Ngày đăng ký" withTime />
    </Form.Item>
  </>;
}
