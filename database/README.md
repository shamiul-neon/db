# Expensio — Database Setup

Run the files **in this exact order** in MySQL Workbench, phpMyAdmin, or the `mysql` CLI:

```bash
mysql -u root -p < 01_schema.sql
mysql -u root -p < 02_logic.sql
mysql -u root -p < 03_sample_data.sql
mysql -u root -p < 04_demo_queries.sql   # optional: run demonstration queries
```

- `01_schema.sql` — creates the `expensio_db` database and all 10 tables (3NF, PK/FK, CHECK constraints).
- `02_logic.sql` — roles, MySQL privileges/roles, 4 triggers, 3 stored procedures, 3 views.
- `03_sample_data.sql` — realistic seed data (24 users, 22 tours, ~90 tour memberships, 25 expenses, 73 dues, 48 notifications, 20 businesses, ~55 business members, 30 business transactions).
- `04_demo_queries.sql` — example INSERT / UPDATE / DELETE / SELECT (WHERE, GROUP BY, ORDER BY, LIMIT) / JOIN / aggregate / subquery / transaction / view queries you can screenshot for your report.

📖 **বাংলায় বিস্তারিত ডকুমেন্টেশন:** দেখুন [`DATABASE_DOCS_BN.md`](file:///Users/mtarekrahman/Desktop/expensio/database/DATABASE_DOCS_BN.md)

**Note on `CREATE ROLE`**: this needs MySQL 8.0+. If your server is older or you don't have privileges to create roles, you can skip that block in `02_logic.sql` — the application itself still enforces admin/standard/premium via the `role_id` column on `users`.

All password hashes in the seed data are placeholders. Real accounts created through the app's `/api/auth/register` endpoint get a proper bcrypt hash.
