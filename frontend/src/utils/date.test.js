import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayDate, isBirthDate, isDateOnly, localToday, displayDateTime, isLocalDateTime, localDateTime } from './date.js';

test('birth dates accept today and valid past dates, not future or invalid calendar dates', () => {
  for (const value of [localToday(), '1000-01-01', '2000-02-29']) assert.equal(isBirthDate(value), true);
  for (const value of ['9999-12-31', '2001-02-29', '2000-04-31', '2000-01-01T00:00:00', '', null, 2000]) {
    assert.equal(isBirthDate(value), false);
  }
});

test('date-only helpers preserve local calendar dates and reject invalid dates', () => {
  assert.equal(localToday(new Date(2024, 0, 2, 0, 15)), '2024-01-02');
  assert.equal(localToday(new Date(2024, 11, 31, 23, 45)), '2024-12-31');
  assert.equal(displayDate('2024-02-29'), '29/02/2024');
  assert.equal(displayDate(null), '');
  assert.equal(displayDate(''), '');
  for (const value of ['2024-02-29', '1000-01-01', '9999-12-31']) assert.equal(isDateOnly(value), true);
  for (const value of [null, '', '2023-02-29', '2024-04-31', '2024-13-01', '2024-01-00', '2024-1-2', '0000-01-01', '2024-01-01T00:00:00Z']) {
    assert.equal(isDateOnly(value), false);
  }
});

test('customer datetime helpers preserve local wall-clock seconds without timezone shifts', () => {
  assert.equal(localDateTime(new Date(2026, 9, 10, 19, 33, 40)), '2026-10-10T19:33:40');
  assert.equal(localDateTime(new Date(2024, 0, 2, 0, 5, 9)), '2024-01-02T00:05:09');
  assert.equal(displayDateTime('2024-02-29T23:15:42'), '29/02/2024 23:15:42');
  assert.equal(displayDateTime('2024-02-29T23:15'), '29/02/2024 23:15');
  assert.equal(displayDateTime(null), '');
  for (const value of ['2024-02-29T23:15:42', '1000-01-01T00:00', '9999-12-31T23:59:59']) {
    assert.equal(isLocalDateTime(value), true);
  }
  for (const value of [null, '', '2023-02-29T12:30', '2024-01-01T24:00', '2024-01-01T23:60',
    '2024-01-01T23:59:60', '2024-02-29T00:00Z', '2024-02-29T00:00:00+07:00', '2024-02-29']) {
    assert.equal(isLocalDateTime(value), false);
  }
});
