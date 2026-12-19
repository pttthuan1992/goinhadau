import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';

test('public routes show the full Vietnamese menu without requiring a staff session', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const originalWindow = globalThis.window;
  try {
    const { default: App } = await server.ssrLoadModule('/src/App.jsx');
    for (const hash of ['', '#trang-chu', '#dich-vu', '#tin-tuc', '#lien-he']) {
      globalThis.window = { location: { hash } };
      const html = renderToStaticMarkup(React.createElement(App));
      assert.ok(html.includes('id="trang-chu"'));
      assert.ok(html.includes('id="dich-vu"'));
      assert.ok(html.includes('id="lien-he"'));
      assert.ok(html.includes('id="tin-tuc"'));
      assert.match(html, /href="#tin-tuc"[^>]*>Tin tức<\/a>\s*<a href="#lien-he"/);
      if (hash === '#tin-tuc') assert.match(html, /href="#tin-tuc" aria-current="page"/);
      assert.ok(!html.includes('footer-heading'));
      assert.equal((html.match(/class="combo-card combo-card-[1-4]"/g) || []).length, 4);
      assert.equal((html.match(/class="combo-card massage-card"/g) || []).length, 4);
      assert.ok(html.includes('<h3>Gội dưỡng sinh</h3>'));
      assert.ok(!html.includes('Gội đầu chuyên sâu'));
      assert.match(html, /<h3>Cổ vai gáy<\/h3>[\s\S]*?class="combo-price">389\.000/);
      assert.match(html, /<h3>Cạo gió giác hơi<\/h3>[\s\S]*?class="combo-price">389\.000/);
      assert.match(html, /<h3>Body thư giãn tinh dầu \(Bé Thái\)<\/h3>[\s\S]*?class="combo-price">249\.000/);
      assert.match(html, /<h3>Body đá nóng<\/h3>[\s\S]*?class="combo-price">289\.000/);
      assert.ok(!html.includes('Combo massage cổ vai gáy chuyên sâu'));
      assert.ok(html.includes('class="combo-card combo-card-special"'));
      assert.ok(html.includes('id="special-combo-title">Combo đặc biệt</h3>'));
      assert.match(html, /class="combo-original-price">268\.000đ<\/del>\s*<div class="combo-price">249\.000/);
      assert.ok(html.includes('Combo 03 Gội dưỡng sinh (169.000đ) + Massage cổ vai gáy (99.000đ)'));
      assert.ok(html.includes('Tặng thêm mặt nạ Ceramide trị giá 70.000đ'));
      assert.ok(html.includes('aria-label="Đặt lịch combo đặc biệt"'));
      assert.equal((html.match(/Tặng ngâm chân thảo dược trị giá 49\.000đ/g) || []).length, 1);
      assert.match(html, /class="service-gift"><svg[\s\S]*?<\/svg><span>Tặng ngâm chân thảo dược trị giá 49\.000đ<\/span>/);
      assert.equal((html.match(/class="individual-list"/g) || []).length, 1);
      assert.ok(html.includes('Giác hơi, đắp ngải cứu, chiếu đèn'));
      assert.ok(html.includes('119.000đ'));
      assert.ok(html.includes('Liên hệ đặt lịch'));
      assert.ok(html.includes('<h1 id="hero-title">MỘT CHÚT BÌNH YÊN,<br/>DÀNH RIÊNG CHO BẠN</h1>'));
      assert.equal((html.match(/MỘT CHÚT BÌNH YÊN/g) || []).length, 1);
      assert.ok(!html.includes('Thả lỏng hôm nay'));
      assert.ok(!html.includes('Gội đầu dưỡng sinh · Chăm sóc từ đầu đến chân'));
      assert.equal((html.match(/class="commercial-floating-book"/g) || []).length, 1);
      assert.ok(html.includes('aria-expanded="false"'));
      assert.ok(html.includes('aria-controls="commercial-contact-options"'));
      assert.ok(!html.includes('>Liên hệ đặt lịch '));
      assert.ok(!html.includes('Đang kiểm tra đăng nhập'));
      assert.ok(html.includes('href="https://zalo.me/0388826261"'));
      assert.ok(html.includes('href="https://m.me/61595232096157"'));
      assert.ok(html.includes('href="tel:0388826261"'));
      assert.ok(html.includes('href="tel:0777884868"'));
      assert.ok(html.includes('href="https://maps.app.goo.gl/Y68BhNJywDUkZHrd7"'));
      assert.ok(html.includes('src="https://www.google.com/maps/embed?pb=!1m18!'));
      assert.ok(html.includes('0x31752fbff53296a3%3A0xfd12fc5f4bb92f5d'));
      assert.ok(!html.includes('Xem đường đến tiệm'));
      assert.ok(html.includes('class="contact-phones"'));
      assert.match(html, /class="commercial-channel-icon" src="[^"]*zalo-icon\.png" alt="" aria-hidden="true" width="38" height="38"/);
      assert.match(html, /class="commercial-channel-icon" src="[^"]*messenger-icon\.png" alt="" aria-hidden="true" width="38" height="38"/);
      assert.ok(!html.includes('Liên kết tạm'));
      assert.ok(!html.includes('Nhắn Zalo'));
    }
    globalThis.window = { location: { hash: '#tinh-tien' } };
    const staff = renderToStaticMarkup(React.createElement(App));
    assert.ok(staff.includes('Đang kiểm tra đăng nhập'));
    assert.ok(!staff.includes('id="trang-chu"'));
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    await server.close();
  }
});

test('contact popover stacks direct links while footer contacts stay horizontal', async () => {
  const source = await readFile(new URL('./CommercialPage.jsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('./CommercialPage.scss', import.meta.url), 'utf8');
  assert.ok(source.includes("const messengerUrl = 'https://m.me/61595232096157'"));
  assert.match(source, /<a href=\{messengerUrl\} target="_blank" rel="noopener noreferrer"/);
  assert.ok(!source.includes('setContactPreview'));
  assert.ok(!source.includes('Liên kết sẽ được cập nhật'));
  assert.equal((source.match(/<Icon type="messenger" \/>/g) || []).length, 2);
  assert.equal((source.match(/<Icon type="zalo" \/>/g) || []).length, 2);
  assert.ok(!source.includes('contact-channel contact-messenger'));
  assert.ok(!source.includes('contact-channel contact-zalo'));
  assert.match(styles, /\.commercial-channel-icon\s*\{[^}]*width: 38px;[^}]*height: 38px;[^}]*object-fit: contain;/);
  assert.match(styles, /\.commercial-contact-list\s*\{[^}]*grid-template-columns: 1fr;/);
  assert.match(styles, /\.commercial-contact-list\s*\{[^}]*width: max-content;[^}]*max-width: calc\(100vw - 64px\);/);
  assert.match(styles, /\.commercial-footer\s*\{[^}]*padding: 20px 8%;/);
  assert.match(styles, /\.commercial-footer\s*\{[^}]*padding: 20px 24px;/);
  assert.ok(!styles.includes('> a { flex-direction: column;'));
  assert.match(styles, /\.contact-links\s*\{[^}]*display: flex;[^}]*margin: 8px 0;/);
  assert.match(source, /href="tel:0388826261">0388826261<\/a>\s*<span aria-hidden="true">-<\/span>\s*<a href="tel:0777884868">0777884868<\/a>/);
  assert.match(styles, /\.contact-phones\s*\{[^}]*display: flex;[^}]*white-space: nowrap/);
  assert.match(styles, /\.footer-storefront\s*\{[^}]*min-height: 240px;[^}]*flex: 1/);
});

test('booking form saves requests with the requested copy and links signed-in staff to checkout', async () => {
  const source = await readFile(new URL('./CommercialPage.jsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('title="Hãy để chúng mình chăm sóc bạn"'));
  assert.ok(source.includes('Để lại thông tin để trải nghiệm tại tiệm gội nhà Dậu'));
  assert.ok(!source.includes('Bản xem thử'));
  assert.ok(!source.includes('booking-demo'));
  assert.ok(source.includes("staffSignedIn ? '#tinh-tien' : '#dang-nhap'"));
  assert.ok(source.includes('}>Dành cho nhân viên ↗</a>'));
  assert.ok(!source.includes('Tính tiền ↗'));
  assert.ok(source.includes('await session()'));
  assert.ok(app.includes("if (route === 'dang-nhap') window.location.replace('#tinh-tien')"));
  assert.ok(source.includes('<form onSubmit={submitBooking}'));
  assert.ok(source.includes('await submitBookingRequest({'));
  assert.ok(source.includes('request_id: bookingRequestId.current'));
  assert.ok(source.includes('if (bookingPending.current || submitted) return'));
  assert.ok(source.includes('setBookingError(failure.message)'));
  assert.ok(source.includes('Tiệm đã nhận thông tin của bạn và sẽ liên hệ để xác nhận lịch hẹn.'));
});

test('homepage SEO uses the requested title, canonical, business data and a real sitemap', async () => {
  const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('<title>Gội Tiệm Gội Nhà Dậu | Gội đầu dưỡng sinh Quận 8</title>'));
  assert.ok(html.includes('<link rel="canonical" href="https://goinhadau.com/"'));
  const business = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(business['@type'], 'DaySpa');
  assert.equal(business.name, 'Tiệm Gội Nhà Dậu');
  assert.deepEqual(business.telephone, ['+84388826261', '+84777884868']);
  assert.ok(!business.openingHours && !business.aggregateRating);
  const robots = await readFile(new URL('../../public/robots.txt', import.meta.url), 'utf8');
  assert.ok(robots.includes('Sitemap: https://goinhadau.com/sitemap.xml'));
  const sitemap = await readFile(new URL('../../public/sitemap.xml', import.meta.url), 'utf8');
  assert.ok(sitemap.includes('<loc>https://goinhadau.com/</loc>'));
  assert.ok(!sitemap.includes('#'));
});
