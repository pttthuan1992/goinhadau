export function normalizeLocalDateTime(value) {
  if (typeof value !== 'string' ||
      !/^[1-9]\d{3}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/.test(value)) return null;
  const normalized = value.length === 10 ? `${value}T00:00:00`
    : value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === normalized ? normalized : null;
}

export function isBirthDate(value) {
  return typeof value === 'string' && value.length === 10 &&
    normalizeLocalDateTime(value) !== null && value <= invoiceReportRange('today').end_date;
}

export function invoiceReportRange(period, now = new Date()) {
  if (!['all', 'today', '30days'].includes(period)) return null;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const start = new Date(`${today}T00:00:00Z`);
  if (period === '30days') start.setUTCDate(start.getUTCDate() - 29);
  const tomorrow = new Date(`${today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return {
    start_date: period === 'all' ? null : start.toISOString().slice(0, 10),
    end_date: today,
    before_date: tomorrow.toISOString().slice(0, 10),
  };
}

export function employeeReportRange(period, from, to, now = new Date()) {
  if (!['all', 'today', 'month'].includes(period)) return null;
  const custom = from !== undefined || to !== undefined;
  if (custom) {
    if (period !== 'all' || typeof from !== 'string' || typeof to !== 'string' ||
        from.length !== 10 || to.length !== 10 || normalizeLocalDateTime(from) === null ||
        normalizeLocalDateTime(to) === null || from > to) return null;
    return { start_date: from, end_date: to, before_date: null };
  }

  if (period === 'all') return { start_date: null, end_date: null, before_date: null };
  const range = invoiceReportRange('today', now);
  return {
    ...range,
    start_date: period === 'month' ? `${range.end_date.slice(0, 7)}-01` : range.start_date,
  };
}

export function invoiceQueryRange(period, from, to, now = new Date()) {
  const range = period === 'month' ? employeeReportRange(period, undefined, undefined, now)
    : invoiceReportRange(period, now);
  if (!range) return null;
  if (from !== undefined || to !== undefined) return employeeReportRange('all', from, to, now);
  return range;
}

export function revenueReportMonths(now = new Date()) {
  const today = invoiceReportRange('today', now).end_date;
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    month.setUTCMonth(month.getUTCMonth() - index);
    return month.toISOString().slice(0, 7);
  });
}

export function revenueReportBuckets(period, now = new Date()) {
  if (!['7days', 'month', 'year'].includes(period)) return null;
  const today = invoiceReportRange('today', now);
  if (period === 'year') {
    const months = revenueReportMonths(now).reverse();
    const next = new Date(`${months[11]}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return {
      keys: months, start_date: `${months[0]}-01`, before_date: next.toISOString().slice(0, 10),
    };
  }
  if (period === 'month') return {
    keys: ['1', '2', '3', '4'], start_date: `${today.end_date.slice(0, 7)}-01`, before_date: today.before_date,
  };
  const keys = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${today.end_date}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - 6 + index);
    return day.toISOString().slice(0, 10);
  });
  return { keys, start_date: keys[0], before_date: today.before_date };
}
