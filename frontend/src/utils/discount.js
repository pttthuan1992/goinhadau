export function discountAmount(price, percent) {
  return Number((BigInt(price) * BigInt(percent) + 50n) / 100n);
}

export function discountText(price, percent) {
  return `${percent}% (${discountAmount(price, percent).toLocaleString('en-US')}đ)`;
}
