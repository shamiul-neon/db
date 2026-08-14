-- ============================================================
-- EXPENSIO DATABASE - MIGRATION v3
-- Run this if your database was created before the business
-- upgrade-request feature was added. Fresh installs should just
-- use 01_schema.sql, which already includes this table.
-- ============================================================
USE expensio_db;

CREATE TABLE IF NOT EXISTS upgrade_requests (
    request_id   INT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT NOT NULL,
    plan         ENUM('monthly','yearly') NOT NULL,
    status       ENUM('pending','approved','rejected') DEFAULT 'pending',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at  TIMESTAMP NULL,
    CONSTRAINT fk_upgrade_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
