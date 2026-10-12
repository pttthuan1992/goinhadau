import { useEffect, useRef, useState } from 'react';
import { listCustomers } from '../api/customers.js';
import { listEmployees } from '../api/employees.js';
import { listPackages } from '../api/servicePackages.js';
import { cancelInvoice, createInvoice, getInvoice } from '../api/invoices.js';
import { localDateTime } from '../utils/date.js';

export default function useCheckout(invoiceId) {
  const [catalog, setCatalog] = useState({ customers: [], employees: [], products: [] });
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState(null);
  const [message, setMessage] = useState('');
  const requestId = useRef(null);

  async function load(signal) {
    setLoading(true);
    setCatalogError('');
    try {
      const [customers, employees, products] = await Promise.all([
        listCustomers(signal), listEmployees(signal), listPackages(signal),
      ]);
      setCatalog({ customers, employees, products });
    } catch (failure) {
      if (failure.name !== 'AbortError') setCatalogError(failure.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!invoiceId) return undefined;
    const controller = new AbortController();
    setMessage('');
    setError('');
    getInvoice(invoiceId, controller.signal).then(setInvoice).catch((failure) => {
      if (failure.name !== 'AbortError') setError(failure.message);
    });
    return () => {
      controller.abort();
      setInvoice(null);
      requestId.current = null;
    };
  }, [invoiceId]);

  async function save(value) {
    if (busy || invoice) return;
    setBusy(true);
    setError('');
    try {
      requestId.current ??= crypto.randomUUID();
      const saved = await createInvoice({ ...value, request_id: requestId.current });
      setInvoice(saved);
      setMessage(saved.replayed
        ? `Hóa đơn #${saved.id} đã được lưu trước đó. Đang hiển thị dữ liệu đã lưu.`
        : `Đã lưu hóa đơn #${saved.id}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (busy || !invoice || invoice.cancelled_at) return null;
    setBusy(true);
    setError('');
    try {
      const cancelled = await cancelInvoice(invoice.id, localDateTime());
      setInvoice(cancelled);
      return cancelled;
    } catch (failure) {
      setError(failure.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  function newInvoice() {
    setInvoice(null);
    setMessage('');
    setError('');
    requestId.current = null;
    load();
  }

  function addCustomer(customer) {
    setCatalog((current) => ({ ...current, customers: [customer, ...current.customers] }));
  }

  return {
    ...catalog, loading, catalogError, error, busy, invoice, message, load, save, cancel, newInvoice, addCustomer,
    dismissMessage: () => setMessage(''),
  };
}
