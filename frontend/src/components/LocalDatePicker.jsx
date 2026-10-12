import React from 'react';
import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import { localToday } from '../utils/date.js';

// Mask mode reads digits from keydown, which phone keyboards report as "Unidentified".
const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
export const pickerFormat = (format) => (touch ? format : { format, type: 'mask' });

export default function LocalDatePicker({ value, onChange, withTime = false, birthDate = false, ...props }) {
  return (
    <DatePicker {...props} style={{ width: '100%' }}
      value={value ? dayjs(value) : null}
      format={pickerFormat(withTime ? 'DD/MM/YYYY HH:mm:ss' : 'DD/MM/YYYY')}
      placeholder={withTime ? 'dd/mm/yyyy hh:mm:ss' : 'dd/mm/yyyy'}
      showTime={withTime ? { format: 'HH:mm:ss' } : false} needConfirm={false}
      minDate={dayjs('1000-01-01')} maxDate={dayjs(birthDate ? localToday() : '9999-12-31')}
      onChange={(date) => onChange?.(date ? date.format(withTime ? 'YYYY-MM-DDTHH:mm:ss' : 'YYYY-MM-DD') : '')} />
  );
}
