import React, { useState } from 'react';
import { Alert, Button, Card, Form, Input } from 'antd';
import { login, tokenKey } from '../api/auth.js';

export default function LoginPage({ onLoggedIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(values) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await login(values);
      window.localStorage.setItem(tokenKey, data.token);
      onLoggedIn(data.user);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <Card className="panel login-panel" title="Đăng Nhập">
        <Form layout="vertical" onFinish={submit} disabled={busy}>
          <Form.Item label="Tài khoản" name="username"
            rules={[{ required: true, message: 'Nhập tài khoản.' }]}>
            <Input autoFocus aria-label="Tài khoản" autoComplete="username" maxLength={10} />
          </Form.Item>
          <Form.Item label="Mật khẩu" name="password"
            rules={[{ required: true, message: 'Nhập mật khẩu.' }]}>
            <Input.Password aria-label="Mật khẩu" autoComplete="current-password" maxLength={256} />
          </Form.Item>
          {error && <Alert className="records-notice" type="error" role="alert" title={error} showIcon />}
          <Button type="primary" htmlType="submit" block loading={busy}>Đăng Nhập</Button>
        </Form>
      </Card>
    </main>
  );
}
