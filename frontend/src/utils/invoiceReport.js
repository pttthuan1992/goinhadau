import { displayDateTime } from './date.js';
import { currency, searchable } from './format.js';

export function filterInvoices(invoices, query, employeeNames = []) {
  const needle = searchable(query.trim());
  return invoices.filter((invoice) => (!employeeNames.length || employeeNames.includes(invoice.employee_name)) && searchable([
    invoice.date, displayDateTime(invoice.date), invoice.customer_name, invoice.customer_phone, invoice.employee_name,
    invoice.total_amount, currency.format(invoice.total_amount), invoice.total_received, currency.format(invoice.total_received),
    ...invoice.items.map((item) => `${item.product_name} × ${item.quantity}`),
  ].join(' ')).includes(needle));
}

export function productPieSlices(products) {
  const total = products.reduce((sum, product) => sum + BigInt(product.quantity), 0n);
  let cumulative = 0n;
  return products.map((product) => {
    const start = Number(cumulative * 1000000n / total) / 10000;
    cumulative += BigInt(product.quantity);
    const end = Number(cumulative * 1000000n / total) / 10000;
    const angle = (start + end) / 2 * Math.PI / 50;
    const radius = products.length === 1 ? 0 : 36;
    return { ...product, start, end, labelX: 60 + radius * Math.sin(angle), labelY: 60 - radius * Math.cos(angle) };
  });
}

export function employeeChartScale(values, rounded = false) {
  const amounts = values.map((value) => BigInt(value));
  if (amounts.some((value) => value < 0n)) {
    const absolute = employeeChartScale(amounts.map((value) => String(value < 0n ? -value : value)), rounded);
    const extent = BigInt(absolute.ticks.at(-1).value);
    const maximum = amounts.some((value) => value > 0n) ? extent : 0n;
    const minimum = -extent;
    const height = (value) => Number(value * 120000n / (maximum - minimum)) / 1000;
    const zeroY = 22 + height(maximum);
    return {
      zeroY,
      heights: amounts.map(height),
      ticks: [minimum, ...(maximum > 0n ? [0n] : []), maximum].map((value) => ({
        value: String(value), y: zeroY - height(value),
      })),
    };
  }
  const maximum = amounts.reduce((max, value) => value > max ? value : max, 0n);
  const step = maximum === 0n ? 1n : (maximum + 3n) / 4n;
  const magnitude = 10n ** BigInt(String(maximum).length - 1);
  const ceiling = rounded ? (maximum / magnitude + 1n) * magnitude : step * 4n;
  return {
    zeroY: 142,
    heights: amounts.map((value) => Number(value * 120000n / ceiling) / 1000),
    ticks: rounded ? [{ value: '0', y: 142 }, { value: String(ceiling), y: 22 }]
      : Array.from({ length: 5 }, (_, index) => ({
      value: String(step * BigInt(index)), y: 142 - index * 30,
    })),
  };
}

export function profitPoints(points, expenses) {
  const expensesByKey = new Map(expenses.map((point) => [point.key, point.total_amount]));
  return points.map((point) => ({
    key: point.key, label: point.label,
    profit: String(BigInt(point.total_received) - BigInt(point.employee_discount_amount)
      - BigInt(expensesByKey.get(point.key) ?? '0')),
  }));
}

export function employeeTipComparison(employees, payments) {
  const records = new Map(employees.map((employee) => [employee.employee_key, { ...employee, total_paid: '0' }]));
  for (const payment of payments) {
    const existing = records.get(payment.employee_key);
    records.set(payment.employee_key, existing
      ? { ...existing, total_paid: payment.total_paid }
      : { ...payment, total_tip: '0' });
  }
  return [...records.values()].sort((a, b) =>
    a.employee_name.localeCompare(b.employee_name, 'vi') || a.employee_key.localeCompare(b.employee_key));
}
