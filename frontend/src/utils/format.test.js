import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currency, searchable } from './format.js';

test('search normalizes Vietnamese accents and formatted package values', () => {
  assert.equal(searchable('GỘI ĐẦU DƯỠNG SINH'), 'goi dau duong sinh');
  assert.equal(searchable('15% (15,000đ)'), '15% (15,000d)');
  assert.ok(searchable(currency.format(150000)).includes('150.000'));
});
