import { all, get, run } from './db.js';
import { hashToken, hashPassword, newSessionToken, parseCookies, publicUser, verifyPassword } from './security.js';

export const SESSION_COOKIE = 'fox_session';
const SESSION_DAYS = 30;
const loginAttempts = new Map();

export function setSessionCookie(req, res, token, maxAgeSeconds = SESSION_DAYS * 86400) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req, res) {
  setSessionCookie(req, res, '', 0);
}

export function createSession(req, res, userId) {
  const token = newSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400 * 1000);
  run('DELETE FROM sessions WHERE expires_at < ?', [now.toISOString()]);
  run(
    'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [userId, hashToken(token), expires.toISOString(), now.toISOString()],
  );
  setSessionCookie(req, res, token);
}

export function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
  clearSessionCookie(req, res);
}

export function optionalAuth(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) {
    const row = get(
      `SELECT s.id AS session_id, s.expires_at, u.id, u.username, u.email, u.display_name, u.role, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
      [hashToken(token)],
    );
    if (row && row.expires_at > new Date().toISOString()) {
      req.user = publicUser(row);
      req.sessionId = row.session_id;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign in to use your library' });
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Administrator sign-in required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator permission required' });
  return next();
}

export function sameOriginGuard(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const originHost = new URL(origin).host;
    const requestHost = req.headers.host;
    if (originHost !== requestHost) {
      return res.status(403).json({ error: 'Cross-origin request blocked' });
    }
  } catch {
    return res.status(403).json({ error: 'Invalid request origin' });
  }
  return next();
}

export function rateLimit(identifier, limit = 10, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = loginAttempts.get(identifier);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(identifier, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  if (loginAttempts.size > 5000) {
    for (const [key, value] of loginAttempts) if (value.resetAt < now) loginAttempts.delete(key);
  }
  return entry.count <= limit;
}

export function clearRateLimit(identifier) {
  loginAttempts.delete(identifier);
}

export function registerUser({ username, email, password, displayName }) {
  const uname = String(username || '').trim();
  const mail = String(email || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(uname)) {
    return { error: 'Username must be 3-24 characters using letters, numbers, dot, dash or underscore' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) || mail.length > 120) {
    return { error: 'Enter a valid email address' };
  }
  if (pass.length < 8 || pass.length > 128) {
    return { error: 'Password must be 8-128 characters' };
  }
  if (get('SELECT id FROM users WHERE username = ? OR email = ?', [uname, mail])) {
    return { error: 'An account with that username or email already exists' };
  }
  const { hash, salt } = hashPassword(pass);
  // Public registration always creates a normal user. Administrators are provisioned
  // only through ADMIN_USERNAME / ADMIN_PASSWORD configured by the operator.
  const now = new Date().toISOString();
  const result = run(
    'INSERT INTO users (username, email, display_name, password_hash, password_salt, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [uname, mail, String(displayName || uname).trim().slice(0, 60) || uname, hash, salt, 'user', now],
  );
  const row = get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
  return { user: publicUser(row) };
}

export function loginUser({ identifier, password }) {
  const ident = String(identifier || '').trim();
  const pass = String(password || '');
  if (!ident || !pass) return { error: 'Enter your username or email and password' };
  const row = get('SELECT * FROM users WHERE username = ? OR email = ?', [ident, ident.toLowerCase()]);
  if (!row || !verifyPassword(pass, row.password_hash, row.password_salt)) {
    return { error: 'Invalid username or password' };
  }
  return { user: publicUser(row) };
}

export function ensureUploadDirSafe() {
  return all('SELECT 1');
}
