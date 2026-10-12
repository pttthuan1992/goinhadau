import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';

const deriveKey = promisify(scrypt);
const invalidCredentials = 'Sai tên đăng nhập hoặc mật khẩu';
export const sessionHash = (token) => createHash('sha256').update(token).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, hex] = stored.split(':');
  if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hex)) {
    throw new Error('Invalid stored password hash');
  }
  const key = await deriveKey(password, salt, 64);
  return timingSafeEqual(key, Buffer.from(hex, 'hex'));
}

export function requireAuthentication(database) {
  // ponytail: per-instance cache, up to 30s logout delay elsewhere; use shared invalidation if immediate revocation is needed.
  const sessions = new Map();
  let generation = 0;
  const authenticate = async (request, response, next) => {
    response.set('Cache-Control', 'no-store');
    const match = /^Bearer ([a-f0-9]{64})$/.exec(request.get('Authorization') || '');
    if (!match) return response.status(401).json({ error: 'Vui lòng đăng nhập.' });
    const tokenHash = sessionHash(match[1]);
    const now = Date.now();
    const cached = sessions.get(tokenHash);
    let user = cached?.expiresAt > now ? cached.user : undefined;
    if (!user) {
      sessions.delete(tokenHash);
      const lookupGeneration = generation;
      const [rows] = await database.execute(
        'SELECT u.id, u.nickname FROM login_sessions s JOIN login_users u ON u.id = s.user_id WHERE s.token_hash = ?',
        [tokenHash],
      );
      if (!rows.length) return response.status(401).json({ error: 'Vui lòng đăng nhập.' });
      user = rows[0];
      if (lookupGeneration === generation) {
        if (sessions.size >= 1000) sessions.delete(sessions.keys().next().value);
        sessions.set(tokenHash, { user, expiresAt: now + 30_000 });
      }
    }
    request.user = user;
    request.tokenHash = tokenHash;
    next();
  };
  authenticate.invalidateSession = (tokenHash) => {
    sessions.delete(tokenHash);
    // Do not let a lookup started before logout repopulate the cache.
    generation++;
  };
  return authenticate;
}

export function createAuthRoutes(database, authenticate = requireAuthentication(database)) {
  const router = Router();
  // ponytail: per-process IP throttling; use a shared limiter for multiple API instances.
  const attempts = new Map();
  const dummyHash = '0123456789abcdef0123456789abcdef:04c8d7abab47f81a900a4100eaaba96b90ad0a2e7b4d66d047c3b3fc6db1c66bcc80dcace495693881c9fc6c7f6482124be873eb38a3f2815541ce51026bc49f';
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/login', async (request, response) => {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    const limit = attempts.get(request.ip) || { count: 0, until: now + 15 * 60 * 1000 };
    if (limit.count >= 20) {
      response.set('Retry-After', String(Math.ceil((limit.until - now) / 1000)));
      return response.status(429).json({ error: 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.' });
    }
    limit.count++;
    attempts.set(request.ip, limit);
    const { username, password } = request.body || {};
    if (typeof username !== 'string' || !/^\d{10}$/.test(username) ||
        typeof password !== 'string' || !password || password.length > 256) {
      return response.status(401).json({ error: invalidCredentials });
    }
    const [rows] = await database.execute(
      'SELECT id, nickname, password_hash FROM login_users WHERE username = ?', [username],
    );
    const valid = await verifyPassword(password, rows[0]?.password_hash || await dummyHash);
    if (!rows.length || !valid) return response.status(401).json({ error: invalidCredentials });
    const token = randomBytes(32).toString('hex');
    await database.execute('INSERT INTO login_sessions (token_hash, user_id) VALUES (?, ?)', [sessionHash(token), rows[0].id]);
    attempts.delete(request.ip);
    response.json({ token, user: { id: rows[0].id, nickname: rows[0].nickname } });
  });
  router.use(authenticate);
  router.get('/session', (request, response) => response.json({ user: request.user }));
  router.post('/logout', async (request, response) => {
    await database.execute('DELETE FROM login_sessions WHERE token_hash = ?', [request.tokenHash]);
    authenticate.invalidateSession(request.tokenHash);
    response.json({ logged_out: true });
  });
  return router;
}
