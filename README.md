# Gội Nhà Dậu

React + Vite + Ant Design frontend, Node.js + Express API, and MySQL 8.4.

## Start with Docker

Database passwords are supplied through shell environment variables, not files.

On the configured Windows machine, both database passwords are saved in Windows
user environment variables. Open a fresh terminal (restart VS Code first if
using its integrated terminal), then run:

```powershell
docker compose up -d --build
```

Windows user environment variables are not encrypted and are available to
programs running as your user. Do not publish their values.

On another machine before the first deployment, choose two different strong passwords, save them
in your password manager, and enter them in the shell:

```powershell
$env:MYSQL_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL app password' -AsSecureString)).Password
$env:MYSQL_ROOT_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL root password' -AsSecureString)).Password
docker compose up --build -d --wait
```

Open **http://localhost:8080**. Only the frontend port is published, bound to
localhost. The container API is accessible only inside the Compose network;
MySQL also publishes port 3306 on loopback for local backend development.
The frontend proxies `/api/` to Node, so no CORS configuration is required.

```powershell
docker compose ps
docker compose logs --tail 50
curl.exe http://localhost:8080/api/health
docker compose down
```

On machines without saved credentials, set both environment variables in each
new shell before running Compose.
MySQL data survives container restarts and `docker compose down` in the
`mysql-data` named volume. Do not use `docker compose down -v` unless you intend
to erase the database. Changing shell passwords does not change credentials
inside an existing MySQL volume; rotate database credentials before updating them.
Retain the current passwords securely before recreating the containers.

For an already-running deployment, load its current credentials into a new
shell without printing them:

```powershell
$env:MYSQL_PASSWORD = docker exec spa-management-database-1 printenv MYSQL_PASSWORD
$env:MYSQL_ROOT_PASSWORD = docker exec spa-management-database-1 printenv MYSQL_ROOT_PASSWORD
```

## Included

- Left sidebar: **Tính Tiền** (landing page), **Thống Kê**, **Quản lý tiệm**,
  and **Khuyến Mãi**, with refresh-safe hash navigation.
  Quản lý tiệm combines the existing Khách hàng, Gói dịch vụ, and Nhân viên
  pages as tabs, preserving their CRUD forms, search, selection and dialogs.
  Khách hàng opens by default. Tabs use `#quan-ly-tiem/khach-hang`,
  `#quan-ly-tiem/goi-dich-vu` and `#quan-ly-tiem/nhan-vien` so refresh preserves
  the active tab; legacy standalone hashes open the matching management tab.
  Pages retain the topbar and content headings, without a separate page-heading
  banner, tagline, or description.
- Content and topbar background `#dfdfdf`, sidebar `#10300e`, responsive layout and keyboard navigation.
- Ant Design layout, sidebar menu, cards, empty states, table, checkboxes,
  search input, forms, modals, avatar, and alerts. Buttons use Ant Design's
  default white background and gray border; the Lưu hóa đơn button uses
  the Ant Design Primary style.
- Playfair Display at weight 700 (loaded from Google Fonts; requires internet,
  with Georgia as fallback), a user icon and logged-in nickname in the top-right,
  and API/database connection errors in the main content. Neither the sidebar
  nor the main content has a footer, and successful connections do not display
  a status message.
  All data-table rows and their inline inputs use the browser's generic
  serif font; column headings and the rest of the page retain Playfair Display.
- `GET /api/health`: executes a MySQL query; returns HTTP 200 when connected,
  or HTTP 503 when unavailable. Failures are logged by the backend.
- **Tính Tiền**: browser-local current date/time as `dd/MM/yyyy HH:mm:ss` text on one row,
  customer, Tổng Thu and serving-employee fields side by side (stacked on
  mobile), and a bordered seven-column invoice table with a light gray header.
  New invoices start with one unselected product row and an empty, disabled
  quantity field. Selecting a product fills quantity 1; changing products
  preserves the entered quantity, while clearing the product clears quantity.
  Tổng Thu is whole VND, defaults to 0, must be nonnegative, and its
  up/down controls step by 100,000 VND. Saving requires Tổng Thu to be at least
  the product total; insufficient amounts display an error. Textbox values and table data rows use
  font-weight 500; table headers and the Tổng cộng row keep their existing weight.
  Table-cell padding is
  8px; price, quantity, amount, and commission controls are 100px, 60px, 160px,
  and 120px wide respectively, including the matching totals controls.
  Selecting products in all current rows automatically appends a blank row;
  there is no Thêm dòng button. Rows with neither product nor quantity are excluded from validation
  and saving; partially filled rows must be completed or removed.
  The X button removes a row and
  renumbers STT. Prices come from Gói Dịch Vụ; positive whole quantities are
  required. Amounts equal price × quantity; employee commission equals the
  line amount × product commission percentage, rounded half-up to whole dong
  per line. Disabled money fields and a fixed, noneditable Tổng cộng row update
  immediately. Tổng cộng is right-aligned; total amount and total employee
  commission display as bold text in `#42220b`. Outside the table, directly
  below it and right-aligned above the save action, bold text in `#782828`
  displays Tip = Tổng Thu minus product total. Tip adds no table column.
  Employee commission is the sum of line commissions only;
  Tip is separate. Lưu hóa đơn sits at the bottom-right inside the card and is only enabled when
  customer, employee and every line are valid, at least one product is present,
  and amounts remain within the exact calculation range. Empty tables disable
  saving without an extra "add at least one row" message.
  Thêm khách mới below the customer selector is right-aligned and opens a form for required name,
  optional phone, optional Ngày sinh and optional local registration date/time (defaults to now).
  Lưu thông tin is enabled only for a valid form; it persists the new customer,
  selects that customer on the invoice and preserves existing invoice lines.
  Hủy bỏ closes without changes; failed customer saves preserve the popup draft.
  Lưu hóa đơn records the browser-local date/time at submission, persists an
  atomic invoice and shows the saved timestamp read-only, with Mã số (invoice id)
  right-aligned on the Ngày row; Hóa đơn mới starts a blank invoice.
  `#tinh-tien/<id>` opens that saved invoice read-only (linked from the Mã số
  column of Thống Kê → Hóa đơn).   Saved invoices are never edited: Hủy và tạo lại
    (with confirmation) marks one cancelled and refills a new draft with its
    customer, employee, Tổng Thu and products, keeping the original date. An
    already-cancelled invoice offers Tạo lại, which refills without cancelling. Failed saves preserve the draft; success
  notices may be closed. Product names/prices/commissions and customer/employee
  names are snapshotted, so later catalog changes/deletions do not rewrite bills.
  Unsaved drafts and the current invoice view are not retained across navigation
  or refresh; saved invoices remain in MySQL.
- **Gói Dịch Vụ**: four-column table (Tên gói, Giá, Chiết khấu nhân viên, Ghi chú), search across all
  fields (case/accent-insensitive), row selection, inline add/edit and confirmed
  bulk deletion. Edit requires exactly one selected row; delete requires at
  least one. Changing the search clears selection to avoid deleting hidden rows.
  Thêm inserts a blank row at the top; Sửa edits the selected row in place.
  Lưu validates and persists the row; Hủy discards the draft. Search and
  selection are disabled during editing, and failed saves preserve the draft.
  Success notices after add/edit/delete can be dismissed with the close button
  on all three CRUD pages; later actions display a new notice normally.
  Employee discount must be a whole percentage (0–100), validated in the UI
  and API and enforced by a MySQL constraint. Fractions are rejected, not rounded.
  Existing records receive 0%. The UI calculates the amount from the package
  price, rounded to whole dong, e.g. `15% (15,000đ)` for a 100,000-dong package;
  the inline preview updates when either price or percentage changes.
  The search occupies the left quarter on desktop; actions align right and the
  toolbar wraps on mobile. The table scrolls internally when needed.
- **Nhân Viên**: shared search/action toolbar and inline table with Họ tên
  (required), Số điện thoại, Ngày sinh, and Ngày bắt đầu. Thêm/Sửa/Lưu/Hủy,
  selection rules, confirmed bulk deletion, and error/draft handling match
  Gói Dịch Vụ. Search covers every field, including displayed dates, and ignores
  Vietnamese accents and case. Phone numbers are strings, preserving leading
  zeros. Birth date is optional; when entered it must be a valid date no later
  than today and displays as `dd/MM/yyyy`. Existing birth years are migrated
  to January 1 of that year, as selected for this application; the legacy year
  values are cleared so deleting a birth date does not restore it on restart.
  Start date is optional, defaults to the
  browser-local current day on each Thêm, and displays as `dd/MM/yyyy`.
- **Khách Hàng** (`#khach-hang`): four-column table with Họ tên (required),
  Số điện thoại, optional Ngày sinh, and Ngày đăng ký. Birth dates display as
  `dd/MM/yyyy`, reject future or invalid dates, and are included in search.
  Existing customers have no birth date until one is entered. The Thêm khách mới
  checkout dialog uses the same optional field and validation.
  Reuses the shared search/action toolbar,
  inline add/edit, selection rules and confirmed bulk deletion. Phone numbers
  retain leading zeros and may be blank. Registration date/time defaults to the
  browser-local current time when adding, may be edited or cleared, and displays
  as `dd/MM/yyyy HH:mm:ss`. Search covers all fields including time, ignoring
  case and Vietnamese accents.
- **Thống Kê → Hóa đơn**: shares the employee/customer report filters:
  Trong ngày, Từ đầu tháng đến nay, and Tùy chỉnh (selected by default, all data).
  Current-day boundaries use Vietnam time (`Asia/Ho_Chi_Minh`), independently of
  the browser, MySQL, or container timezone; stored invoice timestamps retain
  their existing local-date semantics. A native CSS pie chart shows up to three
  products with the highest total purchased quantity in the selected period.
  Each pie slice shows its purchased quantity only, without percentages in
  labels, tooltips, or accessibility text; the legend shows product names only.
  The chart is titled Top 3 sản phẩm ưa chuộng nhất and uses teal `#4fd3c4`,
  pink `#ff6f91`, and yellow `#ffcc00` slices with matching legend colors.
  The 120px pie appears to the right of the radio buttons, with its title
  above the legend in `#9d4b4b`; the overview wraps on narrow screens.
  The table displays the date (no time), Mã số (invoice id, linking to the
  invoice on Tính Tiền), snapshotted customer and product names with
  quantities, Tổng tiền nhận (`total_received`), and the serving employee.
  Date and received amount support sorting; search covers displayed fields
  without case or Vietnamese accents and filters only the selected period's
  table, not its chart. Cancelled invoices stay listed, greyed out with a
  "Đã hủy" tag, but are excluded from Tổng hóa đơn and from every chart and
  report. Tổng hóa đơn shows the current table result count at the
  right of the search toolbar. Loading and retryable errors are shown explicitly;
  chart requests fail independently without preventing table use.
  The invoice report table has borders and light gray (`#e9e9e9`) headers.
  Client-side paging renders 20 invoices per page. Search, sorting, and
  Tổng hóa đơn cover all matching invoices, not just the visible page;
  radio, date-range, and search changes return to page 1. The API still returns
  all matching invoices; this paging limits rendered rows, not query/download size.
  The Ngày column has sorting only, with no column filter. The shared From/To
  date controls display `dd/mm/yyyy`, with inclusive days.
  Từ ngày and Đến ngày appear as textbox placeholders instead of external labels;
  accessible names remain available when a date is filled in.
  Selecting a date closes its calendar; Áp dụng submits the date range.
  Date controls are enabled only for Tùy chỉnh; today and month-to-date disable
  them. Radio changes clear custom dates. Applying or clearing a date range
  updates both the pie chart and table; Xóa bộ lọc restores all data.
  Search, sorting and Tổng hóa đơn operate on the resulting table data.
- **Thống Kê → Nhân viên**: three SVG bar charts show bill count, Tip only,
  and Tip plus employee commission, with employee names on the X-axis and
  exact counts or VND values above the bars. Axis captions are omitted; numeric
  only zero and a rounded upper-limit tick are shown, with employee names retained.
  Bar chart upper limits advance to the next leading-digit boundary above the
  maximum (9 → 10, 281,000 → 300,000, 21,500,000 → 30,000,000); exact values
  above the bars remain unchanged. Customer bar charts use the same scale.
  The revenue line chart retains its existing ticks. The plot height is 120px in a 157px SVG,
  approximately two-thirds of its original height. Charts scroll horizontally when
  employee names need more space. Only employees with invoices in the selected
  period appear; an empty period displays an explicit empty state.
  Tùy chỉnh is selected by default and initially shows all data. Its From/To
  date controls accept an inclusive date range; Áp dụng updates all charts and
  Xóa bộ lọc restores all data. Trong ngày uses the current Vietnam day;
  Từ đầu tháng đến nay uses the first day of the current Vietnam month through
  today. Both disable the date controls. Radio changes clear custom dates.
  Loading and retryable errors are shown explicitly.
  `/api/invoices/employee-report?period=all|today|month` returns
  `{employees, start_date, end_date}`; `from` and `to` are accepted only for
  `all`. Each employee has `employee_key`, `employee_name`, `bill_count`,
  `total_tip`, and `total_income`. Counts and monetary aggregates are decimal
  strings, preserving sums beyond JavaScript's safe-integer range. Aggregation
  reads invoice headers once, avoiding product-line multiplication. Employee
  IDs keep same-name employees separate and combine renamed employees;
  deleted employees fall back to saved names, so deleted employees sharing
  a name cannot be distinguished. Display names come from invoice snapshots.
- **Thống Kê → Khách hàng**: two compact bar charts independently show the
  top five customers by bill count and by total paid (`SUM(total_received)`,
  including Tip). Each invoice counts once regardless of product-line count.
  Reuses the employee report's three radio options and date controls: Tùy chỉnh
  defaults to all data, inclusive custom dates update both charts after Áp dụng,
  and Xóa bộ lọc restores all data. Today and month-to-date use Vietnam time
  and disable the date filter. Names, exact values, loading, empty states and
  retryable errors follow the employee charts.
  `/api/invoices/customer-report?period=all|today|month` accepts optional
  `from` and `to` only for `all`, returning
  `{top_by_bills, top_by_spending, start_date, end_date}`.
  Each ranking has up to five rows with `customer_key`, `customer_name`,
  `bill_count`, and `total_paid`; counts and sums are exact decimal strings.
  A single query aggregates invoice headers and ranks both metrics independently;
  ties are resolved by customer key. IDs distinguish same-name customers and
  combine renames; deleted customers fall back to saved names, with the same
  same-name limitation as deleted employees.
- Persistent `spa` database with `service_packages`, `employees`, `customers`,
  `invoices`, and `invoice_items`, created automatically at
  backend startup without resetting existing data. No sample records.
- `/api/service-packages`: GET lists packages, POST adds one, PUT `/:id` edits
  one, and DELETE accepts `{ "ids": [1, 2] }` for bulk deletion. Add/edit bodies
  contain `name` (1–255 characters), `price` (whole VND, 0–999999999999),
  `employee_discount` (percentage, defaults to 0 when omitted), and
  `notes` (up to 2000 characters, empty string allowed). Inputs are validated
  and SQL parameters are bound.
- `/api/employees`: GET lists employees, POST adds one, PUT `/:id` edits one,
  and DELETE accepts `{ "ids": [1, 2] }`. Add/edit bodies contain `name`
  (1–255 characters), optional `phone` (up to 32 characters), optional
  `birth_date` (valid `yyyy-MM-dd`, no later than today in Vietnam), and optional `start_date`
  (valid `yyyy-MM-dd` date-only string). Omitted/blank dates are stored as NULL;
  the default current day is set by the UI, not the API. Dates are returned as
  strings without timezone conversion. Validation and bound SQL protect writes.
- `/api/customers`: GET lists customers, POST adds one, PUT `/:id` edits one,
  and DELETE accepts `{ "ids": [1, 2] }`. Add/edit bodies contain `name`
  (1–255 characters), optional `phone` (up to 32 characters), and optional
  `birth_date` (valid `yyyy-MM-dd`, no later than today in Vietnam), and optional
  `registration_date` (local `yyyy-MM-ddTHH:mm:ss` string; seconds optional).
  Birth dates are stored as DATE and returned without timezone conversion;
  omitted or empty birth dates are stored as NULL.
  Omitted/blank values are stored as NULL; the UI supplies the local current time.
  The backend accepts legacy date-only input as midnight. Existing DATE values
  are migrated non-destructively to DATETIME at midnight, preserving their day.
  GET/POST/PUT return local datetime strings including seconds, without timezone
  conversion or offsets; SQL parameters are bound.
- `/api/invoices`: POST saves `{request_id, date, customer_id, employee_id, total_received, items}`.
  POST `/:id/cancel` with `{date}` (local datetime) sets `cancelled_at` once and
  returns the invoice; repeating it keeps the first time. Revenue, customer,
  employee and top-product reports only count rows where `cancelled_at IS NULL`;
  the invoice list and GET `/:id` include `cancelled_at`.
  GET `/top-products?period=all|today|month|30days` queries `SUM(quantity)` and returns
  up to three products ordered by quantity descending, then product key.
  Products are grouped by catalog ID across renames; deleted products fall back
  to their saved names. Names come from invoice snapshots (`MAX(product_name)`
  within each group). Each result has `product_key`, `product_name`, and
  `quantity` as a decimal string to preserve large aggregate counts exactly.
  GET accepts `?period=all|today|month|30days` (defaults to `all`) and returns
  `{invoices, start_date, end_date}`.
  Optional `from=yyyy-MM-dd&to=yyyy-MM-dd` is supported by both endpoints;
  the UI sends the same range to the list and top products. Both dates must
  be valid and ordered; invalid ranges return 400. The API retains legacy
  `30days` and custom-period overrides for compatibility, but the UI uses
  all, today, and month with custom dates only for all.
  The first midnight and the last day's 23:59:59 are included.
  Each invoice includes `id`, `date`, `customer_name`, `employee_name`, numeric `total_received`, and `items`
  containing `id`, `product_name`, and numeric `quantity`. A single joined query
  reads invoice and product snapshots; bounded periods include their first
  midnight and exclude tomorrow's midnight. Invalid periods return HTTP 400.
  `total_received` is required nonnegative safe-integer VND and cannot be less
  than the server-calculated product total. The server derives and stores
  `tip = total_received - total_amount`; client-supplied Tip/totals are not trusted.
  Responses return `total_received`, `tip` and product-only `employee_discount_amount`.
  Existing invoices preserve product totals, line commissions and stored Tip;
  their Tổng Thu is migrated to `total_amount + tip`. Unsafe legacy sums stop
  migration explicitly instead of losing precision. The database enforces this
  balance and the safe-integer monetary range; commission no longer includes Tip.
  `request_id` is a UUID generated per draft; `date` is a valid local
  `yyyy-MM-ddTHH:mm:ss` string (seconds optional), stored as DATETIME and returned
  with seconds without timezone conversion. Legacy date-only input is accepted
  as midnight; existing invoice dates migrate to DATETIME at `00:00:00`, preserving
  their day and monetary totals.
  Each item contains `product_id`, a positive safe-integer `quantity`, and the
  expected catalog `price` and `employee_discount`. The server checks current
  catalog values and computes all money itself. Changed prices/commissions return
  409 rather than silently billing a different amount. Header and lines commit
  together, and monetary totals must not exceed `Number.MAX_SAFE_INTEGER`.
  Repeating a saved request UUID returns the original invoice with `replayed: true`
  (even if the draft was subsequently edited), preventing duplicate saves after
  uncertain network failures; the UI explicitly displays the original saved bill.
  GET `/:id`, save, replay, and cancellation read the invoice and its immutable
  line snapshots in one joined query, avoiding an extra database round trip.
  Catalog foreign
  keys use ON DELETE SET NULL, preserving existing catalog deletion behavior.

**Thống Kê → Doanh Thu** contains one compact line chart with Trong 7 ngày
(default, today and the preceding six Vietnam days), Từ đầu tháng đến nay, and Trong 1 năm
(the current month and previous eleven). Points run chronologically
left to right. Month-to-date shows four weekly groups: days 1–7, 8–14, 15–21,
and 22–month-end, counting only through today; future groups show zero.
The Trừ tip Switch defaults to yes: revenue sums invoice `total_amount`
(product price × quantity), excluding Tip without subtracting commission.
Switching to no sums `total_received`, including Tip. Both controls reload the
chart, and its title identifies the selected period and Tip treatment.
Exact VND values are shown; empty buckets are zero. The chart fits the available
width without horizontal scrolling. Loading and retryable errors are explicit.
`GET /api/invoices/revenue-report?period=7days|month|year&exclude_tip=true|false`
returns `{period, exclude_tip, points}` with `{key, label, revenue}` per point.
Revenue is an exact decimal string. Defaults are year and true; invalid options
return 400. Year responses also retain the legacy descending `months` array.

## Cloudflare Workers + TiDB deployment

### GitHub CI/CD and code review

`.github/workflows/ci.yml` runs backend/frontend tests, the SEO prerender build,
and a production Worker dry-run for pull requests and pushes to `main`.
`.github/workflows/deploy.yml` deploys only when manually started using
**Actions > Deploy production > Run workflow > main**. It reruns checks for
that exact commit and deploys the tested frontend artifact with its backend.
There is no automatic deployment on merge and no separate approval popup:
clicking **Run workflow** is the manual authorization.

Configure under **Repository Settings > Secrets and variables > Actions**:

- Secret `CLOUDFLARE_API_TOKEN`: a Cloudflare API token scoped to this account
  with Workers Scripts Edit and Account Settings Read permissions.
- Variable `CLOUDFLARE_ACCOUNT_ID`: `689781443e14ee29719e19f651281b1f`.

Production deploys use `backend/wrangler.production.json`, whose entrypoint is
the shared fetch-only `backend/workerFetch.js`. The workflow uploads a version
and activates it without deploying triggers: existing domain mappings and
secrets are preserved. It runs no database migrations or imports and does not
deploy the R2/scheduled backup configuration in `backend/wrangler.jsonc`.
Any new schema requirement must be handled separately before deployment.
Never place TiDB credentials in CI; the existing backup workflow is separate.

Use GitHub's native Copilot review, not an Actions bot. Under your GitHub
profile's **Copilot settings > Code review**, enable **Automatic Copilot code
review** and optionally **Review new pushes**, subject to your plan. The
repository's `.github/copilot-instructions.md` supplies review priorities;
the file alone does not enable automatic reviews or block merging.
If your repository plan supports rulesets, require the CI check before merging
to `main`. Copilot review is advisory, not a human approval.

Only committed and pushed files are available to Actions. Commit the complete
application needed by these workflows, including currently untracked source
files and images; do not include backups, spreadsheets, credentials, or
generated `.wrangler` files.

`backend\worker.js` serves the built React frontend and existing Express API
from one Worker. Local Node/Docker deployment continues to use mysql2.
The Worker uses `@tidbcloud/serverless` over HTTPS, not Hyperdrive. Its
interactive transactions are experimental: verify invoice save, replay and
rollback against TiDB before using real data.

Build the frontend, then use Wrangler (Node 22 or later) to deploy
`backend\wrangler.jsonc`. Configure `TIDB_HOST`, `TIDB_USERNAME`,
`TIDB_PASSWORD` and `TIDB_DATABASE` on the Worker. Store the password as a
Secret, never in source or Wrangler vars. Database schema/data import is
separate from code deployment; do not import browser login sessions. The
Worker does not run schema migrations, so before deploying invoice
cancellation run on TiDB:
`ALTER TABLE invoices ADD COLUMN cancelled_at DATETIME NULL;`

Workers Free has a 10 ms CPU budget per request. A production synthetic test
of the unchanged scrypt password verification used 46 ms CPU. A successful
deployment does not establish reliable login on Free; exceeding the budget
may terminate requests. No password hashing parameters have been weakened.
Login throttling remains isolate-local and is not a shared cloud rate limiter.

## Login

Unauthenticated visitors see Tài khoản and Mật khẩu fields and Đăng Nhập.
Incorrect credentials display "Sai tên đăng nhập hoặc mật khẩu". The top-right
nickname comes from the server; the account icon opens a Đăng xuất menu.
All business API routes require authentication, including reads and reports;
`/api/health` remains public for container health checks.

`POST /api/auth/login` accepts `{username, password}` and returns `{token, user}`.
`GET /api/auth/session` validates a Bearer token and returns `{user}`.
`POST /api/auth/logout` revokes that session on the server. Passwords are stored
as salted scrypt hashes; only SHA-256 hashes of random 256-bit session tokens
are stored in MySQL. Login is limited to 20 attempts per IP per 15 minutes,
reset after successful login. The limiter is per API process.

Verified sessions are cached by token hash for 30 seconds, with at most 1,000
entries per API process/Worker instance. Cache hits do not extend that lifetime;
misses and expired entries are checked against the database. Invalid tokens and
database errors are not cached. Logout revokes the database session and clears
the handling instance's entry; another instance may accept the old token for
up to 30 seconds. Cached user details can also be stale for that interval.

Login tokens persist in localStorage without automatic expiry, as requested.
Refresh, browser restart and API restart preserve login. Logout or clearing
the site's storage requires login again; clearing only HTTP cache may not clear
localStorage. Tokens are scoped to the browser origin, so localhost:5173 and
localhost:8080 have independent logins. Other tabs notice storage changes;
invalid/revoked tokens return the UI to login, while network/server failures
show an error rather than silently signing out.

Provision accounts once using `backend\seedUsers.js`, with database environment
variables set as in Frontend development. Set SPA_INITIAL_ACCOUNTS to a JSON
array of exactly three `{username, nickname}` entries. Supply the initial
password securely, without adding credentials to source files:

```powershell
$env:SPA_INITIAL_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Initial login password' -AsSecureString)).Password
Set-Location backend
node seedUsers.js
Remove-Item Env:SPA_INITIAL_PASSWORD
Remove-Item Env:SPA_INITIAL_ACCOUNTS
```

Re-running the seed preserves existing passwords. There is no public
registration or password-reset endpoint. Login usernames and hashed passwords
live in `login_users`; non-expiring session hashes live in `login_sessions`.

This is not a completed payment system. Payment processing and promotion CRUD
remain unimplemented. Keep it local: persistent localStorage tokens are
accessible to JavaScript, and stolen tokens remain valid until revoked.
Before exposing it publicly, use HTTPS, stronger per-account passwords,
shared login throttling, and an appropriate secure session-expiry policy.

## Code structure

- `frontend\src\main.jsx` bootstraps React and the Ant Design provider.
  `App.jsx` maps hash routes to the six independent modules in `pages\`.
- `components\` contains the shared layout, sidebar, topbar, empty states,
  `DataTable`, and `TableToolbar`. Pages supply table columns and action handlers;
  these shared components contain no service-package business rules.
- `hooks\` owns routing, health checks, and shared loading/selection/inline CRUD
  state in `useTableRecords`; package/employee/customer hooks provide their API calls,
  searchable fields and save values. `useCheckout` loads checkout catalogs and
  manages saving/read-only invoice state. `api\` handles entity HTTP requests;
  `utils\` contains currency/search/date formatting and tested checkout/discount calculations.
- `backend\app.js` wires middleware and injected database-backed route modules
  in `routes\`. `database.js` owns pool configuration and schema initialization;
  `server.js` owns application startup and graceful shutdown.

## Frontend development

Keep MySQL running in Docker. Run the backend locally in a separate terminal;
Vite proxies API calls to the local backend on port 3000. Neither source-code
change needs a Docker build during development.

```powershell
$env:MYSQL_HOST = '127.0.0.1'
$env:MYSQL_DATABASE = 'spa'
$env:MYSQL_USER = 'spa'
$env:MYSQL_PASSWORD = docker exec spa-management-database-1 printenv MYSQL_PASSWORD
Set-Location backend
npm run dev
```

Then start the frontend in another terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Production builds use `npm run build`.
The development API listens only on loopback; the production container listens
on all container interfaces. Node watch mode restarts on backend source changes,
and Vite updates the frontend automatically.

Styles live in `frontend\src\styles.scss` and are compiled by Vite using Sass.
Date fields use Ant Design masked pickers: manual entry advances after two day
digits, two month digits and four year digits. Registration dates also include
hours, minutes and seconds. On touch devices the mask is disabled, because phone
keyboards do not report digits to it; type the full `dd/mm/yyyy` or pick from the
calendar. The shared `LocalDatePicker` keeps form/API values
as local ISO strings without timezone conversion; optional dates remain clearable.
Fluid `clamp()` sizing and responsive grids adapt to laptop and phone widths.
The layout fills the viewport without page-level scrolling; the main content
and sidebar scroll independently only when their content overflows.
Below 768px the left sidebar is hidden behind a hamburger button in the header
and opens as a drawer that closes on navigation, Escape or outside click.
Below 768px every data table shows each row as a stacked card with column labels
instead of scrolling horizontally.
At 640px and below, checkout information fields stack vertically. No JavaScript viewport
scaling is used, and browser zoom remains available.

## Backend check

```powershell
Set-Location backend
npm ci
npm test
```

This uses Node's built-in test runner. The simulated outage intentionally logs
a database error and checks that the API responds with HTTP 503 rather than
reporting success.

Check frontend calculations, formatting and the API client from the project root:

```powershell
npm --prefix frontend test
```
