import { useEffect, useState } from 'react';
import { searchable } from '../utils/format.js';

export default function useTableRecords(api, searchText, prepare, entityName) {
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const visible = records.filter((item) => searchable(searchText(item)).includes(searchable(query.trim())));
  const chosen = visible.filter((item) => selected.includes(item.id));
  const inlineEditing = mode === 'add' || mode === 'edit';
  const rows = mode === 'add' ? [{ id: 'new' }, ...visible] : visible;
  const isEditing = (item) => inlineEditing && item.id === (mode === 'add' ? 'new' : editingId);

  async function load(signal) {
    setLoading(true);
    setError('');
    try {
      setRecords(await api.list(signal));
      setSelected([]);
    } catch (failure) {
      if (failure.name !== 'AbortError') setError(failure.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [api]);

  function search(value) {
    setQuery(value);
    setSelected([]);
  }

  function select(id, checked) {
    setSelected((ids) => checked ? [...ids, id] : ids.filter((item) => item !== id));
  }

  function open(nextMode) {
    setError('');
    setMessage('');
    setEditingId(nextMode === 'edit' ? chosen[0].id : null);
    setMode(nextMode);
  }

  function close() {
    setMode(null);
  }

  function dismissMessage() {
    setMessage('');
  }

  function cancel() {
    close();
    setError('');
  }

  async function save(values) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const value = prepare(values);
      const saved = mode === 'edit' ? await api.update(editingId, value) : await api.create(value);
      setRecords((items) => mode === 'edit'
        ? items.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...items]);
      setQuery('');
      setMessage(mode === 'edit' ? 'Đã lưu thay đổi.' : `Đã thêm ${entityName}.`);
      setSelected([]);
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const ids = chosen.map((item) => item.id);
      const result = await api.remove(ids);
      setRecords((items) => items.filter((item) => !ids.includes(item.id)));
      setMessage(`Đã xóa ${result.deletedCount} ${entityName}.`);
      setSelected([]);
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    records, query, selected, loading, busy, error, message, mode, chosen, inlineEditing, rows,
    isEditing, load, search, select, open, close, cancel, save, remove, dismissMessage,
  };
}
