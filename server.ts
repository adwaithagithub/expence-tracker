import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  computeGroupLedger,
  formatINRFromPaise,
  formatShortTime,
  splitEquallyPaise,
} from './src/lib/ledgerMath.ts';
import type {
  AuditLogEntry,
  AuthUser,
  CacheMeta,
  ExpenseRecord,
  GroupBalancesResponse,
  GroupInfo,
  IdempotencyLogEntry,
  MemberName,
  MemberSplit,
  PersonalExpenseCategory,
  PersonalExpenseRecord,
  PersonalExpensesResponse,
  SettlementRecord,
  SplitMode,
} from './src/types/ledger.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral fallback avoids committing secrets; configure SETTLEFLOW_SESSION_SECRET in production Secrets.
const SESSION_SECRET =
  process.env.SETTLEFLOW_SESSION_SECRET && process.env.SETTLEFLOW_SESSION_SECRET.length >= 16
    ? process.env.SETTLEFLOW_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const REFRESH_COOKIE_NAME = 'settleflow_rt';
const DEFAULT_GROUP_ID = 'group-101';
const CACHE_TTL_MS = 5 * 60 * 1000;
const PERSONAL_CATEGORIES: PersonalExpenseCategory[] = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Other',
];

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.resolve(DATA_DIR, 'settleflow-db.json');
if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database file path resolution');
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredIdempotencyEntry extends IdempotencyLogEntry {
  statusCode: number;
  responseBody: unknown;
}

interface LedgerDatabase {
  users: StoredUser[];
  groups: GroupInfo[];
  expenses: ExpenseRecord[];
  settlements: SettlementRecord[];
  auditLogs: AuditLogEntry[];
  personalExpenses: PersonalExpenseRecord[];
  idempotencyRecords: Record<string, StoredIdempotencyEntry>;
  revokedRefreshTokenIds: string[];
}

interface CacheEntry {
  value: Omit<GroupBalancesResponse, 'cache'>;
  cachedAtMs: number;
  updatedAtIso: string;
}

interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  typ: 'access';
  jti: string;
  iat: number;
  exp: number;
}

interface RefreshTokenPayload {
  sub: string;
  email: string;
  typ: 'refresh';
  jti: string;
  iat: number;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

const DEFAULT_MEMBERS: MemberName[] = ['You', 'Rahul', 'Priya'];

function cacheKeyForGroup(groupId: string): string {
  const short = groupId.replace(/^group-/, '');
  return `group:${short}:balances`;
}

function createSeedDatabase(): LedgerDatabase {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const equalSplits = splitEquallyPaise(60000, DEFAULT_MEMBERS);

  return {
    users: [],
    groups: [
      {
        id: DEFAULT_GROUP_ID,
        name: 'Flatmates',
        members: [...DEFAULT_MEMBERS],
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        groupId: DEFAULT_GROUP_ID,
        title: 'Dinner',
        paidBy: 'You',
        amountPaise: 60000,
        splitMode: 'equal',
        splits: structuredClone(equalSplits),
        time: '9:30 PM',
        createdAt: now.toISOString(),
        idempotencyKey: 'req-41c2d8',
      },
      {
        id: 'exp-2',
        groupId: DEFAULT_GROUP_ID,
        title: 'Groceries',
        paidBy: 'Rahul',
        amountPaise: 60000,
        splitMode: 'equal',
        splits: structuredClone(equalSplits),
        time: 'Yesterday',
        createdAt: yesterday.toISOString(),
        idempotencyKey: 'req-19f8a2',
      },
    ],
    settlements: [],
    auditLogs: [
      {
        id: 'aud-1',
        groupId: DEFAULT_GROUP_ID,
        expenseId: 'exp-1',
        actor: 'You',
        action: "added 'Dinner' for ₹600",
        detail: 'Split 3 ways',
        time: '9:30 PM',
        createdAt: now.toISOString(),
        idempotencyKey: 'req-41c2d8',
      },
      {
        id: 'aud-2',
        groupId: DEFAULT_GROUP_ID,
        expenseId: 'exp-2',
        actor: 'Rahul',
        action: "added 'Groceries' for ₹600",
        detail: 'Split 3 ways',
        time: 'Yesterday',
        createdAt: yesterday.toISOString(),
        idempotencyKey: 'req-19f8a2',
      },
    ],
    personalExpenses: [],
    idempotencyRecords: {
      'req-41c2d8': {
        key: 'req-41c2d8',
        groupId: DEFAULT_GROUP_ID,
        action: 'expense',
        status: 'processed',
        duplicatesBlocked: 0,
        summary: 'Dinner · ₹600',
        createdAt: now.toISOString(),
        statusCode: 201,
        responseBody: { expenseId: 'exp-1', title: 'Dinner', amountPaise: 60000 },
      },
      'req-19f8a2': {
        key: 'req-19f8a2',
        groupId: DEFAULT_GROUP_ID,
        action: 'expense',
        status: 'processed',
        duplicatesBlocked: 0,
        summary: 'Groceries · ₹600',
        createdAt: yesterday.toISOString(),
        statusCode: 201,
        responseBody: { expenseId: 'exp-2', title: 'Groceries', amountPaise: 60000 },
      },
    },
    revokedRefreshTokenIds: [],
  };
}

function loadDatabase(): LedgerDatabase {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const seed = createSeedDatabase();
      persistDatabase(seed);
      return seed;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LedgerDatabase> & { group?: GroupInfo };
    if (!parsed || !Array.isArray(parsed.expenses) || !Array.isArray(parsed.auditLogs)) {
      const seed = createSeedDatabase();
      persistDatabase(seed);
      return seed;
    }

    // Backward-compatible migration from single `group` field to `groups[]` and `personalExpenses[]`
    let migrated = false;
    let groups: GroupInfo[];
    if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
      groups = parsed.groups;
    } else if (parsed.group && Array.isArray(parsed.group.members)) {
      groups = [parsed.group];
      migrated = true;
    } else {
      groups = [{ id: DEFAULT_GROUP_ID, name: 'Flatmates', members: [...DEFAULT_MEMBERS] }];
      migrated = true;
    }

    const personalExpenses = Array.isArray(parsed.personalExpenses) ? parsed.personalExpenses : [];
    if (!Array.isArray(parsed.personalExpenses)) migrated = true;

    const idempotencyRecords: Record<string, StoredIdempotencyEntry> =
      parsed.idempotencyRecords ?? {};
    for (const [k, v] of Object.entries(idempotencyRecords)) {
      if (!v.groupId) {
        idempotencyRecords[k] = { ...v, groupId: DEFAULT_GROUP_ID };
        migrated = true;
      }
    }

    const dbObj: LedgerDatabase = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      groups,
      expenses: parsed.expenses,
      settlements: Array.isArray(parsed.settlements) ? parsed.settlements : [],
      auditLogs: parsed.auditLogs,
      personalExpenses,
      idempotencyRecords,
      revokedRefreshTokenIds: Array.isArray(parsed.revokedRefreshTokenIds)
        ? parsed.revokedRefreshTokenIds
        : [],
    };

    if (migrated) persistDatabase(dbObj);
    return dbObj;
  } catch {
    const seed = createSeedDatabase();
    persistDatabase(seed);
    return seed;
  }
}

function persistDatabase(next: LedgerDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `settleflow-db.${process.pid}.${Date.now()}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temporary file path resolution');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let db: LedgerDatabase = loadDatabase();
const balanceCache = new Map<string, CacheEntry>();
const pendingIdempotency = new Map<
  string,
  Promise<{ statusCode: number; payload: Record<string, unknown> }>
>();

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_LOCK_MS = 60 * 1000;
const failedLoginAttempts = new Map<
  string,
  { count: number; firstAttemptMs: number; lockUntilMs: number }
>();

function getLoginAttemptKey(req: Request, email: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}:${email}`;
}

function getLockRemainingSeconds(key: string): number {
  const record = failedLoginAttempts.get(key);
  if (!record) return 0;
  const now = Date.now();
  if (record.lockUntilMs > now) {
    return Math.ceil((record.lockUntilMs - now) / 1000);
  }
  if (now - record.firstAttemptMs > LOGIN_WINDOW_MS) {
    failedLoginAttempts.delete(key);
  }
  return 0;
}

function recordFailedLogin(key: string): { locked: boolean; remainingAttempts: number; waitSeconds: number } {
  const now = Date.now();
  const prev = failedLoginAttempts.get(key);
  if (!prev || now - prev.firstAttemptMs > LOGIN_WINDOW_MS || (prev.lockUntilMs > 0 && prev.lockUntilMs <= now)) {
    failedLoginAttempts.set(key, { count: 1, firstAttemptMs: now, lockUntilMs: 0 });
    return { locked: false, remainingAttempts: MAX_FAILED_LOGIN_ATTEMPTS - 1, waitSeconds: 0 };
  }
  const nextCount = prev.count + 1;
  if (nextCount >= MAX_FAILED_LOGIN_ATTEMPTS) {
    const lockUntilMs = now + LOGIN_LOCK_MS;
    failedLoginAttempts.set(key, { count: nextCount, firstAttemptMs: prev.firstAttemptMs, lockUntilMs });
    return { locked: true, remainingAttempts: 0, waitSeconds: Math.ceil(LOGIN_LOCK_MS / 1000) };
  }
  failedLoginAttempts.set(key, { count: nextCount, firstAttemptMs: prev.firstAttemptMs, lockUntilMs: 0 });
  return { locked: false, remainingAttempts: MAX_FAILED_LOGIN_ATTEMPTS - nextCount, waitSeconds: 0 };
}

function invalidateBalanceCache(groupId?: string): void {
  if (groupId) {
    balanceCache.delete(groupId);
  } else {
    balanceCache.clear();
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signToken(payload: object): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

function verifyToken<T>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${header}.${body}`)
      .digest();
    const actualSig = Buffer.from(sig.replaceAll('-', '+').replaceAll('_', '/'), 'base64');
    if (actualSig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;
    const parsed = JSON.parse(base64UrlDecode(body)) as T & { exp?: number };
    if (typeof parsed.exp !== 'number' || parsed.exp * 1000 < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function issueAccessToken(user: StoredUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    typ: 'access',
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + ACCESS_TTL_SECONDS,
  };
  return signToken(payload);
}

function issueRefreshToken(user: StoredUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: RefreshTokenPayload = {
    sub: user.id,
    email: user.email,
    typ: 'refresh',
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + REFRESH_TTL_SECONDS,
  };
  return signToken(payload);
}

function setRefreshCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${REFRESH_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearRefreshCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function verifyCsrfForCookieRoute(req: Request): boolean {
  const customHeader = req.get('X-Requested-With');
  if (customHeader === 'SettleFlow') return true;
  const origin = req.get('Origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const hostHeader = req.get('X-Forwarded-Host') || req.get('Host') || '';
    const allowedHosts = hostHeader.split(',').map((h) => h.trim());
    return allowedHosts.includes(originHost);
  } catch {
    return false;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Authentication required', code: 'TOKEN_MISSING' });
    return;
  }
  const payload = verifyToken<AccessTokenPayload>(match[1]);
  if (!payload || payload.typ !== 'access') {
    res.status(401).json({ error: 'Access token expired or invalid', code: 'TOKEN_EXPIRED' });
    return;
  }
  req.authUser = {
    id: payload.sub,
    name: payload.name,
    email: payload.email,
    createdAt: '',
  };
  next();
}

function findGroupOrDefault(groupId: string | undefined): GroupInfo | undefined {
  if (!groupId) return db.groups[0];
  return (
    db.groups.find((g) => g.id === groupId) ??
    db.groups.find((g) => g.id === `group-${groupId}`)
  );
}

function buildBalancesSnapshot(group: GroupInfo): Omit<GroupBalancesResponse, 'cache'> {
  const groupExpenses = db.expenses.filter((e) => e.groupId === group.id);
  const groupSettlements = db.settlements.filter((s) => s.groupId === group.id);
  const groupAuditLogs = db.auditLogs.filter((l) => l.groupId === group.id);
  const ledger = computeGroupLedger(group.members, groupExpenses, groupSettlements, 'You');

  const idempotencyLogs = Object.values(db.idempotencyRecords)
    .filter((r) => (r.groupId ?? DEFAULT_GROUP_ID) === group.id)
    .map(({ key, groupId, action, status, duplicatesBlocked, summary, createdAt }) => ({
      key,
      groupId,
      action,
      status,
      duplicatesBlocked,
      summary,
      createdAt,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totalDuplicatesBlocked = idempotencyLogs.reduce((sum, r) => sum + r.duplicatesBlocked, 0);

  return {
    group,
    groups: db.groups,
    totalSpendPaise: ledger.totalSpendPaise,
    rawDebtEdgeCount: ledger.rawDebtEdgeCount,
    youSummary: ledger.youSummary,
    members: ledger.memberSummaries,
    simplifiedPayments: ledger.simplifiedPayments,
    expenses: groupExpenses,
    settlements: groupSettlements,
    auditLogs: groupAuditLogs,
    idempotencyLogs,
    totalDuplicatesBlocked,
  };
}

function getBalancesWithCache(group: GroupInfo): GroupBalancesResponse {
  const start = performance.now();
  const key = cacheKeyForGroup(group.id);
  const cached = balanceCache.get(group.id);
  if (cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const cacheMeta: CacheMeta = {
      key,
      status: 'HIT',
      latencyMs,
      ttlSeconds: Math.max(0, Math.round((CACHE_TTL_MS - (Date.now() - cached.cachedAtMs)) / 1000)),
      updatedAt: cached.updatedAtIso,
    };
    return { ...cached.value, groups: db.groups, cache: cacheMeta };
  }

  const fresh = buildBalancesSnapshot(group);
  const updatedAtIso = new Date().toISOString();
  balanceCache.set(group.id, {
    value: fresh,
    cachedAtMs: Date.now(),
    updatedAtIso,
  });
  const latencyMs = Math.max(1, Math.round(performance.now() - start));
  return {
    ...fresh,
    cache: {
      key,
      status: 'MISS',
      latencyMs,
      ttlSeconds: Math.round(CACHE_TTL_MS / 1000),
      updatedAt: updatedAtIso,
    },
  };
}

function buildPersonalExpensesResponse(userId: string): PersonalExpensesResponse {
  const expenses = db.personalExpenses
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const categoryTotals: Record<PersonalExpenseCategory, number> = {
    Food: 0,
    Transport: 0,
    Shopping: 0,
    Bills: 0,
    Other: 0,
  };

  let totalSpendPaise = 0;
  for (const exp of expenses) {
    totalSpendPaise += exp.amountPaise;
    categoryTotals[exp.category] = (categoryTotals[exp.category] ?? 0) + exp.amountPaise;
  }

  return { expenses, totalSpendPaise, categoryTotals };
}

function validateEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 120) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return normalized;
}

function sanitizeIdempotencyKey(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().slice(0, 64);
    if (/^[a-zA-Z0-9_-]{4,64}$/.test(cleaned)) {
      return cleaned;
    }
  }
  return `req-${crypto.randomBytes(3).toString('hex')}`;
}

function sanitizeMemberName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 28);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'settleflow-api' });
  });

  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({
      hasClaimedWorkspace: db.users.length > 0,
      defaultEmail: 'you@settleflow.in',
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = validateEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const nameRaw = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const name = nameRaw.replace(/\s+/g, ' ').slice(0, 40);

    if (!name) {
      res.status(400).json({ error: 'Please enter your display name.', code: 'NAME_REQUIRED' });
      return;
    }
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.', code: 'INVALID_EMAIL' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.', code: 'WEAK_PASSWORD' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
        code: 'EMAIL_EXISTS',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const user: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    persistDatabase(db);
    failedLoginAttempts.delete(getLoginAttemptKey(req, email));

    const accessToken = issueAccessToken(user);
    const refreshToken = issueRefreshToken(user);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({
      accessToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
      user: toPublicUser(user),
      authMode: 'registered',
      handshake: {
        endpoint: 'POST /api/auth/register',
        passwordCheckDetail: '201 Created',
        accessTokenDetail: 'No localStorage',
        refreshCookieDetail: 'HttpOnly · Secure',
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = validateEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.', code: 'INVALID_EMAIL' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Please enter your password.', code: 'PASSWORD_REQUIRED' });
      return;
    }

    const attemptKey = getLoginAttemptKey(req, email);
    const lockedSeconds = getLockRemainingSeconds(attemptKey);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `Too many failed attempts. Please wait ${lockedSeconds}s before trying again.`,
        code: 'ACCOUNT_LOCKED',
        retryAfterSeconds: lockedSeconds,
      });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (!user) {
      res.status(404).json({
        error: 'No account found for this email. Create an account first.',
        code: 'ACCOUNT_NOT_FOUND',
      });
      return;
    }

    if (!verifyPassword(password, user.salt, user.passwordHash)) {
      const outcome = recordFailedLogin(attemptKey);
      if (outcome.locked) {
        res.status(429).json({
          error: `Too many wrong passwords. Please wait ${outcome.waitSeconds}s before trying again.`,
          code: 'ACCOUNT_LOCKED',
          retryAfterSeconds: outcome.waitSeconds,
        });
        return;
      }
      const message =
        outcome.remainingAttempts <= 3
          ? `Wrong password. ${outcome.remainingAttempts} ${
              outcome.remainingAttempts === 1 ? 'attempt' : 'attempts'
            } left before a short pause.`
          : 'Wrong password. Please check your credentials and try again.';
      res.status(401).json({
        error: message,
        code: 'WRONG_PASSWORD',
      });
      return;
    }

    failedLoginAttempts.delete(attemptKey);

    const accessToken = issueAccessToken(user);
    const refreshToken = issueRefreshToken(user);
    setRefreshCookie(res, refreshToken);

    res.json({
      accessToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
      user: toPublicUser(user),
      authMode: 'verified',
      handshake: {
        endpoint: 'POST /api/auth/login',
        passwordCheckDetail: '200 OK',
        accessTokenDetail: 'No localStorage',
        refreshCookieDetail: 'HttpOnly · Secure',
      },
    });
  });

  app.post('/api/auth/refresh', (req, res) => {
    if (!verifyCsrfForCookieRoute(req)) {
      res.status(403).json({ error: 'CSRF check failed', code: 'CSRF_FAILED' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[REFRESH_COOKIE_NAME];
    if (!token) {
      res.status(401).json({ error: 'Session not found. Please sign in.', code: 'NO_SESSION' });
      return;
    }
    const payload = verifyToken<RefreshTokenPayload>(token);
    if (!payload || payload.typ !== 'refresh' || db.revokedRefreshTokenIds.includes(payload.jti)) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' });
      return;
    }
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'No account found for this session.', code: 'ACCOUNT_NOT_FOUND' });
      return;
    }

    db.revokedRefreshTokenIds.push(payload.jti);
    if (db.revokedRefreshTokenIds.length > 200) {
      db.revokedRefreshTokenIds = db.revokedRefreshTokenIds.slice(-200);
    }
    persistDatabase(db);

    const newAccessToken = issueAccessToken(user);
    const newRefreshToken = issueRefreshToken(user);
    setRefreshCookie(res, newRefreshToken);

    res.json({
      accessToken: newAccessToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
      user: toPublicUser(user),
      authMode: 'refreshed',
      handshake: {
        endpoint: 'POST /api/auth/refresh',
        passwordCheckDetail: '200 OK',
        accessTokenDetail: 'No localStorage',
        refreshCookieDetail: 'Rotated HttpOnly',
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifyCsrfForCookieRoute(req)) {
      res.status(403).json({ error: 'CSRF check failed' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[REFRESH_COOKIE_NAME];
    if (token) {
      const payload = verifyToken<RefreshTokenPayload>(token);
      if (payload?.jti && !db.revokedRefreshTokenIds.includes(payload.jti)) {
        db.revokedRefreshTokenIds.push(payload.jti);
        persistDatabase(db);
      }
    }
    clearRefreshCookie(res);
    res.json({ ok: true });
  });

  // Groups list & creation
  app.get('/api/groups', requireAuth, (_req, res) => {
    res.json({ groups: db.groups });
  });

  app.post('/api/groups', requireAuth, (req: AuthedRequest, res: Response) => {
    const nameRaw = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const name = nameRaw.replace(/\s+/g, ' ').slice(0, 40);
    const rawMembers = Array.isArray(req.body?.members) ? req.body.members : [];

    if (!name) {
      res.status(400).json({ error: 'Please enter a group name.' });
      return;
    }

    const deduped: MemberName[] = ['You'];
    const seen = new Set<string>(['you']);

    for (const item of rawMembers) {
      const cleaned = sanitizeMemberName(item);
      if (!cleaned) continue;
      const lower = cleaned.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      deduped.push(cleaned);
    }

    if (deduped.length < 2) {
      res.status(400).json({ error: 'Add at least one other member to create a group.' });
      return;
    }
    if (deduped.length > 12) {
      res.status(400).json({ error: 'A group can have up to 12 members.' });
      return;
    }

    const now = new Date();
    const newGroup: GroupInfo = {
      id: `group-${crypto.randomUUID().slice(0, 6)}`,
      name,
      members: deduped,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      groupId: newGroup.id,
      actor: req.authUser?.name || 'You',
      action: `created group '${name}'`,
      detail: `${deduped.length} members (${deduped.join(', ')})`,
      time: formatShortTime(now),
      createdAt: now.toISOString(),
    };

    const nextDb: LedgerDatabase = {
      ...db,
      groups: [...db.groups, newGroup],
      auditLogs: [auditEntry, ...db.auditLogs],
    };
    persistDatabase(nextDb);
    db = nextDb;

    // Clear cache so existing snapshots receive updated groups array
    invalidateBalanceCache();
    const balances = getBalancesWithCache(newGroup);
    res.status(201).json({ group: newGroup, balances });
  });

  app.post('/api/groups/:groupId/members', requireAuth, (req: AuthedRequest, res: Response) => {
    const group = findGroupOrDefault(String(req.params.groupId || ''));
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const memberName = sanitizeMemberName(req.body?.name);
    if (!memberName) {
      res.status(400).json({ error: 'Please enter a member name.' });
      return;
    }
    if (group.members.length >= 12) {
      res.status(400).json({ error: 'A group can have up to 12 members.' });
      return;
    }
    if (group.members.some((m) => m.toLowerCase() === memberName.toLowerCase())) {
      res.status(409).json({ error: `${memberName} is already in ${group.name}.` });
      return;
    }

    const now = new Date();
    const updatedGroup: GroupInfo = {
      ...group,
      members: [...group.members, memberName],
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      actor: req.authUser?.name || 'You',
      action: `added ${memberName} to ${group.name}`,
      detail: `${updatedGroup.members.length} members`,
      time: formatShortTime(now),
      createdAt: now.toISOString(),
    };

    const nextGroups = db.groups.map((g) => (g.id === group.id ? updatedGroup : g));
    const nextDb: LedgerDatabase = {
      ...db,
      groups: nextGroups,
      auditLogs: [auditEntry, ...db.auditLogs],
    };
    persistDatabase(nextDb);
    db = nextDb;

    invalidateBalanceCache();
    const balances = getBalancesWithCache(updatedGroup);
    res.status(201).json({ group: updatedGroup, balances });
  });

  app.get('/api/groups/:groupId/balances', requireAuth, (req, res) => {
    const group = findGroupOrDefault(String(req.params.groupId || DEFAULT_GROUP_ID));
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    const snapshot = getBalancesWithCache(group);
    res.setHeader('X-Cache', snapshot.cache.status);
    res.json(snapshot);
  });

  app.post('/api/expenses', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (req.get('X-Simulate-Failure') === 'true') {
      await new Promise((resolve) => setTimeout(resolve, 650));
      res.status(503).json({ error: 'Database unreachable — transaction rolled back.' });
      return;
    }

    const group = findGroupOrDefault(
      typeof req.body?.groupId === 'string' ? req.body.groupId : DEFAULT_GROUP_ID
    );
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const titleRaw = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = titleRaw.slice(0, 60);
    const paidByRaw = typeof req.body?.paidBy === 'string' ? req.body.paidBy.trim() : 'You';
    const paidBy = group.members.includes(paidByRaw) ? paidByRaw : group.members[0] || 'You';
    const amountPaise = Number(req.body?.amountPaise);
    const idempotencyKey = sanitizeIdempotencyKey(
      req.get('Idempotency-Key') || req.body?.idempotencyKey
    );

    if (!title) {
      res.status(400).json({ error: 'Expense description is required.' });
      return;
    }
    if (!Number.isInteger(amountPaise) || amountPaise < 100 || amountPaise > 100_000_000) {
      res.status(400).json({ error: 'Amount must be between ₹1 and ₹10,00,000.' });
      return;
    }

    const existing = db.idempotencyRecords[idempotencyKey];
    if (existing) {
      existing.duplicatesBlocked += 1;
      persistDatabase(db);
      const balances = getBalancesWithCache(group);
      res.status(existing.statusCode).json({
        ...(existing.responseBody as object),
        idempotentReplay: true,
        idempotencyKey,
        balances,
      });
      return;
    }

    const inFlight = pendingIdempotency.get(idempotencyKey);
    if (inFlight) {
      try {
        const result = await inFlight;
        const committed = db.idempotencyRecords[idempotencyKey];
        if (committed) {
          committed.duplicatesBlocked += 1;
          persistDatabase(db);
        }
        const balances = getBalancesWithCache(group);
        res.status(result.statusCode).json({
          ...result.payload,
          idempotentReplay: true,
          idempotencyKey,
          balances,
        });
      } catch {
        res.status(500).json({ error: 'Concurrent request failed.' });
      }
      return;
    }

    const workPromise = (async () => {
      await new Promise((resolve) => setTimeout(resolve, 320));

      const now = new Date();
      const splits = splitEquallyPaise(amountPaise, group.members);
      const newExpense: ExpenseRecord = {
        id: `exp-${crypto.randomUUID().slice(0, 8)}`,
        groupId: group.id,
        title,
        paidBy,
        amountPaise,
        splitMode: 'equal',
        splits,
        time: 'Just now',
        createdAt: now.toISOString(),
        idempotencyKey,
      };

      const newAudit: AuditLogEntry = {
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        groupId: group.id,
        expenseId: newExpense.id,
        actor: paidBy,
        action: `added '${title}' for ${formatINRFromPaise(amountPaise)}`,
        detail: `Split ${group.members.length} ways`,
        time: formatShortTime(now),
        createdAt: now.toISOString(),
        idempotencyKey,
      };

      const responsePayload = { expense: newExpense, auditLog: newAudit };

      const nextDb: LedgerDatabase = {
        ...db,
        expenses: [newExpense, ...db.expenses],
        auditLogs: [newAudit, ...db.auditLogs],
        idempotencyRecords: {
          ...db.idempotencyRecords,
          [idempotencyKey]: {
            key: idempotencyKey,
            groupId: group.id,
            action: 'expense',
            status: 'processed',
            duplicatesBlocked: 0,
            summary: `${title} · ${formatINRFromPaise(amountPaise)}`,
            createdAt: now.toISOString(),
            statusCode: 201,
            responseBody: responsePayload,
          },
        },
      };
      persistDatabase(nextDb);
      db = nextDb;

      invalidateBalanceCache(group.id);
      return { statusCode: 201, payload: responsePayload };
    })();

    pendingIdempotency.set(idempotencyKey, workPromise);
    try {
      const result = await workPromise;
      const balances = getBalancesWithCache(group);
      res.status(result.statusCode).json({
        ...result.payload,
        idempotentReplay: false,
        idempotencyKey,
        balances,
      });
    } finally {
      pendingIdempotency.delete(idempotencyKey);
    }
  });

  app.put('/api/expenses/:expenseId/splits', requireAuth, (req: AuthedRequest, res: Response) => {
    const expenseId = String(req.params.expenseId || '');
    const expenseIdx = db.expenses.findIndex((e) => e.id === expenseId);
    if (expenseIdx === -1) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }

    const expense = db.expenses[expenseIdx];
    const group = findGroupOrDefault(expense.groupId);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const paidByRaw = typeof req.body?.paidBy === 'string' ? req.body.paidBy.trim() : expense.paidBy;
    const paidBy = group.members.includes(paidByRaw) ? paidByRaw : expense.paidBy;
    const splitModeRaw = req.body?.splitMode;
    const splitMode: SplitMode =
      splitModeRaw === 'equal' || splitModeRaw === 'exact' || splitModeRaw === 'percent'
        ? splitModeRaw
        : expense.splitMode;

    const incomingSplits = req.body?.splits as
      | Record<string, { paise?: unknown; percent?: unknown }>
      | undefined;
    if (!incomingSplits || typeof incomingSplits !== 'object') {
      res.status(400).json({ error: 'Valid split breakdown is required.' });
      return;
    }

    const nextSplits: Record<MemberName, MemberSplit> = {};
    let sumPaise = 0;

    for (const member of group.members) {
      const entry = incomingSplits[member];
      const paise = Number(entry?.paise ?? 0);
      if (!Number.isInteger(paise) || paise < 0) {
        res.status(400).json({ error: `Invalid amount for ${member}.` });
        return;
      }
      const percent = Number(((paise / expense.amountPaise) * 100).toFixed(2));
      nextSplits[member] = { paise, percent };
      sumPaise += paise;
    }

    if (sumPaise !== expense.amountPaise) {
      res.status(400).json({
        error: `Split total (${formatINRFromPaise(sumPaise)}) must equal ${formatINRFromPaise(expense.amountPaise)}.`,
      });
      return;
    }

    const now = new Date();
    const actor = req.authUser?.name || 'You';
    const updatedExpense: ExpenseRecord = {
      ...expense,
      paidBy,
      splitMode,
      splits: nextSplits,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      expenseId: expense.id,
      actor,
      action: `updated split (${splitMode}) for '${expense.title}' · Paid by ${paidBy}`,
      detail: `${formatShortTime(now)} · Cache invalidated`,
      time: 'Just now',
      createdAt: now.toISOString(),
      idempotencyKey: expense.idempotencyKey,
    };

    const nextExpenses = [...db.expenses];
    nextExpenses[expenseIdx] = updatedExpense;

    const nextDb: LedgerDatabase = {
      ...db,
      expenses: nextExpenses,
      auditLogs: [auditEntry, ...db.auditLogs],
    };
    persistDatabase(nextDb);
    db = nextDb;

    invalidateBalanceCache(group.id);
    const balances = getBalancesWithCache(group);

    res.json({
      expense: updatedExpense,
      auditLog: auditEntry,
      balances,
    });
  });

  app.post('/api/settlements', requireAuth, (req: AuthedRequest, res: Response) => {
    const group = findGroupOrDefault(
      typeof req.body?.groupId === 'string' ? req.body.groupId : DEFAULT_GROUP_ID
    );
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const from = typeof req.body?.from === 'string' ? req.body.from.trim() : '';
    const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
    const amountPaise = Number(req.body?.amountPaise);
    const idempotencyKey = sanitizeIdempotencyKey(
      req.get('Idempotency-Key') || req.body?.idempotencyKey
    );

    if (!group.members.includes(from) || !group.members.includes(to) || from === to) {
      res.status(400).json({ error: 'Invalid settlement participants.' });
      return;
    }
    if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > 100_000_000) {
      res.status(400).json({ error: 'Settlement amount must be greater than ₹0.' });
      return;
    }

    const existing = db.idempotencyRecords[idempotencyKey];
    if (existing) {
      existing.duplicatesBlocked += 1;
      persistDatabase(db);
      const balances = getBalancesWithCache(group);
      res.status(existing.statusCode).json({
        ...(existing.responseBody as object),
        idempotentReplay: true,
        balances,
      });
      return;
    }

    const now = new Date();
    const settlement: SettlementRecord = {
      id: `set-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      from,
      to,
      amountPaise,
      time: 'Just now',
      createdAt: now.toISOString(),
      idempotencyKey,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      actor: from,
      action: `settled ${formatINRFromPaise(amountPaise)} to ${to}`,
      detail: `${formatShortTime(now)} · Cache invalidated`,
      time: formatShortTime(now),
      createdAt: now.toISOString(),
      idempotencyKey,
    };

    const responsePayload = { settlement, auditLog: auditEntry };

    const nextDb: LedgerDatabase = {
      ...db,
      settlements: [settlement, ...db.settlements],
      auditLogs: [auditEntry, ...db.auditLogs],
      idempotencyRecords: {
        ...db.idempotencyRecords,
        [idempotencyKey]: {
          key: idempotencyKey,
          groupId: group.id,
          action: 'settlement',
          status: 'processed',
          duplicatesBlocked: 0,
          summary: `${from} → ${to} · ${formatINRFromPaise(amountPaise)}`,
          createdAt: now.toISOString(),
          statusCode: 201,
          responseBody: responsePayload,
        },
      },
    };
    persistDatabase(nextDb);
    db = nextDb;

    invalidateBalanceCache(group.id);
    const balances = getBalancesWithCache(group);

    res.status(201).json({
      ...responsePayload,
      idempotentReplay: false,
      balances,
    });
  });

  // Personal expenses (strictly private per signed-in user)
  app.get('/api/personal-expenses', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.authUser?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    res.json(buildPersonalExpensesResponse(userId));
  });

  app.post('/api/personal-expenses', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.authUser?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const titleRaw = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = titleRaw.slice(0, 60);
    const noteRaw = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const note = noteRaw.slice(0, 120);
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category : 'Other';
    const category: PersonalExpenseCategory = PERSONAL_CATEGORIES.includes(
      categoryRaw as PersonalExpenseCategory
    )
      ? (categoryRaw as PersonalExpenseCategory)
      : 'Other';
    const amountPaise = Number(req.body?.amountPaise);

    if (!title) {
      res.status(400).json({ error: 'Please enter a description.' });
      return;
    }
    if (!Number.isInteger(amountPaise) || amountPaise < 100 || amountPaise > 100_000_000) {
      res.status(400).json({ error: 'Amount must be between ₹1 and ₹10,00,000.' });
      return;
    }

    const now = new Date();
    const record: PersonalExpenseRecord = {
      id: `per-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      title,
      category,
      amountPaise,
      note: note || undefined,
      dateLabel: `Today · ${formatShortTime(now)}`,
      createdAt: now.toISOString(),
    };

    const nextDb: LedgerDatabase = {
      ...db,
      personalExpenses: [record, ...db.personalExpenses],
    };
    persistDatabase(nextDb);
    db = nextDb;

    res.status(201).json(buildPersonalExpensesResponse(userId));
  });

  app.delete('/api/personal-expenses/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.authUser?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const id = String(req.params.id || '');
    const target = db.personalExpenses.find((p) => p.id === id && p.userId === userId);
    if (!target) {
      res.status(404).json({ error: 'Personal expense not found.' });
      return;
    }

    const nextDb: LedgerDatabase = {
      ...db,
      personalExpenses: db.personalExpenses.filter((p) => !(p.id === id && p.userId === userId)),
    };
    persistDatabase(nextDb);
    db = nextDb;

    res.json(buildPersonalExpensesResponse(userId));
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[SettleFlow API Error]', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SettleFlow listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SettleFlow server:', err);
  process.exit(1);
});
