# Expensio — Tour & Business Expense Manager
DBMS Lab Project · Course Code CSE312 · Daffodil International University

Expensio lets a friend group create a tour event, log expenses, and automatically
split every bill across members as "dues" that get settled with a two-step
approval flow. It also includes an optional paid Business module for tracking
investment/profit among partners.

```
expensio/
├── database/          MySQL schema, triggers, procedures, views, sample data
├── backend/            Node.js + Express + MySQL REST API
└── frontend/           HTML/CSS/JS (vanilla) — no build step required
```

---

## 1. Prerequisites

- **MySQL 8.0+** (or MariaDB 10.5+) installed and running
- **Node.js 18+** and npm
- A code editor (VS Code recommended) with the **Live Server** extension, or any static file server

---

## 2. Set up the database

**Fresh install (you haven't created `expensio_db` before):**
```bash
cd database
mysql -u root -p < 01_schema.sql
mysql -u root -p < 02_logic.sql
mysql -u root -p < 03_sample_data.sql
```

**Already have `expensio_db` from an earlier version of this project?**
Your `tour_events` table won't have the new `join_code` column yet, and you
won't have the `upgrade_requests` table. Run both migrations once before
restarting the backend:
```bash
mysql -u root -p < 05_migration_join_code.sql
mysql -u root -p < 06_migration_v3.sql
```

(Optional) Run `04_demo_queries.sql` to see example queries you can screenshot
for your project report.

This creates the `expensio_db` database with 10 tables, 4 triggers, 3 stored
procedures, 3 views, and realistic seed data (24 users, 22 tours, 25 expenses,
73 dues, 20 businesses, 30 business transactions, etc).

> If `CREATE ROLE` in `02_logic.sql` fails because your MySQL user lacks
> privileges or your server predates 8.0, just skip that block — the
> `roles`/`role_id` application-level logic still works fully without it.

### Team photos (optional)
Drop your team's photos into `frontend/images/` named `asik.jpg`,
`ashraful.jpg`, `dristy.jpg`, `noman.jpg`, `tarek.jpg` — the team page already
links to them and falls back to initials automatically if a file is missing.

---

## 3. Run the backend API

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and set your MySQL password:
```
DB_PASSWORD=your_mysql_password
JWT_SECRET=any_long_random_string
```

Start the server:
```bash
npm start          # or: npm run dev  (with nodemon, auto-restarts)
```

You should see: `Expensio API running on port 5000`
Test it: open `http://localhost:5000/api/health` in a browser — you should see `{"status":"ok"}`.

---

## 4. Run the frontend

The frontend is plain HTML/CSS/JS — no build tools needed.

**Option A — VS Code Live Server (recommended):**
Right-click `frontend/index.html` → "Open with Live Server".

**Option B — any static server:**
```bash
cd frontend
python3 -m http.server 5500
```
Then open `http://localhost:5500`.

The frontend calls the API at `http://localhost:5000/api` by default (see
`frontend/js/api.js`, `API_BASE`). Make sure the backend is running first, and
that your backend's `.env` `CLIENT_ORIGIN` matches the URL your frontend runs on
(e.g. `http://localhost:5500`) so CORS allows the requests.

**Test login:** the seed data's user passwords are placeholder hashes, so
register a fresh account from the UI (`Get started`) rather than logging into a
seeded user. To make your own account an admin or premium user for testing,
run in MySQL:
```sql
UPDATE users SET role_id = 1 WHERE email = 'you@example.com'; -- 1=admin, 2=standard, 3=premium_business
```

---

## 5. Push the code to GitHub

```bash
cd expensio
git init
git add .
git commit -m "Initial commit: Expensio DBMS lab project"
git branch -M main
git remote add origin https://github.com/<your-username>/expensio.git
git push -u origin main
```

Create a `.gitignore` in the repo root first so you don't commit secrets or
`node_modules`:
```
backend/node_modules/
backend/.env
```

---

## 6. Deploy for free

### Backend (choose one — Vercel doesn't run persistent Node servers well, so use one of these instead):
- **Render** (recommended, generous free tier): New → Web Service → connect your
  GitHub repo → root directory `backend` → build command `npm install` → start
  command `npm start` → add the same environment variables from `.env`.
- **Railway**: New Project → Deploy from GitHub → set root to `backend` → add env vars.

For the **database**, use a free managed MySQL instance:
- Railway's MySQL plugin, or **Aiven**, or **FreeSQLDatabase**, or **PlanetScale**
  (MySQL-compatible). Copy the connection details into your backend's env vars.

### Frontend on Vercel:
1. Go to [vercel.com](https://vercel.com) → New Project → import your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Other** (it's static HTML, no build step).
4. Before deploying, open `frontend/js/api.js` and change:
   ```js
   const API_BASE = window.EXPENSIO_API_BASE || "http://localhost:5000/api";
   ```
   to your deployed backend URL, e.g.:
   ```js
   const API_BASE = window.EXPENSIO_API_BASE || "https://expensio-api.onrender.com/api";
   ```
5. Deploy. Vercel gives you a live URL like `https://expensio.vercel.app`.
6. Update your backend's `CLIENT_ORIGIN` env var on Render/Railway to that
   Vercel URL, then redeploy the backend, so CORS allows requests from
   production.

---

## 7. Project & report notes

- **Normalization**: all 10 tables are normalized to 3NF — see `database/01_schema.sql`.
- **Triggers**: `trg_dues_audit_update`, `trg_expense_insert_update_total`,
  `trg_expense_update_total`, `trg_expense_delete_total`.
- **Stored procedures**: `sp_split_expense`, `sp_settle_due` (wrapped in a
  transaction), `sp_request_due_approval`.
- **Views**: `vw_user_dashboard`, `vw_tour_expense_summary`, `vw_business_performance`.
- **Roles/privileges**: application-level via `users.role_id` (admin / standard
  / premium_business), plus optional MySQL-level `CREATE ROLE` statements in
  `02_logic.sql`.
- **Transactions**: `sp_settle_due` and the backend's tour/expense/business
  creation routes use `START TRANSACTION` / `COMMIT` / `ROLLBACK` so
  multi-step writes never partially apply.

Good luck with your submission!
