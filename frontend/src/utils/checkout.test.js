import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBlankLine, lineAmounts, totalAmounts } from './checkout.js';

test('only entirely blank invoice rows are excluded from saving', () => {
  for (const item of [undefined, {}, { quantity: null }, { product_id: undefined, quantity: null }]) {
    assert.equal(isBlankLine(item), true);
  }
  for (const item of [{ product_id: 1 }, { quantity: 1 }, { quantity: 2 }, { quantity: 0 }, { quantity: -1 },
    { product_id: 1, quantity: null }, { product_id: 1, quantity: 2 }]) {
    assert.equal(isBlankLine(item), false);
  }
});

test('tip is received minus product total and commission excludes tip', () => {
  const lines = [lineAmounts(100000, 1, 15)];
  assert.deepEqual(totalAmounts(lines, 500000), { amount: 100000, tip: 400000, employee_discount_amount: 15000 });
  assert.deepEqual(totalAmounts(lines, 100000), { amount: 100000, tip: 0, employee_discount_amount: 15000 });
  assert.deepEqual(totalAmounts(lines, 0), { amount: 100000, tip: -100000, employee_discount_amount: 15000 });
  assert.deepEqual(totalAmounts([], 5000), { amount: 0, tip: 5000, employee_discount_amount: 0 });
  for (const received of [-1, 0.5, '100', null, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => totalAmounts(lines, received), RangeError);
  }
  assert.deepEqual(totalAmounts(lines, Number.MAX_SAFE_INTEGER),
    { amount: 100000, tip: Number.MAX_SAFE_INTEGER - 100000, employee_discount_amount: 15000 });
});

test('checkout multiplies whole quantities, rounds commission per line and adds exact totals', () => {
  assert.deepEqual(lineAmounts(100000, 3, 15), { amount: 300000, employee_discount_amount: 45000 });
  assert.deepEqual(lineAmounts(5, 3, 10), { amount: 15, employee_discount_amount: 2 });
  assert.deepEqual(lineAmounts(0, 2, 100), { amount: 0, employee_discount_amount: 0 });
  assert.deepEqual(totalAmounts([lineAmounts(100000, 3, 15), lineAmounts(5, 3, 10)]),
    { amount: 300015, tip: -300015, employee_discount_amount: 45002 });
  assert.deepEqual(totalAmounts([]), { amount: 0, tip: 0, employee_discount_amount: 0 });
  assert.deepEqual(lineAmounts(1, Number.MAX_SAFE_INTEGER, 100),
    { amount: Number.MAX_SAFE_INTEGER, employee_discount_amount: Number.MAX_SAFE_INTEGER });
  for (const quantity of [null, 0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => lineAmounts(100, quantity, 15), RangeError);
  }
  assert.throws(() => lineAmounts(2, Number.MAX_SAFE_INTEGER, 15), /vượt giới hạn/);
  assert.throws(() => totalAmounts([lineAmounts(1, Number.MAX_SAFE_INTEGER, 0), lineAmounts(1, 1, 0)]), /vượt giới hạn/);
});
