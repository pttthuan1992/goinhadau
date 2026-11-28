import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currency, customerLabel, searchable } from './format.js';

test('search normalizes Vietnamese accents and formatted package values', () => {
  assert.equal(searchable('GỘI ĐẦU DƯỠNG SINH'), 'goi dau duong sinh');
  assert.equal(searchable('15% (15,000đ)'), '15% (15,000d)');
  assert.ok(searchable(currency.format(150000)).includes('150.000'));
});

test('customer labels display phone numbers and remain searchable by name or phone', () => {
  const label = customerLabel('C.Mai', '0981234567');
  assert.equal(label, 'C.Mai - 0981234567');
  assert.ok(searchable(label).includes(searchable('mai')));
  assert.ok(searchable(label).includes(searchable('098123')));
  assert.equal(customerLabel('C.Mai', ''), 'C.Mai');
  assert.equal(customerLabel('C.Mai', null), 'C.Mai');
  assert.equal(customerLabel('C.Mai'), 'C.Mai');
});
