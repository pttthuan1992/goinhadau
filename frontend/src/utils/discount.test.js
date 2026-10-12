import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discountAmount, discountText } from './discount.js';

test('employee discount uses the package price and rounds to whole dong', () => {
  assert.equal(discountText(100000, 15), '15% (15,000đ)');
  assert.equal(discountText(200000, 15), '15% (30,000đ)');
  assert.equal(discountAmount(100000, 12), 12000);
  assert.equal(discountAmount(1, 50), 1);
  assert.equal(discountAmount(999999999999, 99), 989999999999);
  assert.equal(discountAmount(999999999999, 100), 999999999999);
  assert.equal(discountAmount(100000, 0), 0);
  assert.equal(discountAmount(0, 100), 0);
  assert.throws(() => discountAmount(100000, 12.25), RangeError);
});
