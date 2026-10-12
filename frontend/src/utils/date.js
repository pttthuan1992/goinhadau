export function localToday(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const displayDate = (value) => value ? value.split('-').reverse().join('/') : '';

export function isDateOnly(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const isBirthDate = (value) => isDateOnly(value) && value <= localToday();

export function localDateTime(date = new Date()) {
  return `${localToday(date)}T${[date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, '0')).join(':')}`;
}

export function isLocalDateTime(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return false;
  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === normalized;
}

export function displayDateTime(value) {
  if (!value) return '';
  const [date, time] = value.split('T');
  return `${displayDate(date)}${time ? ` ${time}` : ''}`;
}
