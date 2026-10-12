import assert from 'node:assert/strict';
import { test } from 'node:test';
import { employeeChartScale, filterInvoices, productPieSlices } from './invoiceReport.js';

test('invoice reports search saved display fields without accents', () => {
  const invoices = [
    {
      id: 1, date: '2024-03-01T00:00:00', customer_name: 'Đặng Ánh', employee_name: 'Nguyễn Mai',
      total_received: 220000, items: [
        { id: 1, product_name: 'Gội đầu', quantity: 2 },
        { id: 2, product_name: 'Massage', quantity: 1 },
      ],
    },
    {
      id: 2, date: '2024-02-29T23:59:59', customer_name: 'Khách khác', employee_name: 'Nhân viên khác',
      total_received: 50000, items: [],
    },
    {
      id: 3, date: '2024-03-01T23:59:59', customer_name: 'Khách mới', employee_name: 'Nguyễn Mai',
      total_received: 100000, items: [{ id: 3, product_name: 'Gội đầu', quantity: 1 }],
    },
  ];
  assert.deepEqual(filterInvoices(invoices, '   '), invoices);
  for (const query of ['DANG ANH', '  massage  ', '220000', '220.000', '01/03/2024 00:00:00']) {
    assert.deepEqual(filterInvoices(invoices, query).map((row) => row.id), [1]);
  }
  assert.deepEqual(filterInvoices(invoices, 'goi dau').map((row) => row.id), [1, 3]);
  assert.deepEqual(filterInvoices(invoices, 'nguyen mai').map((row) => row.id), [1, 3]);
  assert.deepEqual(filterInvoices([invoices[1]], 'goi dau'), []);
  assert.deepEqual(filterInvoices(invoices, 'missing'), []);
});

test('employee bar scales preserve proportions and exact ticks for zero and large aggregates', () => {
  assert.deepEqual(employeeChartScale([]).heights, []);
  const zero = employeeChartScale(['0', '0']);
  assert.deepEqual(zero.heights, [0, 0]);
  assert.deepEqual(zero.ticks.map((tick) => tick.value), ['0', '1', '2', '3', '4']);
  const counts = employeeChartScale(['1', '2', '4']);
  assert.deepEqual(counts.heights, [30, 60, 120]);
  assert.deepEqual(counts.ticks.map((tick) => tick.y), [142, 112, 82, 52, 22]);
  const money = employeeChartScale(['100000', '50000', '0']);
  assert.deepEqual(money.heights, [120, 60, 0]);
  assert.equal(money.ticks.at(-1).value, '100000');
  const large = employeeChartScale(['90071992547409932', '45035996273704966']);
  assert.deepEqual(large.heights, [120, 60]);
  assert.equal(large.ticks.at(-1).value, '90071992547409932');
  const odd = employeeChartScale(['5']);
  assert.deepEqual(odd.heights, [75]);
  assert.equal(odd.ticks.at(-1).value, '8');
});

test('bar charts show only zero and a rounded ceiling above the largest value', () => {
  for (const [maximum, ceiling] of [
    ['9', '10'], ['281000', '300000'], ['8020000', '9000000'], ['21500000', '30000000'],
    ['0', '1'], ['10', '20'], ['300000', '400000'], ['90071992547409932', '100000000000000000'],
  ]) {
    const scale = employeeChartScale(['0', maximum], true);
    assert.deepEqual(scale.ticks, [{ value: '0', y: 142 }, { value: ceiling, y: 22 }]);
    assert.equal(scale.heights[0], 0);
    assert.ok(BigInt(ceiling) > BigInt(maximum));
    assert.ok(scale.heights[1] >= 0 && scale.heights[1] < 120);
  }
  assert.deepEqual(employeeChartScale([], true).ticks, [{ value: '0', y: 142 }, { value: '1', y: 22 }]);
  assert.deepEqual(employeeChartScale(['150000', '300000'], true).heights, [45, 90]);
});

test('product pie slices cover exactly 100 percent and preserve large aggregate quantities', () => {
  assert.deepEqual(productPieSlices([]), []);
  const one = { product_key: 'id:1', product_name: 'Gội đầu', quantity: '90071992547409930' };
  assert.deepEqual(productPieSlices([one]), [{ ...one, start: 0, end: 100, labelX: 60, labelY: 60 }]);
  const slices = productPieSlices([
    { ...one, quantity: '6' }, { ...one, product_key: 'id:2', quantity: '3' },
    { ...one, product_key: 'id:3', quantity: '1' },
  ]);
  assert.deepEqual(slices.map(({ start, end }) => [start, end]), [[0, 60], [60, 90], [90, 100]]);
  const large = productPieSlices([one, { ...one, product_key: 'id:2', quantity: one.quantity }]);
  assert.deepEqual(large.map(({ start, end }) => [start, end]), [[0, 50], [50, 100]]);
  assert.equal(large[0].labelX, 96);
  assert.equal(large[1].labelX, 24);
  for (const slice of slices) {
    assert.ok(Math.abs(Math.hypot(slice.labelX - 60, slice.labelY - 60) - 36) < 1e-10);
    const angle = (Math.atan2(slice.labelX - 60, 60 - slice.labelY) * 50 / Math.PI + 100) % 100;
    assert.ok(angle >= slice.start && angle <= slice.end);
  }
});
