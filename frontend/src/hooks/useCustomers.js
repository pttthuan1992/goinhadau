import { createCustomer, deleteCustomers, listCustomers, updateCustomer } from '../api/customers.js';
import useTableRecords from './useTableRecords.js';
import { displayDate, displayDateTime } from '../utils/date.js';

const api = { list: listCustomers, create: createCustomer, update: updateCustomer, remove: deleteCustomers };
const searchText = (item) =>
  `${item.name} ${item.phone} ${item.birth_date ?? ''} ${displayDate(item.birth_date)} ${item.registration_date ?? ''} ${displayDateTime(item.registration_date)}`;
const prepare = (values) => ({
  name: values.name, phone: values.phone || '', birth_date: values.birth_date || null,
  registration_date: values.registration_date || null,
});

export default function useCustomers() {
  return useTableRecords(api, searchText, prepare, 'khách hàng');
}
