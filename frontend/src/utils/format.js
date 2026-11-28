export const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency', currency: 'VND', maximumFractionDigits: 0,
});

export const customerLabel = (name, phone) => phone ? `${name} - ${phone}` : name;

export const searchable = (value) => String(value).toLocaleLowerCase('vi')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
