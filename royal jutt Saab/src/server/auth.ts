import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../shared/types.ts';
import {
  db,
  getUserById,
  normalizeRole,
  type DbUserRow,
} from './db.ts';

const DEFAULT_OWNER_EMAIL = 'saabj7791@gmail.com';
export const VERIFIED_OWNER_EMAIL = DEFAULT_OWNER_EMAIL;

export function isVerifiedOwnerEmail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  return email.trim().toLowerCase() === DEFAULT_OWNER_EMAIL;
}

export function isFirstRegisteredUser(_userId: string): boolean {
  return false;
}

export function isOwnerUser(user: DbUserRow): boolean {
  if (!user) return false;
  return isVerifiedOwnerEmail(user.email);
}

export function canUserManageGifts(user: DbUserRow): boolean {
  return isOwnerUser(user);
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export const SESSION_COOKIE_NAME = 'rj_session';
// 365 days persistent one-time login (auto-renewed on activity)
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 365;
const RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 30; // renew if < 335 days remaining
const PBKDF2_ITERATIONS = 100_000;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Portable PBKDF2-SHA256 hash format (`pbkdf2:100000:saltHex:hashHex`) so user
 * accounts work identically across Node.js and Cloudflare Pages Functions (Web Crypto).
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256').toString('hex');
  return `pbkdf2:${PBKDF2_ITERATIONS}:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const keyHex = parts[3];
    if (!Number.isFinite(iterations) || iterations < 1000 || !salt || !keyHex) return false;
    try {
      const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
      const keyBuf = Buffer.from(keyHex, 'hex');
      if (derived.length !== keyBuf.length) return false;
      return crypto.timingSafeEqual(derived, keyBuf);
    } catch {
      return false;
    }
  }

  // Legacy scrypt format (`salt:scrypt64Hex`)
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export interface TokenPayload {
  uid: string;
  iat: number;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const token = `rjs_${crypto.randomBytes(32).toString('base64url')}`;
  const tokenHash = hashToken(token);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const exp = now + TOKEN_TTL_MS;

  try {
    db.prepare(
      'INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at, last_used_at) VALUES (?, ?, ?, ?, ?)'
    ).run(tokenHash, userId, nowIso, exp, nowIso);
  } catch {
    const payload: TokenPayload = { uid: userId, iat: now, exp };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  return token;
}

export function revokeSessionToken(token: string | null | undefined): void {
  if (!token || typeof token !== 'string') return;
  try {
    db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(hashToken(token));
  } catch {
    // ignore cleanup failure
  }
}

export function revokeAllUserSessions(userId: string): void {
  if (!userId) return;
  try {
    db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);
  } catch {
    // ignore cleanup failure
  }
}

export function verifySessionToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;

  if (token.startsWith('rjs_')) {
    try {
      const tokenHash = hashToken(token);
      const row = db
        .prepare('SELECT user_id, created_at, expires_at FROM user_sessions WHERE token_hash = ?')
        .get(tokenHash) as { user_id: string; created_at: string; expires_at: number } | undefined;
      if (!row) return null;
      const now = Date.now();
      if (row.expires_at < now) {
        db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
        return null;
      }
      let exp = row.expires_at;
      if (exp - now < TOKEN_TTL_MS - RENEW_THRESHOLD_MS) {
        exp = now + TOKEN_TTL_MS;
        db.prepare('UPDATE user_sessions SET expires_at = ?, last_used_at = ? WHERE token_hash = ?').run(
          exp,
          new Date(now).toISOString(),
          tokenHash
        );
      }
      return {
        uid: row.user_id,
        iat: Date.parse(row.created_at) || now,
        exp,
      };
    } catch {
      return null;
    }
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function setSessionCookie(res: Response, token: string, req: Request) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, req: Request) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export interface AuthenticatedRequest extends Request {
  authUser?: DbUserRow;
  authToken?: string;
}

export function extractTokenFromRequest(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function passesOriginCheck(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'RoyalJutt') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      return originUrl.host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function resolveUserFromAuthToken(token: string): Promise<DbUserRow | null> {
  if (!token || typeof token !== 'string') return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = getUserById(payload.uid) || null;
  if (user && isOwnerUser(user) && normalizeRole(user.role) !== 'super_admin') {
    db.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").run(user.id);
    return getUserById(user.id) || { ...user, role: 'super_admin' };
  }
  return user;
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { token, viaCookie } = extractTokenFromRequest(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (viaCookie && !passesOriginCheck(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
    const user = await resolveUserFromAuthToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Session expired or invalid' });
    }
    if (user.is_banned) {
      return res.status(403).json({ error: 'This account is suspended.' });
    }
    req.authUser = user;
    req.authToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (user && isOwnerUser(user) && allowedRoles.includes('super_admin')) {
      if (normalizeRole(user.role) !== 'super_admin') {
        db.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").run(user.id);
        user.role = 'super_admin';
      }
      return next();
    }
    const role = (user?.role || 'user') as UserRole;
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action.' });
    }
    next();
  };
}

export function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = req.authUser;
  if (!user || !isOwnerUser(user)) {
    return res.status(403).json({ error: 'Only the verified Royal Jutt Owner can perform this action.' });
  }
  next();
}

export function requireGiftManager(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = req.authUser;
  if (!user || !canUserManageGifts(user)) {
    return res.status(403).json({ error: 'Only the Owner or authorized gift admins can manage gifts.' });
  }
  next();
}
