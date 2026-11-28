import mysql from 'mysql2/promise';

export function createDatabase() {
  for (const name of ['MYSQL_HOST', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD']) {
    if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);
  }

  return mysql.createPool({
    host: process.env.MYSQL_HOST,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    connectionLimit: 5,
    connectTimeout: 5000,
  });
}

export async function initializeBookingRequests(database) {
  await database.execute(`
    CREATE TABLE IF NOT EXISTS booking_requests (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
      name VARCHAR(255) NOT NULL,
      phone VARCHAR(32) NOT NULL,
      created_at DATETIME NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      INDEX booking_requests_unread (is_read, id),
      CHECK (CHAR_LENGTH(TRIM(name)) > 0),
      CHECK (is_read IN (0, 1))
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);
}

export async function initializeDatabase(database) {
  await initializeBookingRequests(database);
  await database.execute(`
    CREATE TABLE IF NOT EXISTS login_users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(10) NOT NULL UNIQUE,
      nickname VARCHAR(255) NOT NULL,
      password_hash VARCHAR(161) NOT NULL
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);
  await database.execute(`
    CREATE TABLE IF NOT EXISTS login_sessions (
      token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      FOREIGN KEY (user_id) REFERENCES login_users(id) ON DELETE CASCADE
    )
  `);
  await database.execute(`
    CREATE TABLE IF NOT EXISTS customers (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      phone VARCHAR(32) NOT NULL DEFAULT '',
      birth_date DATE NULL,
      registration_date DATETIME NULL,
      CHECK (CHAR_LENGTH(TRIM(name)) > 0)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);

  const [registrationColumns] = await database.execute(
    "SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'registration_date'",
  );
  if (registrationColumns[0]?.DATA_TYPE === 'date') {
    await database.execute('ALTER TABLE customers MODIFY COLUMN registration_date DATETIME NULL');
  }

  await database.execute(`
    CREATE TABLE IF NOT EXISTS employees (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      phone VARCHAR(32) NOT NULL DEFAULT '',
      birth_date DATE NULL,
      start_date DATE NULL,
      CHECK (CHAR_LENGTH(TRIM(name)) > 0)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);

  await database.execute(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      category VARCHAR(32) NOT NULL DEFAULT 'Chi phí tiệm',
      employee_id INT UNSIGNED NULL,
      employee_name VARCHAR(255) NULL,
      amount DECIMAL(16, 0) NOT NULL,
      expense_date DATE NOT NULL,
      INDEX expenses_date (expense_date, id),
      CONSTRAINT expenses_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CHECK (CHAR_LENGTH(TRIM(name)) > 0),
      CHECK (category IN ('Chi phí tiệm', 'Trả tip nhân viên', 'khác')),
      CHECK (amount BETWEEN 0 AND 9007199254740991)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);
  const [expenseColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expenses' AND COLUMN_NAME IN ('employee_id', 'employee_name')",
  );
  if (!expenseColumns.some((column) => column.COLUMN_NAME === 'employee_id')) {
    await database.execute('ALTER TABLE expenses ADD COLUMN employee_id INT UNSIGNED NULL AFTER category');
  }
  if (!expenseColumns.some((column) => column.COLUMN_NAME === 'employee_name')) {
    await database.execute('ALTER TABLE expenses ADD COLUMN employee_name VARCHAR(255) NULL AFTER employee_id');
  }
  const [expenseConstraints] = await database.execute(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expenses' AND CONSTRAINT_NAME = 'expenses_employee'",
  );
  if (!expenseConstraints.length) {
    await database.execute('ALTER TABLE expenses ADD CONSTRAINT expenses_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL');
  }

  for (const table of ['customers', 'employees']) {
    const [columns] = await database.execute(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'birth_date'",
      [table],
    );
    if (!columns.length) await database.execute(`ALTER TABLE ${table} ADD COLUMN birth_date DATE NULL AFTER phone`);
  }
  const [birthYearColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'birth_year'",
  );
  if (birthYearColumns.length) {
    await database.execute(`
      UPDATE employees
      SET birth_date = COALESCE(birth_date, STR_TO_DATE(CONCAT(birth_year, '-01-01'), '%Y-%m-%d')),
        birth_year = NULL
      WHERE birth_year IS NOT NULL
    `);
  }

  await database.execute(`
    CREATE TABLE IF NOT EXISTS service_packages (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      price DECIMAL(12, 0) NOT NULL,
      notes VARCHAR(2000) NOT NULL DEFAULT '',
      CHECK (CHAR_LENGTH(TRIM(name)) > 0),
      CHECK (price >= 0)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);

  const [discountColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_packages' AND COLUMN_NAME = 'employee_discount'",
  );
  if (!discountColumns.length) {
    await database.execute(`
      ALTER TABLE service_packages
      ADD COLUMN employee_discount DECIMAL(5, 2) NOT NULL DEFAULT 0 AFTER price,
      ADD CONSTRAINT service_packages_employee_discount_range CHECK (employee_discount BETWEEN 0 AND 100)
    `);
  }

  const [integerConstraints] = await database.execute(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_packages' AND CONSTRAINT_NAME = 'service_packages_employee_discount_integer'",
  );
  if (!integerConstraints.length) {
    await database.execute(`
      ALTER TABLE service_packages
      ADD CONSTRAINT service_packages_employee_discount_integer CHECK (employee_discount = FLOOR(employee_discount))
    `);
  }

  await database.execute(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      request_id CHAR(36) NOT NULL UNIQUE,
      invoice_date DATETIME NOT NULL,
      customer_id INT UNSIGNED NULL,
      customer_name VARCHAR(255) NOT NULL,
      employee_id INT UNSIGNED NULL,
      employee_name VARCHAR(255) NOT NULL,
      total_amount DECIMAL(16, 0) NOT NULL,
      employee_discount_amount DECIMAL(16, 0) NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      CHECK (total_amount BETWEEN 0 AND 9007199254740991),
      CHECK (employee_discount_amount BETWEEN 0 AND total_amount)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);
  const [invoiceDateColumns] = await database.execute(
    "SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'invoice_date'",
  );
  if (invoiceDateColumns[0]?.DATA_TYPE === 'date') {
    await database.execute('ALTER TABLE invoices MODIFY COLUMN invoice_date DATETIME NOT NULL');
  }
  const [tipColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'tip'",
  );
  if (!tipColumns.length) {
    await database.execute(`
      ALTER TABLE invoices
      ADD COLUMN tip DECIMAL(16, 0) NOT NULL DEFAULT 0,
      ADD CONSTRAINT invoices_tip_range CHECK (tip BETWEEN 0 AND 9007199254740991)
    `);
  }
  const [receivedColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'total_received'",
  );
  if (!receivedColumns.length) {
    const [unsafe] = await database.execute('SELECT COUNT(*) AS count FROM invoices WHERE total_amount + tip > 9007199254740991');
    if (Number(unsafe[0].count) > 0) throw new Error('Cannot migrate invoice Tổng Thu: existing amount plus Tip exceeds the exact monetary range.');
    await database.execute('ALTER TABLE invoices ADD COLUMN total_received DECIMAL(16, 0) NULL');
  }
  await database.execute('UPDATE invoices SET total_received = total_amount + tip WHERE total_received IS NULL');
  const [receivedConstraints] = await database.execute(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND CONSTRAINT_NAME = 'invoices_received_balance'",
  );
  if (!receivedConstraints.length) {
    await database.execute(`
      ALTER TABLE invoices
      MODIFY COLUMN total_received DECIMAL(16, 0) NOT NULL,
      ADD CONSTRAINT invoices_received_range CHECK (total_received BETWEEN 0 AND 9007199254740991),
      ADD CONSTRAINT invoices_received_balance CHECK (total_received = total_amount + tip)
    `);
  }
  const [oldCommissionConstraints] = await database.execute(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND CONSTRAINT_NAME = 'invoices_commission_with_tip_range'",
  );
  if (oldCommissionConstraints.length) {
    await database.execute('ALTER TABLE invoices DROP CHECK invoices_commission_with_tip_range');
  }
  const [cancelledColumns] = await database.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'cancelled_at'",
  );
  if (!cancelledColumns.length) await database.execute('ALTER TABLE invoices ADD COLUMN cancelled_at DATETIME NULL');
  await database.execute(`
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      invoice_id INT UNSIGNED NOT NULL,
      line_number INT UNSIGNED NOT NULL,
      product_id INT UNSIGNED NULL,
      product_name VARCHAR(255) NOT NULL,
      price DECIMAL(12, 0) NOT NULL,
      quantity BIGINT UNSIGNED NOT NULL,
      amount DECIMAL(16, 0) NOT NULL,
      employee_discount TINYINT UNSIGNED NOT NULL,
      employee_discount_amount DECIMAL(16, 0) NOT NULL,
      UNIQUE (invoice_id, line_number),
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES service_packages(id) ON DELETE SET NULL,
      CHECK (price >= 0),
      CHECK (quantity BETWEEN 1 AND 9007199254740991),
      CHECK (amount BETWEEN 0 AND 9007199254740991),
      CHECK (employee_discount BETWEEN 0 AND 100),
      CHECK (employee_discount_amount BETWEEN 0 AND amount)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
  `);
}
