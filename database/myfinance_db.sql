-- ============================================================
-- MyFinance - Control Financiero Personal
-- Base de datos: MySQL 8+ (InnoDB, utf8mb4)
-- ============================================================

CREATE DATABASE IF NOT EXISTS myfinance_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE myfinance_db;

-- ------------------------------------------------------------
-- 6.1 Tabla: users
-- Único usuario propietario.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id              INT           NOT NULL AUTO_INCREMENT,
  name            VARCHAR(100)  NOT NULL,
  email           VARCHAR(150)  NOT NULL,
  password_hash   VARCHAR(255)  NOT NULL,
  allow_negative_balance BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- 6.2 Tabla: accounts
-- Las cuatro cuentas financieras.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accounts (
  id              INT           NOT NULL AUTO_INCREMENT,
  name            VARCHAR(100)  NOT NULL,
  account_type    VARCHAR(50)   NOT NULL,
  initial_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  active          BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- 6.3 Tabla: categories
-- Categorías de ingresos y gastos.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id              INT           NOT NULL AUTO_INCREMENT,
  name            VARCHAR(100)  NOT NULL,
  type            ENUM('income','expense') NOT NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_name_type (name, type),
  KEY idx_categories_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- 6.4 Tabla: transactions
-- Movimientos de ingresos y gastos.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id               INT           NOT NULL AUTO_INCREMENT,
  account_id       INT           NOT NULL,
  category_id      INT           NOT NULL,
  type             ENUM('income','expense') NOT NULL,
  amount           DECIMAL(12,2) NOT NULL,
  transaction_date DATE          NOT NULL,
  description      VARCHAR(255)  NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_transactions_amount CHECK (amount > 0),
  CONSTRAINT fk_transactions_account
    FOREIGN KEY (account_id) REFERENCES accounts (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_transactions_category
    FOREIGN KEY (category_id) REFERENCES categories (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  KEY idx_transactions_date (transaction_date),
  KEY idx_transactions_account_date (account_id, transaction_date),
  KEY idx_transactions_category (category_id),
  KEY idx_transactions_type_date (type, transaction_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- 6.5 Tabla: transfers
-- Transferencias entre cuentas propias.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transfers (
  id                    INT           NOT NULL AUTO_INCREMENT,
  origin_account_id     INT           NOT NULL,
  destination_account_id INT          NOT NULL,
  amount                DECIMAL(12,2) NOT NULL,
  transfer_date         DATE          NOT NULL,
  description           VARCHAR(255)  NULL,
  created_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_transfers_amount CHECK (amount > 0),
  CONSTRAINT chk_transfers_distinct_accounts
    CHECK (origin_account_id <> destination_account_id),
  CONSTRAINT fk_transfers_origin
    FOREIGN KEY (origin_account_id) REFERENCES accounts (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_transfers_destination
    FOREIGN KEY (destination_account_id) REFERENCES accounts (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  KEY idx_transfers_date (transfer_date),
  KEY idx_transfers_origin_date (origin_account_id, transfer_date),
  KEY idx_transfers_destination_date (destination_account_id, transfer_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- Tabla opcional de auditoría (la especificación la permite).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id              INT           NOT NULL AUTO_INCREMENT,
  entity          VARCHAR(50)   NOT NULL,
  entity_id       INT           NOT NULL,
  action          ENUM('create','update','delete') NOT NULL,
  details         JSON          NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_entity (entity, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------------------------
-- Categorías iniciales sugeridas
-- ------------------------------------------------------------
INSERT INTO categories (name, type) VALUES
  ('Trabajo', 'income'),
  ('Barbería', 'income'),
  ('Ventas', 'income'),
  ('Servicios', 'income'),
  ('Transferencias recibidas de terceros', 'income'),
  ('Otros ingresos', 'income'),
  ('Alimentación', 'expense'),
  ('Transporte', 'expense'),
  ('Vivienda', 'expense'),
  ('Servicios básicos', 'expense'),
  ('Educación', 'expense'),
  ('Salud', 'expense'),
  ('Entretenimiento', 'expense'),
  ('Compras personales', 'expense'),
  ('Barbería', 'expense'),
  ('Otros gastos', 'expense');

-- ------------------------------------------------------------
-- Consulta de saldo actual por cuenta.
-- Fórmula:
-- Saldo inicial + Ingresos - Gastos
-- + Transferencias recibidas - Transferencias enviadas.
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW v_account_balances AS
SELECT
  a.id AS account_id,
  a.name,
  a.account_type,
  a.active,
  a.initial_balance,
  COALESCE(t.income_total, 0.00)  AS income_total,
  COALESCE(t.expense_total, 0.00) AS expense_total,
  COALESCE(tr.received_total, 0.00) AS received_total,
  COALESCE(tr.sent_total, 0.00)     AS sent_total,
  ROUND(
    a.initial_balance
    + COALESCE(t.income_total, 0.00)
    - COALESCE(t.expense_total, 0.00)
    + COALESCE(tr.received_total, 0.00)
    - COALESCE(tr.sent_total, 0.00), 2
  ) AS current_balance
FROM accounts a
LEFT JOIN (
  SELECT
    account_id,
    SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS income_total,
    SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS expense_total
  FROM transactions
  GROUP BY account_id
) t ON t.account_id = a.id
LEFT JOIN (
  SELECT
    account_id,
    SUM(received) AS received_total,
    SUM(sent)     AS sent_total
  FROM (
    SELECT destination_account_id AS account_id, amount AS received, 0 AS sent FROM transfers
    UNION ALL
    SELECT origin_account_id AS account_id, 0 AS received, amount AS sent FROM transfers
  ) x
  GROUP BY account_id
) tr ON tr.account_id = a.id;
