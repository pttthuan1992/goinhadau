import { createDatabase, initializeDatabase } from './database.js';
import { hashPassword } from './auth.js';

const password = process.env.SPA_INITIAL_PASSWORD;
if (!password || password.length < 12 || password.length > 256) {
  throw new Error('Set SPA_INITIAL_PASSWORD to a password of 12–256 characters.');
}
const accounts = JSON.parse(process.env.SPA_INITIAL_ACCOUNTS || 'null');
if (!Array.isArray(accounts) || accounts.length !== 3 || accounts.some((account) =>
  !account || !/^\d{10}$/.test(account.username) ||
  typeof account.nickname !== 'string' || !account.nickname.trim() || account.nickname.length > 255)) {
  throw new Error('Set SPA_INITIAL_ACCOUNTS to three {username, nickname} entries.');
}
const database = createDatabase();
try {
  await initializeDatabase(database);
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    for (const account of accounts) {
      await connection.execute(
        'INSERT INTO login_users (username, nickname, password_hash) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE username = VALUES(username)',
        [account.username, account.nickname, await hashPassword(password)],
      );
    }
    await connection.commit();
    console.log('Login accounts initialized; existing passwords preserved.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
} finally {
  await database.end();
}
