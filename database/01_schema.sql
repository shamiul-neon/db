-- ============================================================
-- EXPENSIO DATABASE - SCHEMA (3NF)
-- Course: Database Management System Lab (CSE312)
-- ============================================================

DROP DATABASE IF EXISTS expensio_db;
CREATE DATABASE expensio_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE expensio_db;

-- ------------------------------------------------------------
-- 1. ROLES
-- ------------------------------------------------------------
CREATE TABLE roles (
    role_id     INT AUTO_INCREMENT PRIMARY KEY,
    role_name   VARCHAR(30) NOT NULL UNIQUE,           -- 'admin', 'standard', 'premium_business'
    description VARCHAR(255)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 2. USERS
-- ------------------------------------------------------------
CREATE TABLE users (
    user_id          INT AUTO_INCREMENT PRIMARY KEY,
    full_name        VARCHAR(100) NOT NULL,
    email            VARCHAR(150) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    phone_no         VARCHAR(20)  NOT NULL,
    mobile_banking_provider ENUM('bKash','Rocket','Nagad','Upay','Other') DEFAULT 'bKash',
    mobile_banking_no VARCHAR(20) NOT NULL,
    role_id          INT NOT NULL DEFAULT 2,
    is_active        BOOLEAN DEFAULT TRUE,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(role_id),
    CONSTRAINT chk_phone CHECK (CHAR_LENGTH(phone_no) >= 10)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 3. TOUR EVENTS
-- ------------------------------------------------------------
CREATE TABLE tour_events (
    tour_id       INT AUTO_INCREMENT PRIMARY KEY,
    tour_name     VARCHAR(150) NOT NULL,
    destination   VARCHAR(150) NOT NULL,
    join_code     VARCHAR(8) NOT NULL UNIQUE,   -- shareable code friends use to join
    start_date    DATE NOT NULL,
    end_date      DATE NOT NULL,
    created_by    INT NOT NULL,
    total_expenditure DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    status        ENUM('planning','ongoing','completed','cancelled') DEFAULT 'planning',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tour_creator FOREIGN KEY (created_by) REFERENCES users(user_id),
    CONSTRAINT chk_tour_dates CHECK (end_date >= start_date),
    CONSTRAINT chk_total_nonneg CHECK (total_expenditure >= 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 4. TOUR MEMBERS (many-to-many: users <-> tour_events)
-- ------------------------------------------------------------
CREATE TABLE tour_members (
    tour_member_id INT AUTO_INCREMENT PRIMARY KEY,
    tour_id     INT NOT NULL,
    user_id     INT NOT NULL,
    joined_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tm_tour FOREIGN KEY (tour_id) REFERENCES tour_events(tour_id) ON DELETE CASCADE,
    CONSTRAINT fk_tm_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT uq_tour_user UNIQUE (tour_id, user_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 5. EXPENSES
-- ------------------------------------------------------------
CREATE TABLE expenses (
    expense_id   INT AUTO_INCREMENT PRIMARY KEY,
    tour_id      INT NOT NULL,
    paid_by      INT NOT NULL,
    title        VARCHAR(150) NOT NULL,              -- e.g. Transport cost, Tea Bill
    amount       DECIMAL(10,2) NOT NULL,
    expense_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exp_tour FOREIGN KEY (tour_id) REFERENCES tour_events(tour_id) ON DELETE CASCADE,
    CONSTRAINT fk_exp_payer FOREIGN KEY (paid_by) REFERENCES users(user_id),
    CONSTRAINT chk_amount_pos CHECK (amount > 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 6. DUES (per-member split of an expense)
-- ------------------------------------------------------------
CREATE TABLE dues (
    due_id        INT AUTO_INCREMENT PRIMARY KEY,
    expense_id    INT NOT NULL,
    owed_by       INT NOT NULL,       -- member who owes
    owed_to       INT NOT NULL,       -- member who paid originally
    amount        DECIMAL(10,2) NOT NULL,
    status        ENUM('pending','requested','approved') DEFAULT 'pending',
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_due_expense FOREIGN KEY (expense_id) REFERENCES expenses(expense_id) ON DELETE CASCADE,
    CONSTRAINT fk_due_owedby FOREIGN KEY (owed_by) REFERENCES users(user_id),
    CONSTRAINT fk_due_owedto FOREIGN KEY (owed_to) REFERENCES users(user_id),
    CONSTRAINT chk_due_amount CHECK (amount >= 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 7. AUDIT LOG (populated by trigger)
-- ------------------------------------------------------------
CREATE TABLE audit_log (
    audit_id     INT AUTO_INCREMENT PRIMARY KEY,
    table_name   VARCHAR(50) NOT NULL,
    record_id    INT NOT NULL,
    action_type  VARCHAR(20) NOT NULL,
    old_value    VARCHAR(255),
    new_value    VARCHAR(255),
    changed_by   INT,
    changed_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 8. BUSINESSES (premium paid feature)
-- ------------------------------------------------------------
CREATE TABLE businesses (
    business_id   INT AUTO_INCREMENT PRIMARY KEY,
    business_name VARCHAR(150) NOT NULL,
    owner_id      INT NOT NULL,
    description   VARCHAR(500),
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_biz_owner FOREIGN KEY (owner_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE business_members (
    business_member_id INT AUTO_INCREMENT PRIMARY KEY,
    business_id  INT NOT NULL,
    user_id      INT NOT NULL,
    role_in_business ENUM('owner','partner','investor') DEFAULT 'partner',
    joined_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_bm_business FOREIGN KEY (business_id) REFERENCES businesses(business_id) ON DELETE CASCADE,
    CONSTRAINT fk_bm_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT uq_biz_user UNIQUE (business_id, user_id)
) ENGINE=InnoDB;

CREATE TABLE business_transactions (
    txn_id       INT AUTO_INCREMENT PRIMARY KEY,
    business_id  INT NOT NULL,
    user_id      INT NOT NULL,
    txn_type     ENUM('investment','profit','expense') NOT NULL,
    amount       DECIMAL(12,2) NOT NULL,
    note         VARCHAR(255),
    txn_date     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_txn_business FOREIGN KEY (business_id) REFERENCES businesses(business_id) ON DELETE CASCADE,
    CONSTRAINT fk_txn_user FOREIGN KEY (user_id) REFERENCES users(user_id),
    CONSTRAINT chk_txn_amount CHECK (amount > 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 9. NOTIFICATIONS (due-settlement requests etc.)
-- ------------------------------------------------------------
CREATE TABLE notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT NOT NULL,
    message      VARCHAR(255) NOT NULL,
    is_read      BOOLEAN DEFAULT FALSE,
    related_due_id INT,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_due FOREIGN KEY (related_due_id) REFERENCES dues(due_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 10. BUSINESS UPGRADE REQUESTS (Standard -> Premium Business)
-- ------------------------------------------------------------
CREATE TABLE upgrade_requests (
    request_id   INT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT NOT NULL,
    plan         ENUM('monthly','yearly') NOT NULL,
    status       ENUM('pending','approved','rejected') DEFAULT 'pending',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at  TIMESTAMP NULL,
    CONSTRAINT fk_upgrade_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Helpful indexes
-- ------------------------------------------------------------
CREATE INDEX idx_expenses_tour ON expenses(tour_id);
CREATE INDEX idx_dues_owedby ON dues(owed_by);
CREATE INDEX idx_dues_owedto ON dues(owed_to);
CREATE INDEX idx_txn_business ON business_transactions(business_id);
