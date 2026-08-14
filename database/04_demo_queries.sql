-- ============================================================
-- EXPENSIO DATABASE - DEMONSTRATION QUERIES
-- Run these AFTER 01_schema.sql, 02_logic.sql, 03_sample_data.sql
-- ============================================================
USE expensio_db;

-- ------------------------------------------------------------
-- A. BASIC SELECT with WHERE, ORDER BY, LIMIT
-- ------------------------------------------------------------
SELECT tour_id, tour_name, destination, total_expenditure
FROM tour_events
WHERE status = 'completed'
ORDER BY total_expenditure DESC
LIMIT 5;

-- ------------------------------------------------------------
-- B. GROUP BY + Aggregate Functions
-- ------------------------------------------------------------
SELECT u.full_name, COUNT(e.expense_id) AS bills_paid, SUM(e.amount) AS total_paid
FROM users u
JOIN expenses e ON e.paid_by = u.user_id
GROUP BY u.user_id, u.full_name
ORDER BY total_paid DESC;

-- ------------------------------------------------------------
-- C. JOIN across 4 tables
-- ------------------------------------------------------------
SELECT t.tour_name, e.title, e.amount, payer.full_name AS paid_by, ower.full_name AS owed_by, d.status
FROM dues d
JOIN expenses e   ON d.expense_id = e.expense_id
JOIN tour_events t ON e.tour_id = t.tour_id
JOIN users payer  ON d.owed_to = payer.user_id
JOIN users ower    ON d.owed_by = ower.user_id
WHERE t.tour_id = 1;

-- ------------------------------------------------------------
-- D. Subquery: users whose total pending dues exceed the average
-- ------------------------------------------------------------
SELECT u.full_name, SUM(d.amount) AS pending_total
FROM users u
JOIN dues d ON d.owed_by = u.user_id AND d.status <> 'approved'
GROUP BY u.user_id, u.full_name
HAVING SUM(d.amount) > (
    SELECT AVG(sub.total) FROM (
        SELECT SUM(amount) AS total FROM dues WHERE status <> 'approved' GROUP BY owed_by
    ) AS sub
);

-- ------------------------------------------------------------
-- E. Correlated subquery: tours with above-average member count
-- ------------------------------------------------------------
SELECT t.tour_name, (SELECT COUNT(*) FROM tour_members tm WHERE tm.tour_id = t.tour_id) AS members
FROM tour_events t
WHERE (SELECT COUNT(*) FROM tour_members tm WHERE tm.tour_id = t.tour_id) >
      (SELECT AVG(cnt) FROM (SELECT COUNT(*) cnt FROM tour_members GROUP BY tour_id) x);

-- ------------------------------------------------------------
-- F. INSERT (new expense) + CALL stored procedure to split it
-- ------------------------------------------------------------
INSERT INTO expenses (tour_id, paid_by, title, amount) VALUES (1, 3, 'Extra Boat Trip', 1500.00);
CALL sp_split_expense(LAST_INSERT_ID());

-- ------------------------------------------------------------
-- G. UPDATE: change an expense amount (trigger auto-adjusts tour total)
-- ------------------------------------------------------------
UPDATE expenses SET amount = 1700.00 WHERE title = 'Extra Boat Trip';

-- ------------------------------------------------------------
-- H. DELETE: remove a cancelled tour's dangling notification
-- ------------------------------------------------------------
DELETE FROM notifications WHERE is_read = TRUE AND notification_id = (
    SELECT notification_id FROM (SELECT notification_id FROM notifications WHERE is_read = TRUE LIMIT 1) t
);

-- ------------------------------------------------------------
-- I. TRANSACTION demo: settle a due safely (uses sp_settle_due)
--    payee (owed_to) approves; wrapped internally in START TRANSACTION/COMMIT
-- ------------------------------------------------------------
CALL sp_request_due_approval(1);
CALL sp_settle_due(1, (SELECT owed_to FROM dues WHERE due_id = 1));

-- ------------------------------------------------------------
-- J. VIEW usage
-- ------------------------------------------------------------
SELECT * FROM vw_user_dashboard WHERE user_id = 1;
SELECT * FROM vw_tour_expense_summary ORDER BY total_expenditure DESC LIMIT 5;
SELECT * FROM vw_business_performance ORDER BY total_profit DESC;

-- ------------------------------------------------------------
-- K. Audit trail check (populated automatically by trg_dues_audit_update)
-- ------------------------------------------------------------
SELECT * FROM audit_log ORDER BY changed_at DESC LIMIT 10;
