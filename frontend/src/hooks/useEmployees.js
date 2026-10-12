import { createEmployee, deleteEmployees, listEmployees, updateEmployee } from '../api/employees.js';
import useTableRecords from './useTableRecords.js';
import { displayDate } from '../utils/date.js';

const api = { list: listEmployees, create: createEmployee, update: updateEmployee, remove: deleteEmployees };
const searchText = (item) =>
  `${item.name} ${item.phone} ${item.birth_date ?? ''} ${displayDate(item.birth_date)} ${item.start_date ?? ''} ${displayDate(item.start_date)}`;
const prepare = (values) => ({
  name: values.name, phone: values.phone || '', birth_date: values.birth_date || null, start_date: values.start_date || null,
});

export default function useEmployees() {
  return useTableRecords(api, searchText, prepare, 'nhân viên');
}
