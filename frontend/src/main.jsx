import React from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import 'antd/dist/reset.css';
import App from './App.jsx';
import './styles.scss';

createRoot(document.getElementById('root')).render(
  <ConfigProvider locale={viVN} theme={{
    token: { fontFamily: '"Playfair Display", Georgia, serif', fontWeightStrong: 700 },
    components: {
      Layout: { bodyBg: '#dfdfdf', headerBg: '#dfdfdf', siderBg: '#10300e' },
      Menu: {
        darkItemBg: '#10300e', darkSubMenuItemBg: '#10300e',
        darkItemSelectedBg: '#f7f3ea', darkItemSelectedColor: '#10300e',
        darkItemColor: '#d4ddcc', itemHeight: 52, itemBorderRadius: 9,
      },
    },
  }}>
    <App />
  </ConfigProvider>,
);
