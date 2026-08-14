-- ============================================================
-- EXPENSIO DATABASE - MIGRATION v2
-- Run this ONLY if you already created expensio_db with the
-- original 01_schema.sql (i.e. tour_events has no join_code
-- column yet). Fresh installs should just use 01_schema.sql,
-- which already includes join_code.
-- ============================================================
USE expensio_db;

-- 1. Add the column as nullable first (existing rows need a value before we can enforce NOT NULL/UNIQUE)
ALTER TABLE tour_events ADD COLUMN join_code VARCHAR(8) NULL AFTER destination;

-- 2. Backfill every existing tour with a random 6-character code
UPDATE tour_events
SET join_code = UPPER(SUBSTRING(REPLACE(MD5(RAND()), '0', 'A'), 1, 6))
WHERE join_code IS NULL;

-- 3. Lock the column down: required + unique, same as a fresh install
ALTER TABLE tour_events MODIFY COLUMN join_code VARCHAR(8) NOT NULL;
ALTER TABLE tour_events ADD UNIQUE KEY uq_tour_join_code (join_code);

-- Sanity check — every tour should now have a code
SELECT tour_id, tour_name, join_code FROM tour_events;
