import crypto from 'node:crypto';
import path from 'node:path';
import type { UserRole } from '../src/shared/types.ts';

const SCRYPT_KEYLEN = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt:${SCRYPT_N}:${SCRYPT_R}:${SCRYPT_P}:${salt}:${derived.toString('hex')}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!plain || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(plain, salt, expected.length, { N: n, r, p });
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function normalizeNameKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function maskEmpCode(empCode: string): string {
  if (!empCode) return '—';
  if (empCode.length <= 3) return '***';
  return `${'*'.repeat(Math.max(2, empCode.length - 3))}${empCode.slice(-3)}`;
}

// --- In-memory Session Token Store (Bearer tokens) ---
export interface SessionRecord {
  token: string;
  userId: string;
  role: UserRole;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const sessions = new Map<string, SessionRecord>();

export function createSession(userId: string, role: UserRole): SessionRecord {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const record: SessionRecord = {
    token,
    userId,
    role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, record);
  return record;
}

export function getSession(token: string | undefined | null): SessionRecord | null {
  if (!token) return null;
  const record = sessions.get(token);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return record;
}

export function revokeSession(token: string | undefined | null): void {
  if (!token) return;
  sessions.delete(token);
}

export function revokeUserSessions(userId: string): void {
  for (const [token, rec] of sessions.entries()) {
    if (rec.userId === userId) {
      sessions.delete(token);
    }
  }
}

// Periodic cleanup of expired sessions
setInterval(() => {
  const now = Date.now();
  for (const [token, rec] of sessions.entries()) {
    if (now > rec.expiresAt) sessions.delete(token);
  }
}, 1000 * 60 * 15).unref();

// --- Account Lockout Manager (5 failures -> 5-minute lock) ---
interface LockEntry {
  count: number;
  lockedUntil: number;
  lastAttempt: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000;
const attemptMap = new Map<string, LockEntry>();

export function checkLockout(key: string): { locked: boolean; remainingSec: number; attempts: number } {
  const entry = attemptMap.get(key);
  if (!entry) return { locked: false, remainingSec: 0, attempts: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      remainingSec: Math.ceil((entry.lockedUntil - now) / 1000),
      attempts: entry.count,
    };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    attemptMap.delete(key);
    return { locked: false, remainingSec: 0, attempts: 0 };
  }
  return { locked: false, remainingSec: 0, attempts: entry.count };
}

export function recordLoginFailure(key: string): { locked: boolean; remainingSec: number; remainingAttempts: number } {
  const now = Date.now();
  const prev = attemptMap.get(key);
  const count = prev && now - prev.lastAttempt < LOCK_DURATION_MS * 2 ? prev.count + 1 : 1;
  if (count >= MAX_FAILED_ATTEMPTS) {
    attemptMap.set(key, {
      count,
      lockedUntil: now + LOCK_DURATION_MS,
      lastAttempt: now,
    });
    return { locked: true, remainingSec: Math.ceil(LOCK_DURATION_MS / 1000), remainingAttempts: 0 };
  }
  attemptMap.set(key, { count, lockedUntil: 0, lastAttempt: now });
  return { locked: false, remainingSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS - count };
}

export function clearLoginFailures(key: string): void {
  attemptMap.delete(key);
}

// --- Safe Path Resolution ---
export function resolveSafeFile(baseDir: string, filename: string): string | null {
  if (!filename || typeof filename !== 'string') return null;
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, filename);
  if (!resolved.startsWith(resolvedBase + path.sep)) return null;
  return resolved;
}

// --- Safe Data URL validation for canvas signature ---
export function sanitizeSignatureDataUrl(input: unknown): string | null {
  if (typeof input !== 'string' || !input) return null;
  if (!input.startsWith('data:image/png;base64,')) return null;
  if (input.length > 200_000) return null;
  const base64Part = input.slice('data:image/png;base64,'.length);
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Part)) return null;
  return input;
}
