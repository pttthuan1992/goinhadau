import React, { useEffect, useRef, useState } from 'react';
import { Alert, ConfigProvider, Modal, Popover } from 'antd';
import { session, tokenKey } from '../api/auth.js';
import { submitBookingRequest } from '../api/bookingRequests.js';
import signature from '../resource/img/signature.png';
import room from '../resource/img/background/bg6.jpg';
import products from '../resource/img/background/bg4.jpg';
import storefront from '../resource/img/background/front.jpg';
import messengerIcon from '../resource/img/messenger-icon.png';
import zaloIcon from '../resource/img/zalo-icon.png';
import quickWash from '../resource/img/menu/goi-voi-vang.jpg';
import relaxingWash from '../resource/img/menu/goi-thu-gian.jpg';
import nourishingWash from '../resource/img/menu/goi-duong-sinh.jpg';
import therapyWash from '../resource/img/menu/DVL.jpg';
import shoulderMassage from '../resource/img/menu/co-vai-gay.jpg';
import cuppingMassage from '../resource/img/menu/cao-gio-giac-hoi.jpg';
import oilMassage from '../resource/img/menu/body-tinh-dau.jpg';
import hotStoneMassage from '../resource/img/menu/body-da-nong.jpg';
import './CommercialPage.scss';

const combos = [
  {
    name: 'Gội vội vàng', time: 30, price: '59.000', image: quickWash,
    intro: 'Một khoảng nghỉ nhỏ, mái tóc nhẹ tênh.',
    steps: ['Khai nguyệt', 'Tẩy trang – rửa mặt', 'Gội lần 1, 2', 'Xả tóc – massage đầu', 'Sấy tóc – xịt dưỡng', 'Ngồi máy massage chân'],
  },
  {
    name: 'Gội thư giãn', time: 45, price: '99.000', image: relaxingWash,
    intro: 'Thả lỏng vai gáy, để ngày dài chậm lại.',
    steps: ['Khai nguyệt đầu', 'Chườm nóng', 'Thư giãn đầu – cổ – vai – gáy', 'Tẩy trang – rửa mặt', 'Gội lần 1, 2', 'Xả tóc', 'Sấy tóc – xịt dưỡng', 'Ngồi máy massage chân'],
  },
  {
    name: 'Gội dưỡng sinh', time: 60, price: '169.000', image: nourishingWash,
    intro: 'Chăm chút từ da đầu đến làn da.',
    gift: 'Tặng ngâm chân thảo dược trị giá 49.000đ',
    steps: ['Khai nguyệt đầu', 'Chườm nóng', 'Massage cổ – vai – gáy', 'Tẩy trang – rửa mặt', 'Massage mặt – đắp mặt nạ', 'Gội lần 1, 2', 'Rửa tai', 'Xả tóc – massage đầu', 'Sấy tóc – thoa tinh dầu', 'Ngồi máy massage chân'],
  },
  {
    name: 'Gội đầu liệu pháp', time: 120, price: '389.000', image: therapyWash,
    intro: 'Hai giờ dành riêng cho sự thư thái của bạn.',
    steps: ['Ngâm chân thảo dược', 'Massage body – cổ vai gáy', 'Khai nguyệt đầu', 'Tẩy trang – rửa mặt', 'Massage mặt – đắp mặt nạ', 'Tẩy tế bào chết mặt', 'Massage mặt', 'Đắp mặt nạ Ceramide tươi (không cần rửa mặt lại)', 'Gội lần 1, 2', 'Rửa tai', 'Chải cạnh thảo dược', 'Xả tóc – massage đầu', 'Sấy tóc – thoa tinh dầu', 'Ngồi máy massage chân'],
  },
];

const massages = [
  { name: 'Cổ vai gáy', price: '389.000', image: shoulderMassage, intro: 'Chăm sóc vùng cổ vai gáy, dành một khoảng nghỉ sau ngày dài.' },
  { name: 'Cạo gió giác hơi', price: '389.000', image: cuppingMassage, intro: 'Lựa chọn chăm sóc cơ thể với cạo gió và giác hơi.' },
  { name: 'Body thư giãn tinh dầu (Bé Thái)', time: 60, price: '249.000', image: oilMassage, intro: 'Thả lỏng cơ thể cùng tinh dầu.' },
  { name: 'Body đá nóng', time: 75, price: '289.000', image: hotStoneMassage, intro: 'Một khoảng nghỉ ấm áp với massage đá nóng.' },
];

const individualServices = [
  ['Tẩy tế bào chết da mặt', '', '29.000'],
  ['Tẩy tế bào chết da đầu', '', '49.000'],
  ['Ngâm chân thảo dược', '15 phút', '49.000'],
  ['Massage cổ – vai – gáy', '30 phút', '99.000'],
  ['Mặt nạ tế bào gốc Ceramide tươi', 'Giá gốc 99.000đ', '70.000'],
  ['Mặt nạ B5', '', '25.000'],
  ['Mặt nạ hữu cơ', '', '35.000'],
  ['Massage mặt', '15 phút', '59.000'],
  ['Giác hơi, đắp ngải cứu, chiếu đèn', '', '99.000'],
  ['Massage lưng đá nóng', '30 phút', '119.000'],
];

const address = '115 Bùi Điền, P. Chánh Hưng, TP.HCM';
const mapUrl = 'https://maps.app.goo.gl/Y68BhNJywDUkZHrd7';
const mapEmbedUrl = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d7839.79987313623!2d106.66649977849235!3d10.742194957431197!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x31752fbff53296a3%3A0xfd12fc5f4bb92f5d!2zVGnhu4dtIGfhu5lpIG5ow6AgROG6rXU!5e0!3m2!1svi!2sus!4v1792310441545!5m2!1svi!2sus';
const messengerUrl = 'https://m.me/61595232096157';

function Icon({ type }) {
  if (type === 'messenger' || type === 'zalo') {
    return <img className="commercial-channel-icon" src={type === 'messenger' ? messengerIcon : zaloIcon} alt="" aria-hidden="true" width="38" height="38" />;
  }
  const paths = {
    phone: <path d="m7 3 3 5-2 2a14 14 0 0 0 6 6l2-2 5 3-1 4C10 23 1 14 3 4Z" />,
    pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    leaf: <><path d="M20 3C8 2 2 7 5 15c8 5 15-1 15-12Z" /><path d="M3 21 15 9" /></>,
    arrow: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
    facebook: <path d="M14 22V13h3l1-4h-4V6c0-1 1-1 4-1V2h-3c-4 0-5 2-5 5v2H7v4h3v9" />,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[type]}</svg>;
}

export default function CommercialPage({ route }) {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [staffSignedIn, setStaffSignedIn] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const bookingPending = useRef(false);
  const bookingRequestId = useRef(null);

  useEffect(() => {
    let active = true;
    let generation = 0;
    async function checkSession() {
      const current = ++generation;
      setStaffSignedIn(false);
      setSessionError('');
      try {
        const token = window.localStorage.getItem(tokenKey);
        if (!token) return;
        await session();
        if (active && current === generation && token === window.localStorage.getItem(tokenKey)) setStaffSignedIn(true);
      } catch (failure) {
        if (active && current === generation && failure.status !== 401) setSessionError(failure.message);
      }
    }
    const storageChanged = (event) => {
      if (event.key === tokenKey || event.key === null) checkSession();
    };
    const loggedOut = () => {
      generation++;
      setStaffSignedIn(false);
      setSessionError('');
    };
    checkSession();
    window.addEventListener('storage', storageChanged);
    window.addEventListener('spa-logged-out', loggedOut);
    return () => {
      active = false;
      window.removeEventListener('storage', storageChanged);
      window.removeEventListener('spa-logged-out', loggedOut);
    };
  }, []);

  useEffect(() => {
    setContactOpen(false);
    document.getElementById(route)?.scrollIntoView({ block: 'start' });
  }, [route]);

  function openBooking() {
    setContactOpen(false);
    setSubmitted(false);
    setBookingError('');
    bookingRequestId.current = crypto.randomUUID();
    setBookingOpen(true);
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (bookingPending.current || submitted) return;
    const values = new FormData(event.currentTarget);
    bookingPending.current = true;
    setBookingBusy(true);
    setBookingError('');
    try {
      await submitBookingRequest({
        request_id: bookingRequestId.current,
        name: values.get('name').trim(),
        phone: values.get('phone').trim(),
      });
      setSubmitted(true);
    } catch (failure) {
      setBookingError(failure.message);
    } finally {
      bookingPending.current = false;
      setBookingBusy(false);
    }
  }

  return (
    <ConfigProvider theme={{ token: { colorPrimary: '#1e3e1b', colorText: '#1e3e1b', colorBgElevated: '#f5f4e9', fontFamily: 'Arial, sans-serif', borderRadius: 12, fontWeightStrong: 600 } }}>
      <div className="commercial-page">
        <a className="commercial-skip" href="#dich-vu">Đến phần dịch vụ</a>
        <header className="commercial-header">
          <a href="#trang-chu" className="commercial-logo" aria-label="Tiệm Gội Nhà Dậu – Trang chủ">
            <img src={signature} alt="Tiệm Gội Nhà Dậu" width="80" height="80" />
          </a>
          <nav aria-label="Điều hướng chính">
            <a href="#trang-chu" aria-current={route === 'trang-chu' ? 'page' : undefined}>Trang chủ</a>
            <a href="#dich-vu" aria-current={route === 'dich-vu' ? 'page' : undefined}>Dịch vụ</a>
            <a href="#tin-tuc" aria-current={route === 'tin-tuc' ? 'page' : undefined}>Tin tức</a>
            <a href="#lien-he" aria-current={route === 'lien-he' ? 'page' : undefined}>Liên hệ</a>
          </nav>
        </header>

        <main>
          <section id="trang-chu" className="commercial-hero" aria-labelledby="hero-title">
            <img className="hero-photo" src={room} alt="Không gian ấm áp, yên tĩnh tại Tiệm Gội Nhà Dậu" fetchPriority="high" />
            <div className="hero-content">
              <h1 id="hero-title">MỘT CHÚT BÌNH YÊN,<br />DÀNH RIÊNG CHO BẠN</h1>
              <p className="hero-description">Đầu căng, vai gáy mỏi, lưng nặng hay tóc nhanh bết? Ghé Tiệm Gội Nhà Dậu để được làm sạch da đầu, thư giãn cơ thể và tận hưởng sự chăm sóc tận tâm trong không gian ấm áp.</p>
              <div className="hero-actions">
                <a className="commercial-text-link" href="#dich-vu">Khám phá dịch vụ <span aria-hidden="true">↗</span></a>
              </div>
            </div>
            <a className="hero-scroll" href="#dich-vu">CHẬM LẠI MỘT CHÚT <span aria-hidden="true">↓</span></a>
            <span className="hero-side-note" aria-hidden="true">TIỆM GỘI NHÀ DẬU / MỘT CHỐN THẢNH THƠI</span>
          </section>

          <div className="commercial-values" aria-label="Giá trị của tiệm">
            <span><Icon type="leaf" /> Chăm sóc tận tâm</span>
            <span>Không gian ấm áp</span>
            <span>Giá rõ ràng, dễ lựa chọn</span>
            <span>Một khoảng nghỉ cho chính mình</span>
          </div>

          <section id="dich-vu" className="commercial-services commercial-section" aria-labelledby="services-title">
            <div className="section-heading">
              <div><p className="commercial-eyebrow">DỊCH VỤ NHÀ DẬU</p><h2 id="services-title">Chọn một chút <em>thảnh thơi.</em></h2></div>
              <p>Gội đầu dưỡng sinh khu vực Quận 8 tại Tiệm Gội Nhà Dậu. Từ 30 phút làm mới mái tóc đến 120 phút chăm sóc trọn vẹn, với combo từ 59.000đ.</p>
            </div>
            <div className="combo-grid combo-grid-wash">
              {combos.map((combo, index) => (
                <article className={`combo-card combo-card-${index + 1}`} key={combo.name}>
                  <div className="combo-photo" style={{ backgroundImage: `url(${combo.image})` }} role="img" aria-label={`Trải nghiệm ${combo.name.toLowerCase()}`}>
                    <span className="combo-label">COMBO 0{index + 1}</span>
                    <span className="combo-time">{combo.time} phút</span>
                  </div>
                  <div className="combo-content">
                    <h3>{combo.name}</h3>
                    <p>{combo.intro}</p>
                    <div className="combo-price">{combo.price}<span>đ / lượt</span></div>
                    {combo.gift && <p className="service-gift"><Icon type="leaf" /><span>{combo.gift}</span></p>}
                    <details>
                      <summary>Xem các bước chăm sóc</summary>
                      <ol>{combo.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                    </details>
                    <button className="combo-book" onClick={openBooking} aria-label={`Liên hệ đặt lịch ${combo.name.toLowerCase()}`}>Chọn khoảng nghỉ này <Icon type="arrow" /></button>
                  </div>
                </article>
              ))}
              <article className="combo-card combo-card-special" aria-labelledby="special-combo-title">
                <div className="combo-photo" style={{ backgroundImage: `url(${nourishingWash})` }} role="img" aria-label="Gội dưỡng sinh và massage cổ vai gáy">
                  <span className="combo-label">ƯU ĐÃI ĐẶC BIỆT</span>
                </div>
                <div className="combo-content">
                  <h3 id="special-combo-title">Combo đặc biệt</h3>
                  <p>Combo 03 Gội dưỡng sinh (169.000đ) + Massage cổ vai gáy (99.000đ)</p>
                  <del className="combo-original-price">268.000đ</del>
                  <div className="combo-price">249.000<span>đ / lượt</span></div>
                  <p className="service-gift"><Icon type="leaf" /><span>Tặng thêm mặt nạ Ceramide trị giá 70.000đ</span></p>
                  <button className="combo-book" onClick={openBooking} aria-label="Đặt lịch combo đặc biệt">Chọn combo đặc biệt <Icon type="arrow" /></button>
                </div>
              </article>
            </div>

            <div className="massage-services" aria-labelledby="massage-title">
              <div className="section-heading"><h3 id="massage-title">Massage body</h3></div>
              <div className="combo-grid">
                {massages.map((massage) => (
                  <article className="combo-card massage-card" key={massage.name}>
                    <div className="combo-photo" style={{ backgroundImage: `url(${massage.image})` }} role="img" aria-label={massage.name}>
                      {massage.time && <span className="combo-time">{massage.time} phút</span>}
                    </div>
                    <div className="combo-content">
                      <h3>{massage.name}</h3>
                      <p>{massage.intro}</p>
                      <div className="combo-price">{massage.price}<span>đ / lượt</span></div>
                      <button className="combo-book" onClick={openBooking} aria-label={`Liên hệ đặt lịch ${massage.name.toLowerCase()}`}>Chọn liệu trình này <Icon type="arrow" /></button>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div className="individual-services">
              <div className="individual-intro"><Icon type="leaf" /><p className="commercial-eyebrow">THÊM MỘT CHÚT YÊU THƯƠNG</p><h3>Dịch vụ lẻ</h3><p>Lắng nghe cơ thể, chọn thêm điều bạn cần.</p></div>
              <dl className="individual-list">
                {individualServices.map(([name, note, price]) => (
                  <div key={name}><dt>{name}{note && <small>{note}</small>}</dt><dd>{price}đ</dd></div>
                ))}
              </dl>
            </div>
          </section>

          <section className="commercial-story" aria-labelledby="story-title">
            <div className="story-image"><img src={products} alt="Góc cây xanh và sản phẩm chăm sóc tóc tại tiệm" loading="lazy" width="1500" height="2000" /></div>
            <div className="story-content">
              <p className="commercial-eyebrow">GHÉ DẬU, ĐỂ MÌNH CHĂM</p>
              <h2 id="story-title">Không cần vội.<br /><em>Ở đây, cứ thả lỏng.</em></h2>
              <p>Có những ngày, điều mình cần chỉ là một mái tóc sạch, đôi vai được nâng niu và một nơi đủ yên để nghỉ ngơi.</p>
              <p>Nhà Dậu dành cho bạn một khoảng dừng ấm áp, với những bước chăm sóc nhẹ nhàng, chỉn chu từ đầu đến chân.</p>
              <button className="commercial-button" onClick={openBooking}>Dành thời gian cho mình <Icon type="arrow" /></button>
            </div>
          </section>

          <section className="commercial-invitation" aria-labelledby="invitation-title">
            <Icon type="leaf" /><p className="commercial-eyebrow">HẸN BẠN MỘT NGÀY THẬT NHẸ</p>
            <h2 id="invitation-title">Việc còn nhiều.<br /><em>Nhưng mình cũng cần được thương.</em></h2>
            <p>Để lại lời nhắn cho một khoảng nghỉ sắp tới.</p>
          </section>
          <section id="tin-tuc" className="commercial-section" aria-labelledby="news-title">
            <div className="section-heading">
              <h2 id="news-title">Tin tức</h2>
            </div>
            <p>Các tin tức mới từ Nhà Dậu sẽ sớm được cập nhật.</p>
          </section>
        </main>

        <footer id="lien-he" className="commercial-footer">
          <div className="footer-grid">
            <div className="footer-contact">
              <a className="footer-address" href={mapUrl} target="_blank" rel="noopener noreferrer"><Icon type="pin" /><span>{address}</span></a>
              <div className="contact-links">
                <div className="contact-phones">
                  <Icon type="phone" />
                  <a href="tel:0388826261">0388826261</a>
                  <span aria-hidden="true">-</span>
                  <a href="tel:0777884868">0777884868</a>
                </div>
                <a href="https://zalo.me/0388826261" target="_blank" rel="noopener noreferrer"><Icon type="zalo" /><span>Zalo</span></a>
                <a href={messengerUrl} target="_blank" rel="noopener noreferrer"><Icon type="messenger" /><span>Messenger</span></a>
              </div>
              <img className="footer-storefront" src={storefront} alt="Mặt tiền Tiệm Gội Nhà Dậu tại 115 Bùi Điền" loading="lazy" width="1500" height="2000" />
            </div>
            <iframe title="Bản đồ đến Tiệm Gội Nhà Dậu" src={mapEmbedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
          </div>
          {sessionError && <Alert type="error" role="alert" title={sessionError} />}
          <div className="footer-bottom"><span>© {new Date().getFullYear()} Tiệm Gội Nhà Dậu. Chăm sóc bằng sự tận tâm.</span><a href={staffSignedIn ? '#tinh-tien' : '#dang-nhap'}>Dành cho nhân viên ↗</a></div>
        </footer>
        <Popover trigger="click" placement="topRight" open={contactOpen} onOpenChange={setContactOpen}
          content={<div id="commercial-contact-options" className="commercial-contact-list" role="group" aria-label="Liên hệ đặt lịch">
            <a href={messengerUrl} target="_blank" rel="noopener noreferrer" onClick={() => setContactOpen(false)}>
              <Icon type="messenger" />
              <span>Messenger</span>
            </a>
            <a href="https://zalo.me/0388826261" target="_blank" rel="noopener noreferrer" onClick={() => setContactOpen(false)}>
              <Icon type="zalo" /><span>Zalo</span>
            </a>
            <a href="tel:0388826261" onClick={() => setContactOpen(false)}>
              <span className="contact-channel contact-phone"><Icon type="phone" /></span><span>Gọi điện</span>
            </a>
            <button onClick={openBooking}>
              <span className="contact-channel contact-phone"><Icon type="arrow" /></span><span>Để lại thông tin</span>
            </button>
          </div>}>
          <button className="commercial-floating-book" aria-expanded={contactOpen} aria-controls="commercial-contact-options">
            <Icon type="phone" /> Liên hệ đặt lịch
          </button>
        </Popover>

        <Modal title="Hãy để chúng mình chăm sóc bạn" open={bookingOpen} onCancel={() => { if (!bookingPending.current) setBookingOpen(false); }} closable={!bookingBusy} mask={{ closable: !bookingBusy }} keyboard={!bookingBusy} footer={null} destroyOnHidden className="commercial-modal" closeIcon={<span aria-label="Đóng">×</span>}>
          <p>Để lại thông tin để trải nghiệm tại tiệm gội nhà Dậu</p>
          <form onSubmit={submitBooking} aria-busy={bookingBusy}>
            <label htmlFor="booking-name">Họ và tên</label>
            <input id="booking-name" name="name" autoComplete="name" placeholder="Tên của bạn" required maxLength={100} pattern=".*\S.*" title="Vui lòng nhập họ và tên, không chỉ khoảng trắng." disabled={bookingBusy || submitted} autoFocus />
            <label htmlFor="booking-phone">Số điện thoại</label>
            <input id="booking-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="Số điện thoại của bạn" required maxLength={20} pattern="(?:0[35789][0-9]{8}|\+84[35789][0-9]{8})" title="Nhập số di động Việt Nam gồm 10 chữ số hoặc bắt đầu bằng +84." disabled={bookingBusy || submitted} />
            {bookingError && <Alert type="error" role="alert" title={bookingError} />}
            {submitted && <Alert type="success" role="status" title="Tiệm đã nhận thông tin của bạn và sẽ liên hệ để xác nhận lịch hẹn." />}
            <div className="booking-actions"><button className="commercial-button" type="submit" disabled={bookingBusy || submitted}>{bookingBusy ? 'Đang gửi…' : 'Để lại thông tin'}</button><button className="booking-cancel" type="button" disabled={bookingBusy} onClick={() => setBookingOpen(false)}>{submitted ? 'Đóng' : 'Hủy bỏ'}</button></div>
          </form>
        </Modal>
      </div>
    </ConfigProvider>
  );
}
