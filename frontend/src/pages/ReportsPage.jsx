import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, DatePicker, Radio, Spin, Switch, Tabs, Tag, Tooltip } from 'antd';
import dayjs from 'dayjs';
import DataTable from '../components/DataTable.jsx';
import ExcelExportButton from '../components/ExcelExportButton.jsx';
import { pickerFormat } from '../components/LocalDatePicker.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { listCustomerReport, listEmployeeReport, listInvoices, listRevenueReport, listTopProducts } from '../api/invoices.js';
import { getExpenseReport } from '../api/expenses.js';
import { displayDate, isDateOnly } from '../utils/date.js';
import { currency, customerLabel } from '../utils/format.js';
import { employeeChartScale, employeeTipComparison, filterInvoices, productPieSlices, profitPoints } from '../utils/invoiceReport.js';
import { invoiceWorkbook } from '../utils/excel.js';
import useExcelExport from '../hooks/useExcelExport.js';

function ProductPieChart({ products }) {
  const slices = productPieSlices(products);
  const colors = ['#4fd3c4', '#ff6f91', '#ffcc00'];
  const countFormat = new Intl.NumberFormat('vi-VN');
  const description = slices.map((slice) =>
    `${slice.product_name}: ${countFormat.format(BigInt(slice.quantity))}`).join('; ');

  return (
    <div className="invoice-chart">
      <div className="product-pie-content">
        <div className="product-pie" role="img" aria-label={`Biểu đồ tròn sản phẩm bán chạy: ${description}`}
          style={{ background: `conic-gradient(${slices.map((slice, index) =>
            `${colors[index]} ${slice.start}% ${slice.end}%`).join(', ')})` }}>
          {slices.map((slice) => (
            <span key={slice.product_key} className="product-pie-value" aria-hidden="true"
              style={{ left: slice.labelX, top: slice.labelY }}
              title={`${slice.product_name}: ${countFormat.format(BigInt(slice.quantity))}`}>
              <span>{countFormat.format(BigInt(slice.quantity))}</span>
            </span>
          ))}
        </div>
        <div className="product-pie-details">
          <p className="product-pie-title">Top 3 sản phẩm ưa chuộng nhất</p>
          <ul className="product-pie-legend">
            {slices.map((slice, index) => (
              <li key={slice.product_key}>
                <span className="product-pie-color" aria-hidden="true" style={{ background: colors[index] }} />
                {slice.product_name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function InvoiceDateFilter({ from, to, disabled, onApply, onReset }) {
  const [draft, setDraft] = useState({ from, to });
  useEffect(() => { setDraft({ from, to }); }, [from, to]);
  const valid = isDateOnly(draft.from) && isDateOnly(draft.to) && draft.from <= draft.to;
  return (
    <div className="invoice-date-filter">
      <div className="invoice-date-inputs">
        <label>
          <DatePicker aria-label="Từ ngày" format={pickerFormat('DD/MM/YYYY')} placeholder="Từ ngày"
            getPopupContainer={(trigger) => trigger.closest('.invoice-date-filter')}
            minDate={dayjs('1000-01-01')} maxDate={dayjs('9999-12-31')}
            value={draft.from ? dayjs(draft.from) : null} disabled={disabled}
            onChange={(date) => setDraft((value) => ({ ...value, from: date ? date.format('YYYY-MM-DD') : '' }))} />
        </label>
        <label>
          <DatePicker aria-label="Đến ngày" format={pickerFormat('DD/MM/YYYY')} placeholder="Đến ngày"
            getPopupContainer={(trigger) => trigger.closest('.invoice-date-filter')}
            minDate={dayjs('1000-01-01')} maxDate={dayjs('9999-12-31')}
            value={draft.to ? dayjs(draft.to) : null} disabled={disabled}
            onChange={(date) => setDraft((value) => ({ ...value, to: date ? date.format('YYYY-MM-DD') : '' }))} />
        </label>
        {draft.from && draft.to && draft.from > draft.to && <span role="alert">Khoảng thời gian không hợp lệ</span>}
      </div>
      <div className="table-actions">
        <Button disabled={disabled} onClick={() => { setDraft({ from: '', to: '' }); onReset(); }}>Xóa bộ lọc</Button>
        <Button disabled={disabled || !valid} onClick={() => { if (valid) onApply(draft); }}>Áp dụng</Button>
      </div>
    </div>
  );
}

function ReportFilters({ label, period, onPeriodChange, dateRange, current, loading, onApply, onReset }) {
  return (
    <div className="employee-report-filters">
      <Radio.Group className="invoice-period" aria-label={`Khoảng thời gian ${label}`} value={period}
        onChange={(event) => onPeriodChange(event.target.value)}
        options={[
          { value: 'today', label: 'Trong ngày' },
          { value: 'month', label: 'Từ đầu tháng đến nay' },
          { value: 'all', label: 'Tùy chỉnh' },
        ]} />
      <InvoiceDateFilter key={period} from={dateRange?.from || (period !== 'all' ? current?.start_date : '') || ''}
        to={dateRange?.to || (period !== 'all' ? current?.end_date : '') || ''}
        disabled={period !== 'all' || loading} onApply={onApply} onReset={onReset} />
    </div>
  );
}

function InvoiceReport() {
  const [period, setPeriod] = useState('all');
  const [query, setQuery] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [products, setProducts] = useState(null);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [page, setPage] = useState(1);
  const [employeeNames, setEmployeeNames] = useState([]);
  const tableKey = `${period}:${dateRange?.from || ''}:${dateRange?.to || ''}`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setReport(null);
    async function load() {
      try {
        const data = await listInvoices(period, controller.signal, dateRange);
        if (!controller.signal.aborted) setReport({ ...data, tableKey });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [period, reload, dateRange]);

  useEffect(() => { setPage(1); }, [period, dateRange, query]);

  useEffect(() => {
    const controller = new AbortController();
    setProducts(null);
    setProductsLoading(true);
    setProductsError('');
    async function load() {
      try {
        const data = await listTopProducts(period, controller.signal, dateRange);
        if (!controller.signal.aborted) setProducts({ tableKey, items: data });
      } catch (failure) {
        if (!controller.signal.aborted) setProductsError(failure.message);
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [period, reload, dateRange]);

  const current = report?.tableKey === tableKey ? report : null;
  const invoices = current?.invoices || [];
  const rows = filterInvoices(invoices, query, employeeNames);
  const { exporting, exportError, exportExcel } = useExcelExport(() => invoiceWorkbook(rows));
  const currentProducts = products?.tableKey === tableKey ? products.items : null;
  const columns = [
    {
      title: 'Ngày', dataIndex: 'date', width: 100, render: (value) => displayDate(value.slice(0, 10)),
      sorter: (a, b) => a.date.localeCompare(b.date) || a.id - b.id, defaultSortOrder: 'descend',
    },
    {
      title: 'Mã đơn', dataIndex: 'id', width: 80,
      render: (id, row) => <>
        <a href={`#tinh-tien/${id}`} style={{ textDecoration: 'underline', color: '#1677ff' }}>{id}</a>
        {row.cancelled_at && <Tag color="red" className="invoice-cancelled-tag">Đã hủy</Tag>}
      </>,
    },
    { title: 'Khách hàng', dataIndex: 'customer_name', render: (name, row) => customerLabel(name, row.customer_phone) },
    {
      title: 'Sản phẩm', dataIndex: 'items', ellipsis: { showTitle: false },
      render: (items) => <ul className="invoice-products">{items.map((item) => (
        <li key={item.id} title={`${item.product_name} × ${item.quantity}`}>{item.product_name} × {item.quantity}</li>
      ))}</ul>,
    },
    {
      title: 'Thành tiền', dataIndex: 'total_amount', width: 120, align: 'right',
      render: (value) => currency.format(value), sorter: (a, b) => a.total_amount - b.total_amount,
    },
    {
      title: 'Tổng thu', dataIndex: 'total_received', width: 120, align: 'right',
      render: (value) => currency.format(value), sorter: (a, b) => a.total_received - b.total_received,
    },
    {
      title: 'Nhân viên', dataIndex: 'employee_name', width: 100,
      filters: [...new Set(invoices.map((row) => row.employee_name))].sort((a, b) => a.localeCompare(b, 'vi'))
        .map((name) => ({ text: name, value: name })),
      filterSearch: true, filteredValue: employeeNames,
      onFilter: (name, row) => row.employee_name === name,
    },
  ];

  return (
    <>
      <div className="invoice-report-overview">
        <ReportFilters label="hóa đơn" period={period} dateRange={dateRange} current={current}
          loading={loading || productsLoading}
          onPeriodChange={(value) => { setPeriod(value); setQuery(''); setDateRange(null); }}
          onApply={setDateRange} onReset={() => setDateRange(null)} />
        <div className="invoice-report-chart">
          {productsLoading ? <div className="invoice-chart-loading" role="status" aria-label="Đang tải sản phẩm bán chạy"><Spin /></div>
            : currentProducts && (currentProducts.length ? <ProductPieChart products={currentProducts} />
              : <p role="status">Chưa có sản phẩm được mua trong khoảng thời gian này.</p>)}
        </div>
      </div>
      {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
        action={<Button disabled={loading} onClick={() => setReload((value) => value + 1)}>Tải lại</Button>} />}
      {productsError && <Alert className="records-notice" type="error" role="alert" showIcon title={productsError}
        action={<Button disabled={productsLoading} onClick={() => setReload((value) => value + 1)}>Tải lại</Button>} />}
      {exportError && <Alert className="records-notice" type="error" role="alert" showIcon title={`Không thể xuất Excel: ${exportError}`} />}
      <TableToolbar searchValue={query} onSearchChange={setQuery} searchDisabled={loading || !current}>
        {current && <span role="status">Tổng hóa đơn: {rows.filter((row) => !row.cancelled_at).length}</span>}
        <ExcelExportButton loading={exporting} disabled={exporting || loading || !current || rows.length === 0}
          onClick={exportExcel} />
      </TableToolbar>
      <DataTable columns={columns} rows={rows} loading={loading} bordered
        onChange={(_pagination, filters, _sorter, extra) => {
          if (extra.action === 'filter') {
            setEmployeeNames(filters.employee_name || []);
            setPage(1);
          }
        }}
        rowClassName={(row) => row.cancelled_at ? 'invoice-cancelled' : ''}
        pagination={{ current: page, pageSize: 20, showSizeChanger: false, onChange: setPage }}
        label="Bảng thống kê hóa đơn" scrollWidth={900}
        emptyText={error ? 'Không thể tải danh sách hóa đơn.'
          : query.trim() ? 'Không tìm thấy hóa đơn phù hợp.' : 'Chưa có hóa đơn trong khoảng thời gian này.'} />
    </>
  );
}

function ReportBarChart({ records, field, nameField, keyField, title, color, label = title, comparison, hint }) {
  const caption = <>{title}{hint && <Tooltip title={hint} trigger={['hover', 'focus', 'click']}
    styles={{ root: { width: 'max-content', maxWidth: 'calc(100vw - 32px)' } }}>
    <Button type="text" size="small" shape="circle" aria-label="Cách tính lợi nhuận" style={{ marginLeft: 6 }}>
      <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: '50%', background: '#1890ff', color: '#fff', fontSize: 10, lineHeight: '12px', fontWeight: 700 }}>i</span>
    </Button>
  </Tooltip>}</>;
  if (!records.length) return (
    <figure className="employee-bar-chart">
      <figcaption>{caption}</figcaption>
      <p role="status">Chưa có dữ liệu trong khoảng thời gian này.</p>
    </figure>
  );
  const series = [{ field, label, color }, ...(comparison ? [comparison] : [])];
  const scale = employeeChartScale(records.flatMap((record) => series.map((item) => record[item.field])), true);
  const groupWidth = 170;
  const barWidth = 40;
  const barGap = 8;
  const left = 80;
  const width = Math.max(590, left + records.length * groupWidth);
  const countFormat = new Intl.NumberFormat('vi-VN');
  const formatValue = (value) => field === 'bill_count'
    ? countFormat.format(BigInt(value)) : currency.format(BigInt(value));
  const description = records.map((record) =>
    `${record[nameField]}: ${series.map((item) =>
      `${comparison ? `${item.label}: ` : ''}${formatValue(record[item.field])}`).join(', ')}`).join('; ');
  return (
    <figure className="employee-bar-chart">
      <figcaption>{caption}</figcaption>
      {comparison && <div className="report-chart-legend">
        {series.map((item) => (
          <span key={item.field}>
            <svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill={item.color} /></svg>
            {item.label}
          </span>
        ))}
      </div>}
      <div className="employee-chart-scroll" tabIndex={0} role="region" aria-label={title}>
        <div style={{ width }}>
          <svg viewBox={`0 -14 ${width} 171`} role="img" aria-label={`${title}: ${description}`}>
            {scale.ticks.map((tick) => (
              <g key={tick.value}>
                <line x1={left} y1={tick.y} x2={width} y2={tick.y} className="employee-chart-grid" />
                <text x={left - 8} y={tick.y + 4} textAnchor="end">{countFormat.format(BigInt(tick.value))}</text>
              </g>
            ))}
            <line x1={left} y1="22" x2={left} y2="142" className="employee-chart-axis" />
            {records.map((record, index) => {
              const x = left + index * groupWidth;
              return (
                <g key={record[keyField]}>
                  {series.map((item, seriesIndex) => {
                    const height = scale.heights[index * series.length + seriesIndex];
                    const barX = x + (groupWidth - series.length * barWidth - (series.length - 1) * barGap) / 2
                      + seriesIndex * (barWidth + barGap);
                    return (
                      <g key={item.field}>
                        <rect x={barX} y={scale.zeroY - Math.max(0, height)} width={barWidth} height={Math.abs(height)} fill={item.color}>
                          <title>{`${record[nameField]}: ${comparison ? `${item.label}: ` : ''}${formatValue(record[item.field])}`}</title>
                        </rect>
                        <text x={comparison ? barX + (seriesIndex === 0 ? barWidth : 0) : barX + barWidth / 2}
                          y={scale.zeroY - height + (height < 0 ? 14 : -8)}
                          textAnchor={comparison ? (seriesIndex === 0 ? 'end' : 'start') : 'middle'}>
                          {formatValue(record[item.field])}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
          <div className="employee-chart-names" style={{ marginLeft: left, gridTemplateColumns: `repeat(${records.length}, ${groupWidth}px)` }}
            aria-hidden="true">
            {records.map((record) => <span key={record[keyField]}>{record[nameField]}</span>)}
          </div>
        </div>
      </div>
    </figure>
  );
}

async function loadEmployeeSummary(period, signal, range) {
  const [invoices, expenses] = await Promise.all([
    listEmployeeReport(period, signal, range), getExpenseReport(period, signal, range),
  ]);
  return { ...invoices, tip_comparison: employeeTipComparison(invoices.employees, expenses.tip_payments) };
}

const summaryReports = {
  employees: {
    label: 'nhân viên', load: loadEmployeeSummary, nameField: 'employee_name', keyField: 'employee_key',
    charts: [
      { source: 'employees', field: 'bill_count', title: 'Số lượt khách', color: '#4fd3c4' },
      {
        source: 'tip_comparison', field: 'total_tip', title: 'Tổng Tip theo nhân viên', color: '#ff6f91',
        label: 'Tip nhận được', comparison: { field: 'total_paid', label: 'Tip đã trả', color: '#9e9e9e' },
      },
      { source: 'employees', field: 'total_discount', title: 'Chiết khấu nhân viên', color: '#ffcc00' },
    ],
  },
  customers: {
    label: 'khách hàng', load: listCustomerReport, nameField: 'customer_name', keyField: 'customer_key',
    charts: [
      { source: 'top_by_bills', field: 'bill_count', title: 'Top 5 khách hàng có nhiều hóa đơn nhất', color: '#4fd3c4' },
      { source: 'top_by_spending', field: 'total_paid', title: 'Top 5 khách hàng chi tiêu nhiều nhất (theo tổng nhận)', color: '#ff6f91' },
    ],
  },
};

function SummaryReport({ kind }) {
  const config = summaryReports[kind];
  const [period, setPeriod] = useState('all');
  const [dateRange, setDateRange] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const reportKey = `${period}:${dateRange?.from || ''}:${dateRange?.to || ''}`;

  useEffect(() => {
    const controller = new AbortController();
    setReport(null);
    setLoading(true);
    setError('');
    async function load() {
      try {
        const data = await config.load(period, controller.signal, dateRange);
        if (!controller.signal.aborted) setReport({ ...data, reportKey });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [period, dateRange, reload, config]);

  const current = report?.reportKey === reportKey ? report : null;
  const hasRecords = current && config.charts.some((chart) => current[chart.source].length > 0);
  return (
    <>
      <ReportFilters label={`thống kê ${config.label}`} period={period} dateRange={dateRange}
        current={current} loading={loading}
        onPeriodChange={(value) => { setPeriod(value); setDateRange(null); }}
        onApply={setDateRange} onReset={() => setDateRange(null)} />
      {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
        action={<Button disabled={loading} onClick={() => setReload((value) => value + 1)}>Tải lại</Button>} />}
      {loading ? <div role="status" aria-label={`Đang tải thống kê ${config.label}`}><Spin /></div>
        : current && (hasRecords ? (
          <div className="employee-charts">
            {config.charts.map((chart) => (
              <ReportBarChart key={chart.field} records={current[chart.source]} field={chart.field}
                title={chart.title} color={chart.color} label={chart.label} comparison={chart.comparison}
                nameField={config.nameField} keyField={config.keyField} />
            ))}
          </div>
        ) : <p role="status">{kind === 'employees' ? 'Chưa có hóa đơn hoặc khoản trả tip trong khoảng thời gian này.'
          : 'Chưa có hóa đơn trong khoảng thời gian này.'}</p>)}
    </>
  );
}

function RevenueReport() {
  const [period, setPeriod] = useState('7days');
  const [excludeTip, setExcludeTip] = useState(false);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [expenseReport, setExpenseReport] = useState(null);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [expenseError, setExpenseError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setExpenseReport(null);
    setExpensesLoading(true);
    setExpenseError('');
    async function load() {
      try {
        const data = await getExpenseReport(period, controller.signal);
        if (!controller.signal.aborted) setExpenseReport({ ...data, period });
      } catch (failure) {
        if (!controller.signal.aborted) setExpenseError(failure.message);
      } finally {
        if (!controller.signal.aborted) setExpensesLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [reload, period]);
  useEffect(() => {
    const controller = new AbortController();
    setReport(null);
    setLoading(true);
    setError('');
    async function load() {
      try {
        const data = await listRevenueReport(controller.signal, period, excludeTip);
        if (!controller.signal.aborted) setReport(data);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [reload, period, excludeTip]);
  const current = report?.period === period && report?.exclude_tip === excludeTip ? report : null;
  const points = current?.points || [];
  const currentExpenses = expenseReport?.period === period ? expenseReport : null;
  const expensesByKey = new Map((currentExpenses?.points || []).map((point) => [point.key, point.total_amount]));
  const series = [
    { label: 'Doanh thu', color: '#159e91', values: points.map((point) => point.revenue) },
    ...(currentExpenses ? [{
      label: 'Chi phí', color: '#d46b08', values: points.map((point) => expensesByKey.get(point.key) ?? '0'),
    }] : []),
  ];
  const scale = employeeChartScale(series.flatMap((item) => item.values));
  const countFormat = new Intl.NumberFormat('vi-VN');
  const periodLabel = period === 'year' ? '12 tháng' : period === '7days' ? '7 ngày' : 'từ đầu tháng đến nay';
  const title = `Doanh thu ${periodLabel} (${excludeTip ? 'không gồm Tip' : 'gồm Tip'})`;
  const description = points.map((point, index) =>
    `${point.label}: ${series.map((item) =>
      `${item.label}: ${currency.format(BigInt(item.values[index]))}`).join(', ')}`).join('; ');
  return (
    <>
      <div className="employee-report-filters revenue-report-filters">
        <Radio.Group className="invoice-period" aria-label="Khoảng thời gian doanh thu" value={period}
          onChange={(event) => setPeriod(event.target.value)}
          options={[
            { value: '7days', label: 'Trong 7 ngày' },
            { value: 'month', label: 'Từ đầu tháng đến nay' },
            { value: 'year', label: 'Trong 1 năm' },
          ]} />
      </div>
      <div className="revenue-chart-heading">
        <span className="revenue-chart-title">{title}</span>
        <label className="revenue-tip-switch">Trừ tip
          <Switch aria-label="Trừ tip" checked={excludeTip} onChange={setExcludeTip}
            checkedChildren="yes" unCheckedChildren="no" />
        </label>
      </div>
      {error && <Alert className="records-notice" type="error" role="alert" showIcon title={error}
        action={<Button disabled={loading} onClick={() => setReload((value) => value + 1)}>Tải lại</Button>} />}
      {loading ? <div role="status" aria-label="Đang tải thống kê doanh thu"><Spin /></div>
        : current && (
          <figure className="employee-bar-chart">
            <div className="report-chart-legend">
              {series.map((item) => (
                <span key={item.label}>
                  <svg width="12" height="12" aria-hidden="true">
                    <line x1="0" y1="6" x2="12" y2="6" stroke={item.color} strokeWidth="2" />
                  </svg>
                  {item.label}
                </span>
              ))}
            </div>
            <div role="region" aria-label={title}>
              <svg className="revenue-line-chart" viewBox="0 0 1110 185" role="img"
                aria-label={`${title}: ${description}`}>
                {scale.ticks.map((tick) => (
                  <g key={tick.value}>
                    <line x1="100" y1={tick.y} x2="1030" y2={tick.y} className="employee-chart-grid" />
                    <text x="90" y={tick.y + 4} textAnchor="end">{countFormat.format(BigInt(tick.value))}</text>
                  </g>
                ))}
                <line x1="100" y1="22" x2="100" y2="142" className="employee-chart-axis" />
                {series.map((item, seriesIndex) => (
                  <g key={item.label}>
                    <polyline points={points.map((_point, index) =>
                      `${150 + index * 880 / (points.length - 1)},${142 - scale.heights[seriesIndex * points.length + index]}`).join(' ')}
                      fill="none" stroke={item.color} strokeWidth="2" />
                    {points.map((point, index) => {
                      const x = 150 + index * 880 / (points.length - 1);
                      const y = 142 - scale.heights[seriesIndex * points.length + index];
                      return (
                        <g key={point.key}>
                          <circle cx={x} cy={y} r="4" fill={item.color}>
                            <title>{`${point.label}: ${item.label}: ${currency.format(BigInt(item.values[index]))}`}</title>
                          </circle>
                          <text x={x} y={y + (seriesIndex === 0 ? -8 : 16)} textAnchor="middle" style={{ fill: item.color }}>
                            {currency.format(BigInt(item.values[index]))}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                ))}
                {points.map((point, index) => (
                  <text key={point.key} x={150 + index * 880 / (points.length - 1)} y="180" textAnchor="middle">{point.label}</text>
                ))}
              </svg>
            </div>
          </figure>
        )}
      {expenseError && <Alert className="records-notice" type="error" role="alert" showIcon title={expenseError}
        action={<Button disabled={expensesLoading} onClick={() => setReload((value) => value + 1)}>Tải lại chi phí</Button>} />}
      {(loading || expensesLoading) ? <div role="status" aria-label="Đang tải thống kê lợi nhuận"><Spin /></div>
        : current && currentExpenses && <>
          <ReportBarChart records={profitPoints(points, currentExpenses.points)} field="profit" nameField="label" keyField="key"
            title={`Lợi nhuận (${periodLabel})`} color="#159e91"
            hint="Lợi nhuận = Tổng thu − chiết khấu nhân viên − chi phí" />
        </>}
    </>
  );
}

export default function ReportsPage() {
  return (
    <Card className="panel reports-panel" role="region" aria-label="Thống kê">
      <Tabs
        items={[
          { key: 'revenue', label: 'Doanh Thu', children: <RevenueReport /> },
          { key: 'invoices', label: 'Hóa đơn', children: <InvoiceReport /> },
          { key: 'employees', label: 'Nhân viên', children: <SummaryReport kind="employees" /> },
          { key: 'customers', label: 'Khách hàng', children: <SummaryReport kind="customers" /> },
        ]}
      />
    </Card>
  );
}
