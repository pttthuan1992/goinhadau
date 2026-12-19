import React, { useEffect, useState } from 'react';
import { Alert, Button, Spin } from 'antd';
import AppLayout from './components/AppLayout.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import ManagementPage, { managementTabs } from './pages/ManagementPage.jsx';
import PromotionsPage from './pages/PromotionsPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import useHashRoute from './hooks/useHashRoute.js';
import useHealthCheck from './hooks/useHealthCheck.js';
import LoginPage from './pages/LoginPage.jsx';
import { logout, session, tokenKey } from './api/auth.js';
import CommercialPage from './pages/CommercialPage.jsx';

const pages = [
  { id: 'tinh-tien', title: 'Tính Tiền', component: CheckoutPage },
  { id: 'thong-ke', title: 'Thống Kê', component: ReportsPage },
  { id: 'quan-ly-tiem', title: 'Quản lý tiệm', component: ManagementPage },
  { id: 'khuyen-mai', title: 'Khuyến Mãi', component: PromotionsPage },
];

export default function App() {
  const route = useHashRoute('trang-chu');
  if (['trang-chu', 'dich-vu', 'tin-tuc', 'lien-he'].includes(route)) return <CommercialPage route={route} />;
  return <StaffApp />;
}

function StaffApp() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    const loggedOut = () => { active = false; setUser(null); setChecking(false); setError(''); };
    const storageChanged = (event) => {
      if (event.key === tokenKey || event.key === null) {
        active = false;
        setUser(null);
        setReload((value) => value + 1);
      }
    };
    window.addEventListener('spa-logged-out', loggedOut);
    window.addEventListener('storage', storageChanged);
    setChecking(true);
    setError('');
    async function restore() {
      try {
        const token = window.localStorage.getItem(tokenKey);
        if (token) {
          const saved = await session();
          if (active && token === window.localStorage.getItem(tokenKey)) setUser(saved);
        } else if (active) setUser(null);
      } catch (failure) {
        if (active && failure.status !== 401) setError(failure.message);
      } finally {
        if (active) setChecking(false);
      }
    }
    restore();
    return () => {
      active = false;
      window.removeEventListener('spa-logged-out', loggedOut);
      window.removeEventListener('storage', storageChanged);
    };
  }, [reload]);
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await logout();
      window.localStorage.removeItem(tokenKey);
      setUser(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  if (checking) return <main className="login-page" role="status" aria-label="Đang kiểm tra đăng nhập"><Spin /></main>;
  if (!user && error) return <main className="login-page"><Alert type="error" role="alert" title={error}
    action={<Button onClick={() => setReload((value) => value + 1)}>Tải lại</Button>} /></main>;
  if (!user) return <LoginPage onLoggedIn={setUser} />;
  return <AuthenticatedApp user={user} onLogout={signOut} logoutBusy={busy} error={error} />;
}

function AuthenticatedApp({ user, onLogout, logoutBusy, error }) {
  const route = useHashRoute();
  useEffect(() => {
    if (route === 'dang-nhap') window.location.replace('#tinh-tien');
  }, [route]);
  const connection = useHealthCheck();
  const tab = route.startsWith('quan-ly-tiem/') ? route.slice('quan-ly-tiem/'.length) : route;
  const managementRoute = route === 'quan-ly-tiem' || managementTabs.includes(tab);
  const invoiceId = route.startsWith('tinh-tien/') ? route.slice('tinh-tien/'.length) : null;
  const currentRoute = managementRoute ? 'quan-ly-tiem' : invoiceId || route === 'dang-nhap' ? 'tinh-tien' : route;
  const page = pages.find((item) => item.id === currentRoute);
  const Page = page?.component;

  return (
    <AppLayout pages={pages} route={currentRoute} title={page?.title}
      user={user} onLogout={onLogout} logoutBusy={logoutBusy}>
      {error && <Alert type="error" role="alert" title={error} showIcon />}
      {Page ? <Page activeTab={managementTabs.includes(tab) ? tab : managementTabs[0]} invoiceId={invoiceId} />
        : <Button href="#tinh-tien">Về trang Tính Tiền</Button>}
      {connection === 'error' && (
        <Alert type="error" role="alert" showIcon title="Không thể kết nối API / MySQL" />
      )}
    </AppLayout>
  );
}
