import { discountAmount } from './discount.js';

export const isBlankLine = (item) => item?.product_id == null && item?.quantity == null;

export function lineAmounts(price, quantity, percent) {
  if (!Number.isSafeInteger(price) || price < 0 ||
      !Number.isSafeInteger(quantity) || quantity <= 0 ||
      !Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError('Giá, số lượng hoặc chiết khấu không hợp lệ.');
  }
  const amount = BigInt(price) * BigInt(quantity);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Thành tiền vượt giới hạn tính toán chính xác.');
  return { amount: Number(amount), employee_discount_amount: discountAmount(Number(amount), percent) };
}

export function totalAmounts(items, totalReceived = 0) {
  if (!Number.isSafeInteger(totalReceived) || totalReceived < 0) throw new RangeError('Tổng Thu phải là số nguyên không âm.');
  const amount = items.reduce((sum, item) => sum + BigInt(item.amount), 0n);
  const discount = items.reduce((sum, item) => sum + BigInt(item.employee_discount_amount), 0n);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER) || discount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Tổng tiền vượt giới hạn tính toán chính xác.');
  }
  return { amount: Number(amount), tip: Number(BigInt(totalReceived) - amount), employee_discount_amount: Number(discount) };
}
