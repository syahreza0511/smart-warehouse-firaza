# Smart Warehouse Firaza

Smart Warehouse Firaza is an inventory web app for a wedding towel hamper business. The Owner monitors stock, and warehouse staff manage materials, record stock movements, and count physical inventory.

Individual capstone for Dicoding Bootcamp Batch 15, Full-Stack Web Developer track. Project ID **DB15-I015**. The application interface is in Indonesian.

![Rhea Owner dashboard with six sample materials, seven-day stock charts, and a low-stock watchlist](docs/images/rhea-owner-dashboard.png)

The screenshot uses synthetic inventory data from the local Rhea preview. [See the staff stock count on mobile](docs/images/rhea-staff-stock-count-mobile.png).

## What the app does

- **Dashboard.** See the number of active materials with normal, low, or depleted stock. The watchlist puts depleted materials first, followed by low-stock materials.
- **Stock history.** Search active materials by name. Each card shows the current and minimum stock and a seven-day chart based on Jakarta calendar days.
- **Materials.** Browse active and archived materials. Open a material to see its stock, recent transactions, and archive history.
- **Stock movements.** Staff record Stock In and Stock Out. The database rejects a Stock Out that exceeds the available stock.
- **Stock checks.** Staff select materials, record physical counts, and finalize adjustments. The interface uses the label **Pemeriksaan Stok**.

The dashboard reads current and minimum stock from the material record. It uses the transaction ledger to calculate previous closing balances in `Asia/Jakarta`. The last bar shows today's current balance. When the ledger cannot support all seven balances, the card shows that stock history is unavailable.

### Roles

| Role | Access |
| --- | --- |
| Owner (`OWNER`) | View the dashboard, material stock and history, and stock check sessions. |
| Warehouse Staff (`STAFF_WAREHOUSE`) | Manage materials and stock movements, start stock checks, and cancel active sessions with a reason. Only the staff member who starts a session can record counts and finalize it. |

Staff can archive zero-stock materials and reactivate them with a reason. Permanent deletion is limited to materials without history. A material's unit locks once a stock movement or stock check item refers to it.

### Stock check workflow

1. Staff start a session by choosing the materials to count. The database freezes those materials until finalization or cancellation.
2. The staff member who starts the session enters physical counts. The browser can recover unsaved counts in the same tab for up to eight hours.
3. Finalization updates the stock balances in one transaction. The database adds an adjustment for each non-zero difference. Cancellation releases the materials without changing their balances.

The app requests confirmation before leaving a page with unsaved counts. Stock movements and new stock check sessions use idempotency keys to prevent duplicate records on retry.

## Design

The Rhea interface uses warm graphite, charcoal, and champagne with DM Sans and Hugeicons Stroke Rounded. Desktop uses a sidebar and tables. Mobile uses a navigation drawer, stacked material and session rows, and one count input per material.

## Architecture

```mermaid
flowchart LR
    Browser["React interface"] -->|Axios| API["Next.js REST API"]
    API -->|Session cookies| Auth["Supabase Auth"]
    API -->|User session| DB["PostgreSQL with RLS and RPCs"]
```

| Layer | Implementation |
| --- | --- |
| Web app | Next.js 16 App Router, React 19, JavaScript |
| Interface | Tailwind CSS v4, shadcn/ui, Radix UI, DM Sans, Hugeicons |
| API | Next.js Route Handlers and Zod validation |
| Data and authentication | PostgreSQL, Supabase Auth, and cookie-based sessions |
| Tooling | Node.js 24, Supabase CLI, and GitHub Actions |

The browser calls the REST API under `/api/v1`. The server uses the signed-in user's Supabase session, and PostgreSQL enforces access through row-level security (RLS). Database functions apply inventory changes, and the transaction ledger is append-only.

### REST API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Sign in with `{ email, password }`. |
| `POST` | `/api/v1/auth/logout` | End the current session. |
| `GET` | `/api/v1/auth/session` | Get the signed-in user and role. |
| `GET` | `/api/v1/dashboard` | Get stock totals and up to 50 materials that need attention. |
| `GET` | `/api/v1/dashboard/stock-history` | Get active materials and seven daily stock points per material, or `null` if history is unavailable. |
| `GET` | `/api/v1/categories` | List categories. |
| `GET` | `/api/v1/materials?archived=true\|false` | List active or archived materials. |
| `POST` | `/api/v1/materials` | Add a material with `{ categoryId, name, unit, minimumStock }`. |
| `GET` | `/api/v1/materials/{id}` | Get stock details and the `unitLocked` and `deletable` flags. |
| `PUT` | `/api/v1/materials/{id}` | Update the same fields as the create request. |
| `DELETE` | `/api/v1/materials/{id}` | Permanently delete a material without history. |
| `POST` | `/api/v1/materials/{id}/archive` | Archive a material with `{ reason }`. |
| `POST` | `/api/v1/materials/{id}/reactivate` | Reactivate a material with `{ reason }`. |
| `GET` | `/api/v1/materials/{id}/status-events?limit=20` | Get the archive and reactivation history. |
| `GET` | `/api/v1/materials/{id}/transactions?limit=20` | Get recent transactions. The limit is 1 to 100. |
| `POST` | `/api/v1/stock-movements` | Record Stock In or Stock Out. Send an `Idempotency-Key` and `{ materialId, type, quantity, notes? }`. |
| `GET` | `/api/v1/stock-opnames?status=ACTIVE\|POSTED\|CANCELLED` | List up to 100 recent stock checks. The status filter is optional. |
| `POST` | `/api/v1/stock-opnames` | Start a stock check. Send an `Idempotency-Key` and `{ materialIds }`. |
| `GET` | `/api/v1/stock-opnames/{id}` | Get session details, differences, and action permissions. |
| `PUT` | `/api/v1/stock-opnames/{id}/counts` | Replace stored counts with `{ counts: [{ itemId, countedStock }] }`. |
| `POST` | `/api/v1/stock-opnames/{id}/post` | Finalize the session. Send `{}`. |
| `POST` | `/api/v1/stock-opnames/{id}/cancel` | Cancel the session with `{ reason }`. |

Write endpoints enforce the role and session rules above. Requests with a body use `Content-Type: application/json`. The API checks the origin of changes and logout requests. Errors include `error.code`, `error.message`, and optional `error.fields`.

If the client repeats a stock check creation request with the same key and material IDs, the API returns the original creation response. Read the session endpoint for its current status.

## Run locally

Install Node.js 24, npm, Git, and Docker Desktop. Run the following commands from a directory where you want to clone the project.

```bash
git clone https://github.com/syahreza0511/smart-warehouse-firaza.git
cd smart-warehouse-firaza
npm ci
npx supabase start
cp .env.example .env.local
```

`supabase start` starts the local stack and applies the SQL migrations in [supabase/migrations](supabase/migrations/). Run `npx supabase status -o env` to find the local API URL and keys. Keep that output private.

| Variable in `.env.local` | Local value |
| --- | --- |
| `SUPABASE_URL` | `http://127.0.0.1:54321` |
| `SUPABASE_PUBLISHABLE_KEY` | Local `PUBLISHABLE_KEY` from `supabase status` |
| `AUTH_COOKIE_SECURE` | `false` for local HTTP only. Omit it or set it to `true` on HTTPS. |

Use the publishable key in the app environment. Keep the service-role key in the shell for local Auth Admin commands. Git ignores `.env.local`.

### Create local accounts and a category

The administrator creates accounts and categories. Use synthetic data for this setup.

1. Set the shell variable `SERVICE_ROLE_KEY` to the value from the local Supabase status output. Create a confirmed Auth user.

   ```bash
   curl -X POST http://127.0.0.1:54321/auth/v1/admin/users \
     -H "apikey: $SERVICE_ROLE_KEY" \
     -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
     -H "Content-Type: application/json" \
     -d '{"email":"staff@example.test","password":"<your-local-password>","email_confirm":true}'
   ```

   Save the returned user ID. Repeat for an Owner account with a different email address.

2. Open a PostgreSQL shell in the local Supabase container.

   ```bash
   docker exec -it supabase_db_Smart-Warehouse-Firaza-GitHub-Ready psql -U postgres -d postgres
   ```

3. Add the staff user's profile and a category. Replace the example ID with the Auth user ID.

   ```sql
   select app_private.admin_provision_profile(
     '<auth-user-id>'::uuid, 'staff@example.test', 'Demo Staff',
     'STAFF_WAREHOUSE', 'developer', 'Local demo account', gen_random_uuid()
   );

   insert into public.categories (name) values ('[DEMO] Packaging');
   ```

   Repeat the profile command with the Owner account's ID and email. Use the `OWNER` role.

4. Start the app and open [localhost:3000](http://localhost:3000).

   ```bash
   npm run dev
   ```

   Sign in as staff to add materials. To set the initial balance, record a Stock In with the note `Saldo awal`.

## Tests and deployment

```bash
node --test 'tests/unit/*.test.mjs'
npm run build
```

GitHub Actions runs the unit tests and Next.js build for pull requests to `main` and pushes to `main`. Local integration tests use an isolated database. See the [test guide](tests/README.md).

The Rhea preview uses synthetic data. Browser checks covered the Owner and Warehouse Staff flows in Chromium at desktop and mobile widths. Safari, Firefox, and physical mobile devices remain outside that test coverage.

The stock history SQL test covers role access, Jakarta day boundaries, and missing or inconsistent ledger data. [Stock history SQL test](tests/integration/sql/dashboard-stock-history.sql).

Apply the [stock history migration](supabase/migrations/20261228000000_dashboard_stock_history.sql) to the target Supabase database before deploying the Rhea dashboard there.

### Capstone reviewer demo

The original capstone submission used commit `7f8d88c` and a separate database with synthetic data. The reviewer received credentials through the submission. Accounts require provisioning, and reviewer changes persist in the demo database. [Original reviewer demo](https://firaza-reviewer.vercel.app).

The original reviewer QA passed 17 scenarios in Chromium on November 17, 2026. See the [capstone implementation record](docs/STATUS-IMPLEMENTASI.md) for the test results and original interface.

## Current limits

- The material list uses the configured 1,000-row PostgREST limit. The dashboard watchlist shows up to 50 rows, and the stock check list shows up to 100 sessions.
- Unsaved count drafts stay in the current browser tab and expire after eight hours.
- The application has no export, global transaction history, or admin interface for accounts and categories.

## Repository layout

| Path | Contents |
| --- | --- |
| [app](app/) | Pages and REST API handlers |
| [components](components/) | Navigation, inventory forms, and shared UI |
| [lib](lib/) | API client, validation, and server modules |
| [supabase](supabase/) | Local configuration and SQL migrations |
| [tests](tests/) | Unit and integration tests |
| [docs](docs/README.md) | Documentation index, implementation record, and planning archive |
