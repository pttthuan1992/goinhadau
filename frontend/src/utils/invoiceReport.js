import { displayDateTime } from './date.js';
import { currency, searchable } from './format.js';

export function filterInvoices(invoices, query) {
  const needle = searchable(query.trim());
  return invoices.filter((invoice) => searchable([
    invoice.date, displayDateTime(invoice.date), invoice.customer_name, invoice.employee_name,
    invoice.total_received, currency.format(invoice.total_received),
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
  const maximum = amounts.reduce((max, value) => value > max ? value : max, 0n);
  const step = maximum === 0n ? 1n : (maximum + 3n) / 4n;
  const magnitude = 10n ** BigInt(String(maximum).length - 1);
  const ceiling = rounded ? (maximum / magnitude + 1n) * magnitude : step * 4n;
  return {
    heights: amounts.map((value) => Number(value * 120000n / ceiling) / 1000),
    ticks: rounded ? [{ value: '0', y: 142 }, { value: String(ceiling), y: 22 }]
      : Array.from({ length: 5 }, (_, index) => ({
      value: String(step * BigInt(index)), y: 142 - index * 30,
    })),
  };
}
