import {
  errorResponse,
  type PagesEnv,
} from './cfTypes.ts';
import type { UserRole } from '../../src/shared/types.ts';

export const SESSION_COOKIE_NAME = 'rj_session';
export const SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 100_000;

export interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  email: string;
  password_hash: string;
  avatar_url: string;
  bio: string;
  role: UserRole;
  vip_tier: string;
  coins: number;
  exchange_coins: number;
  diamonds?: number;
  host_earnings_coins?: number;
  xp: number;
  game_xp: number;
  chat_xp?: number;
  wins: number;
  gifts_sent_value: number;
  gifts_received_value: number;
  agency_id: string | null;
  bd_id: string | null;
  permissions_json: string | null;
  decorations_json: string | null;
  dm_privacy: string | null;
  is_banned: number;
  age_verified_at: string | null;
  last_daily_bonus_at: string | null;
  created_at: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const ab = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(ab);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${saltHex}:${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !password) return false;
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const saltHex = parts[2];
    const hashHex = parts[3];
    if (!Number.isFinite(iterations) || !saltHex || !hashHex) return false;
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(saltHex),
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return timingSafeEqualStr(bytesToHex(new Uint8Array(derived)), hashHex);
  }
  return false;
}

export function randomToken(prefix = 'rjs_', byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return `${prefix}${bytesToHex(bytes)}`;
}

export async function createUserSession(
  env: PagesEnv,
  userId: string
): Promise<{ token: string; expiresAt: number }> {
  const token = randomToken('rjs_', 32);
  const tokenHash = await sha256Hex(token);
  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;

  await env.DB.prepare(
    `INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at, last_used_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(tokenHash, userId, nowIso, expiresAt, nowIso)
    .run();

  return { token, expiresAt };
}

export function extractAuthToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === SESSION_COOKIE_NAME && val) {
      return decodeURIComponent(val);
    }
  }
  return null;
}

export function buildSessionCookie(request: Request, token: string): string {
  const url = new URL(request.url);
  const isHttps = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(request: Request): string {
  const url = new URL(request.url);
  const isHttps = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export async function resolveAuthUser(request: Request, env: PagesEnv): Promise<DbUserRow | null> {
  const token = extractAuthToken(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const session = await env.DB.prepare(
    'SELECT user_id, expires_at FROM user_sessions WHERE token_hash = ?'
  )
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: number | string }>();

  if (!session) return null;
  const expiresMs =
    typeof session.expires_at === 'number'
      ? session.expires_at
      : /^\d+$/.test(String(session.expires_at))
        ? Number(session.expires_at)
        : Date.parse(String(session.expires_at));
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await env.DB.prepare('DELETE FROM user_sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(session.user_id)
    .first<DbUserRow>();
  if (!user || user.is_banned) return null;

  const renewedExpiresMs = Date.now() + SESSION_TTL_SECONDS * 1000;
  await env.DB.prepare(
    'UPDATE user_sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?'
  )
    .bind(new Date().toISOString(), renewedExpiresMs, tokenHash)
    .run();

  const isStrictOwner = isOwnerUser(user, env);
  if (isStrictOwner && user.role !== 'super_admin') {
    await env.DB.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").bind(user.id).run();
    user.role = 'super_admin';
  } else if (!isStrictOwner && user.role === 'super_admin') {
    await env.DB.prepare("UPDATE users SET role = 'user' WHERE id = ?").bind(user.id).run();
    user.role = 'user';
  }

  return user;
}

export const STRICT_OWNER_EMAIL = 'saabj7791@gmail.com';

export async function isFirstRegisteredUserD1(_env: PagesEnv, _userId: string): Promise<boolean> {
  return false;
}

export async function requireAuth(
  request: Request,
  env: PagesEnv
): Promise<{ user: DbUserRow } | { response: Response }> {
  const user = await resolveAuthUser(request, env);
  if (!user) {
    return { response: errorResponse('Authentication required. Please sign in.', 401) };
  }
  return { user };
}

export function isOwnerUser(user: DbUserRow, _env: PagesEnv): boolean {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  return cleanEmail === STRICT_OWNER_EMAIL;
}

export function isSafeApiOrigin(request: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  if (request.headers.get('x-requested-with') === 'RoyalJutt') return true;
  if (request.headers.get('authorization')?.toLowerCase().startsWith('bearer ')) return true;
  if (!origin) return true;
  return false;
}
