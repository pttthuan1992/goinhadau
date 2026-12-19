# Gội Nhà Dậu — Spa Management Platform

Full-stack platform for a real hair-wash spa, **live in production** at https://goinhadau.com.
It has a public, SEO-friendly booking page and an authenticated staff app for invoicing,
commission/tip tracking, expenses, customers, and revenue reports.

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Ant Design](https://img.shields.io/badge/Ant_Design-0170FE?logo=antdesign&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL_8.4-4479A1?logo=mysql&logoColor=white)
![TiDB](https://img.shields.io/badge/TiDB_Serverless-E30C34?logo=tidb&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white)

## Architecture

```mermaid
flowchart LR
  FE["Frontend<br/>React + Vite + Ant Design"] -->|REST /api| BE["Backend<br/>Express on Cloudflare Workers"]
  BE -->|SQL over HTTPS| DB[("Database<br/>TiDB Serverless")]
```

The same Express app (`backend/app.js`) also runs on Node.js with MySQL 8.4 for local
development. Only the database adapter changes.

### Detailed view

```mermaid
flowchart LR
  subgraph FE["Frontend · React SPA"]
    direction TB
    PG["pages/<br/>Checkout · Reports · Management · Commercial"]
    HK["hooks/<br/>useCheckout · useTableRecords · useHashRoute"]
    AC["api/<br/>fetch client + Bearer token"]
    PG --> HK --> AC
  end

  subgraph BE["Backend · Cloudflare Worker"]
    direction TB
    WF["workerFetch.js<br/>static assets or /api"]
    PUB["Public routes<br/>/health · /auth · POST /booking-requests"]
    MW["Auth middleware<br/>session token hash + 30 s cache"]
    RT["Protected routes<br/>/invoices + reports · /customers · /employees<br/>/expenses · /service-packages · /booking-requests"]
    AD["DB adapter<br/>@tidbcloud/serverless"]
    WF --> PUB
    WF --> MW --> RT
    PUB --> AD
    RT --> AD
  end

  subgraph DB["TiDB Serverless"]
    direction TB
    T1[("invoices · invoice_items")]
    T2[("customers · employees<br/>service_packages · expenses")]
    T3[("login_users · login_sessions<br/>booking_requests")]
  end

  AC -->|HTTPS JSON| WF
  AD -->|SQL over HTTPS<br/>transactions| DB
```

## CI/CD

```mermaid
flowchart LR
  PR[Pull request / push to main] --> CI["CI: backend + frontend uinit tests<br/>"]
 
  CRON[Daily schedule] --> BK["TiDB SQL backup<br/>kept 60 days"]
```

## Tech stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 6, Ant Design 6, Sass, Day.js, build-time prerendering for SEO |
| **Backend** | Node.js, Express 5, injected database adapter (`mysql2` / `@tidbcloud/serverless`) |
| **Database** | MySQL 8.4 (local), TiDB Serverless (production), `DECIMAL` money columns, `CHECK` / FK constraints |
| **Cloud / Infra** | Cloudflare Workers + static assets, Docker Compose, nginx reverse proxy |
| **CI/CD** | GitHub Actions: CI, manual production deploy, scheduled database backups; Copilot code review |
| **Testing** | Node built-in test runner (`node --test`), 28 test files, no extra test framework |

## Engineering highlights

- **Exact money handling:** VND is stored as `DECIMAL(16,0)` and returned as decimal strings, so values above JavaScript's safe-integer range stay exact. Commission is rounded half-up per line.
- **Transactional integrity:** each invoice and its lines are saved in one atomic transaction. Request-ID deduplication makes client retries safe; a retry never creates a second invoice.
- **Runs on two platforms:** one codebase serves Docker/Node and Cloudflare Workers (`AsyncLocalStorage` gives each request its own TiDB connection).
- **Security:** passwords use salted scrypt; only SHA-256 hashes of session tokens are stored. Login is rate-limited, every business API requires authentication, and the public booking form is validated and rate-limited with idempotent retries.
- **Failures are never reported as success:** the API returns HTTP 503 when the database is unreachable, and tests simulate the outage.
- **Safe delivery:** CI tests the frontend and backend, builds the prerendered site, and dry-runs the Worker deploy. Production deploys are manual, use the exact tested artifact, run no startup migrations, and never give CI access to database credentials.
- **Operations:** daily TiDB SQL backups with `SHA256SUMS`, kept for 60 days.

## Features

- **Checkout:** invoice builder with live totals, employee commission, tip, and inline new-customer creation
- **Reports:** revenue, customer, and employee reports with Excel export
- **Management:** CRUD for expenses, customers, service packages, and employees
- **Public page:** SEO-optimized commercial page with a booking form; staff get a polling notification bell

## Screenshots

**Revenue report:** daily revenue, expenses, and profit

![Revenue report](docs/screenshots/revenue-report.png)

**Invoice report:** date filters, top products, and Excel export (customer and staff names blurred)

![Invoice report](docs/screenshots/invoice-report.png)

## Running locally

**Prerequisites:** Docker Desktop, Node.js 22+

### 1. Start everything with Docker

```powershell
$env:MYSQL_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL app password' -AsSecureString)).Password
$env:MYSQL_ROOT_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL root password' -AsSecureString)).Password
docker compose up -d --build --wait
```

Open http://localhost:8080. The schema is created automatically on first start.
Stop with `docker compose down` (data is kept in the `mysql-data` volume; `down -v` deletes it).

### 2. Create staff login accounts (once)

Run in the same terminal as step 1 (it reuses `MYSQL_PASSWORD`). Exactly three accounts are required.

```powershell
$env:MYSQL_HOST = '127.0.0.1'; $env:MYSQL_DATABASE = 'spa'; $env:MYSQL_USER = 'spa'
$env:SPA_INITIAL_ACCOUNTS = '[{"username":"admin","nickname":"Admin"},{"username":"staff1","nickname":"Staff 1"},{"username":"staff2","nickname":"Staff 2"}]'
$env:SPA_INITIAL_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Initial password' -AsSecureString)).Password
node backend\seedUsers.js
```

### 3. Development mode (hot reload)

Keep the Docker MySQL running, then in two terminals:

```powershell
# Terminal 1: API on http://127.0.0.1:3000
cd backend; npm ci; npm run dev

# Terminal 2: UI (Vite proxies /api to the backend)
cd frontend; npm ci; npm run dev
```

The backend needs the same `MYSQL_*` variables as step 2.

### 4. Tests

```powershell
npm --prefix backend test
npm --prefix frontend test
```

## Deployment

Production runs on Cloudflare Workers + TiDB Serverless. Deploy manually from GitHub:
**Actions → Deploy production → Run workflow → main**. The workflow re-runs all checks before deploying.

Required GitHub settings: secret `CLOUDFLARE_API_TOKEN` and variable `CLOUDFLARE_ACCOUNT_ID`.
Deploys do not run database migrations; apply schema changes to TiDB before deploying.

## Project structure

```text
backend/    Express app, routes/, MySQL + TiDB adapters, Worker entrypoints, tests
frontend/   React app: pages/, components/, hooks/, api/, utils/, prerender.mjs
.github/    ci.yml · deploy.yml · database-backup.yml
compose.yaml  MySQL + backend + nginx frontend
```
