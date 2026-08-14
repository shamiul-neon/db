-- ============================================================
-- EXPENSIO DATABASE - LOGIC LAYER
-- Triggers, Stored Procedures, Views, Transactions, Privileges
-- ============================================================
USE expensio_db;

-- ------------------------------------------------------------
-- SEED ROLES
-- ------------------------------------------------------------
INSERT INTO roles (role_name, description) VALUES
('admin', 'Full system access, can manage users/tours/businesses'),
('standard', 'Can join tours, add expenses, settle dues'),
('premium_business', 'Standard access + can create/manage a Business');

-- ------------------------------------------------------------
-- MYSQL DATABASE ROLES / PRIVILEGES (system-level, not app rows)
-- Run as a MySQL admin user. Adjust 'app_password' before use.
-- ------------------------------------------------------------
CREATE ROLE IF NOT EXISTS 'expensio_admin', 'expensio_standard', 'expensio_premium';

GRANT ALL PRIVILEGES ON expensio_db.* TO 'expensio_admin';

GRANT SELECT, INSERT, UPDATE ON expensio_db.tour_events TO 'expensio_standard';
GRANT SELECT, INSERT, UPDATE ON expensio_db.tour_members TO 'expensio_standard';
GRANT SELECT, INSERT, UPDATE ON expensio_db.expenses TO 'expensio_standard';
GRANT SELECT, INSERT, UPDATE ON expensio_db.dues TO 'expensio_standard';
GRANT SELECT ON expensio_db.audit_log TO 'expensio_standard';
GRANT SELECT, INSERT, UPDATE ON expensio_db.notifications TO 'expensio_standard';

GRANT SELECT, INSERT, UPDATE ON expensio_db.businesses TO 'expensio_premium';
GRANT SELECT, INSERT, UPDATE ON expensio_db.business_members TO 'expensio_premium';
GRANT SELECT, INSERT, UPDATE ON expensio_db.business_transactions TO 'expensio_premium';

-- Example: create application-level MySQL users and attach roles
-- CREATE USER 'expensio_app'@'%' IDENTIFIED BY 'app_password';
-- GRANT 'expensio_standard' TO 'expensio_app'@'%';
-- SET DEFAULT ROLE 'expensio_standard' TO 'expensio_app'@'%';

-- ============================================================
-- TRIGGERS
-- ============================================================

-- 1) Audit trail: whenever a due's status/amount is updated
DELIMITER $$
CREATE TRIGGER trg_dues_audit_update
AFTER UPDATE ON dues
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status OR OLD.amount <> NEW.amount THEN
        INSERT INTO audit_log (table_name, record_id, action_type, old_value, new_value, changed_by)
        VALUES (
            'dues',
            NEW.due_id,
            'UPDATE',
            CONCAT('status=', OLD.status, ', amount=', OLD.amount),
            CONCAT('status=', NEW.status, ', amount=', NEW.amount),
            NEW.owed_to
        );
    END IF;
END$$
DELIMITER ;

-- 2) Auto-update tour_events.total_expenditure whenever a new bill/expense is added
DELIMITER $$
CREATE TRIGGER trg_expense_insert_update_total
AFTER INSERT ON expenses
FOR EACH ROW
BEGIN
    UPDATE tour_events
    SET total_expenditure = total_expenditure + NEW.amount
    WHERE tour_id = NEW.tour_id;
END$$
DELIMITER ;

-- 3) Keep total_expenditure correct if an expense amount is edited or removed
DELIMITER $$
CREATE TRIGGER trg_expense_update_total
AFTER UPDATE ON expenses
FOR EACH ROW
BEGIN
    UPDATE tour_events
    SET total_expenditure = total_expenditure - OLD.amount + NEW.amount
    WHERE tour_id = NEW.tour_id;
END$$
DELIMITER ;

DELIMITER $$
CREATE TRIGGER trg_expense_delete_total
AFTER DELETE ON expenses
FOR EACH ROW
BEGIN
    UPDATE tour_events
    SET total_expenditure = total_expenditure - OLD.amount
    WHERE tour_id = OLD.tour_id;
END$$
DELIMITER ;

-- ============================================================
-- STORED PROCEDURES
-- ============================================================

-- 1) Split a new expense equally among all tour members (excluding payer)
--    and create/update their "due" rows. Called right after an expense insert.
DELIMITER $$
CREATE PROCEDURE sp_split_expense(IN p_expense_id INT)
BEGIN
    DECLARE v_tour_id INT;
    DECLARE v_paid_by INT;
    DECLARE v_amount DECIMAL(10,2);
    DECLARE v_member_count INT;
    DECLARE v_share DECIMAL(10,2);

    SELECT tour_id, paid_by, amount
      INTO v_tour_id, v_paid_by, v_amount
      FROM expenses WHERE expense_id = p_expense_id;

    SELECT COUNT(*) INTO v_member_count
      FROM tour_members WHERE tour_id = v_tour_id;

    IF v_member_count > 1 THEN
        SET v_share = ROUND(v_amount / v_member_count, 2);

        INSERT INTO dues (expense_id, owed_by, owed_to, amount, status)
        SELECT p_expense_id, tm.user_id, v_paid_by, v_share, 'pending'
        FROM tour_members tm
        WHERE tm.tour_id = v_tour_id AND tm.user_id <> v_paid_by;
    END IF;
END$$
DELIMITER ;

-- 2) Settle a due: wraps the approval + notification in a TRANSACTION
--    so partial updates never happen (data integrity requirement).
DELIMITER $$
CREATE PROCEDURE sp_settle_due(IN p_due_id INT, IN p_approver_id INT)
BEGIN
    DECLARE v_owed_to INT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT owed_to INTO v_owed_to FROM dues WHERE due_id = p_due_id FOR UPDATE;

    IF v_owed_to IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Due not found';
    END IF;

    IF v_owed_to <> p_approver_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only the payee can approve this due';
    END IF;

    UPDATE dues SET status = 'approved' WHERE due_id = p_due_id;

    INSERT INTO notifications (user_id, message, related_due_id)
    SELECT owed_by, CONCAT('Your due of ', amount, ' was approved and marked settled.'), due_id
    FROM dues WHERE due_id = p_due_id;

    COMMIT;
END$$
DELIMITER ;

-- 3) A member requests settlement approval (creates a 'requested' state + notifies payee)
DELIMITER $$
CREATE PROCEDURE sp_request_due_approval(IN p_due_id INT)
BEGIN
    DECLARE v_owed_to INT;
    UPDATE dues SET status = 'requested' WHERE due_id = p_due_id;
    SELECT owed_to INTO v_owed_to FROM dues WHERE due_id = p_due_id;
    INSERT INTO notifications (user_id, message, related_due_id)
    VALUES (v_owed_to, 'A member requests approval to mark a due as settled.', p_due_id);
END$$
DELIMITER ;

-- ============================================================
-- VIEWS
-- ============================================================

-- 1) Dashboard summary per user: totals across tours & business
CREATE VIEW vw_user_dashboard AS
SELECT
    u.user_id,
    u.full_name,
    COALESCE(SUM(CASE WHEN d.owed_by = u.user_id AND d.status <> 'approved' THEN d.amount END), 0) AS total_owed,
    COALESCE(SUM(CASE WHEN d.owed_to = u.user_id AND d.status <> 'approved' THEN d.amount END), 0) AS total_receivable,
    (SELECT COUNT(*) FROM tour_members tmx WHERE tmx.user_id = u.user_id) AS active_tours,
    (SELECT COALESCE(SUM(bt.amount),0) FROM business_transactions bt
        JOIN business_members bm ON bm.business_id = bt.business_id
        WHERE bm.user_id = u.user_id AND bt.txn_type = 'investment') AS total_investment,
    (SELECT COALESCE(SUM(bt.amount),0) FROM business_transactions bt
        JOIN business_members bm ON bm.business_id = bt.business_id
        WHERE bm.user_id = u.user_id AND bt.txn_type = 'profit') AS total_profit
FROM users u
LEFT JOIN dues d ON (d.owed_by = u.user_id OR d.owed_to = u.user_id)
GROUP BY u.user_id, u.full_name;

-- 2) Tour expense breakdown view
CREATE VIEW vw_tour_expense_summary AS
SELECT
    t.tour_id,
    t.tour_name,
    t.destination,
    t.total_expenditure,
    COUNT(DISTINCT tm.user_id) AS member_count,
    ROUND(t.total_expenditure / NULLIF(COUNT(DISTINCT tm.user_id),0), 2) AS avg_per_member
FROM tour_events t
LEFT JOIN tour_members tm ON tm.tour_id = t.tour_id
GROUP BY t.tour_id, t.tour_name, t.destination, t.total_expenditure;

-- 3) Business performance view
CREATE VIEW vw_business_performance AS
SELECT
    b.business_id,
    b.business_name,
    COALESCE(SUM(CASE WHEN bt.txn_type='investment' THEN bt.amount END),0) AS total_investment,
    COALESCE(SUM(CASE WHEN bt.txn_type='profit' THEN bt.amount END),0) AS total_profit,
    COALESCE(SUM(CASE WHEN bt.txn_type='expense' THEN bt.amount END),0) AS total_expense,
    COUNT(DISTINCT bm.user_id) AS member_count
FROM businesses b
LEFT JOIN business_transactions bt ON bt.business_id = b.business_id
LEFT JOIN business_members bm ON bm.business_id = b.business_id
GROUP BY b.business_id, b.business_name;
