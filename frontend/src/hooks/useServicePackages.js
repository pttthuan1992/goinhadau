import { createPackage, deletePackages, listPackages, updatePackage } from '../api/servicePackages.js';
import useTableRecords from './useTableRecords.js';
import { discountText } from '../utils/discount.js';
import { currency } from '../utils/format.js';

const api = { list: listPackages, create: createPackage, update: updatePackage, remove: deletePackages };
const searchText = (item) =>
  `${item.name} ${item.price} ${currency.format(item.price)} ${discountText(item.price, item.employee_discount)} ${item.notes}`;
const prepare = (values) => ({
  name: values.name, price: values.price, employee_discount: values.employee_discount, notes: values.notes || '',
});

export default function useServicePackages() {
  return useTableRecords(api, searchText, prepare, 'gói dịch vụ');
}
