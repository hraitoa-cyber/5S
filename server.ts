import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import {
  computeGrade,
  THEME_PRESETS,
  type AreaZone,
  type GradeThresholds,
  type InspectionItemScore,
  type InspectionPhoto,
  type InspectionRecord,
  type KaizenCase,
  type KaizenPriority,
  type KaizenStatus,
  type PhotoKind,
  type PublicBootstrapInfo,
  type ThemePresetId,
} from './src/shared/types.ts';
import { addSseClient, broadcastEvent, removeSseClient } from './server/events.ts';
import {
  checkLockout,
  clearLoginFailures,
  createSession,
  getSession,
  hashPassword,
  normalizeNameKey,
  recordLoginFailure,
  resolveSafeFile,
  revokeSession,
  revokeUserSessions,
  sanitizeSignatureDataUrl,
  verifyPassword,
  type SessionRecord,
} from './server/security.ts';
import { ADMIN_ACCOUNT_ID, ADMIN_USERNAME, type StoredUser } from './server/seed.ts';
import {
  appendAuditLog,
  clearDemoInspections,
  generateDemoInspections,
  isAdminSetupRequired,
  loadDb,
  saveDb,
  toPublicUser,
  UPLOADS_DIR,
} from './server/store.ts';

interface AuthRequest extends Request {
  session?: SessionRecord;
  currentUser?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Boot database immediately
loadDb();

const app = express();
app.set('trust proxy', 1);

// Security headers (relaxed CSP/frameguard so AI Studio preview iframe works properly)
app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginEmbedderPolicy: false,
  })
);

// Parse JSON with explicit limits (supports compressed base64 image uploads)
app.use(express.json({ limit: '10mb' }));

// Global API rate limiter
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/events',
});
app.use('/api', apiLimiter);

// Extract Bearer token cleanly
function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  return null;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.active) {
    revokeSession(token);
    res.status(401).json({ error: 'Account inactive or revoked' });
    return;
  }
  req.session = session;
  req.currentUser = user;
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.currentUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator permission required' });
      return;
    }
    next();
  });
}

// ==========================================
// 1. Public Bootstrap & Authentication
// ==========================================
app.get('/api/bootstrap', (_req, res) => {
  const db = loadDb();
  const payload: PublicBootstrapInfo = {
    systemTitleTh: db.settings.systemTitleTh,
    systemTitleJa: db.settings.systemTitleJa,
    companyName: db.settings.companyName,
    activeYear: db.settings.activeYear,
    themePreset: db.settings.themePreset,
    adminSetupRequired: isAdminSetupRequired(),
    auditorNames: db.users
      .filter((u) => u.role === 'auditor' && u.active)
      .map((u) => ({
        id: u.id,
        username: u.username,
        displayNameTh: u.displayNameTh,
        displayNameJa: u.displayNameJa,
        active: u.active,
      })),
  };
  res.json(payload);
});

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

// One-time first-run admin password setup (locks automatically once claimed or when ADMIN_PASSWORD env is set)
app.post('/api/auth/setup-admin', loginLimiter, (req, res) => {
  if (!isAdminSetupRequired()) {
    res.status(409).json({ error: 'Administrator account is already configured' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters' });
    return;
  }
  const db = loadDb();
  const admin = db.users.find((u) => u.id === ADMIN_ACCOUNT_ID);
  if (!admin) {
    res.status(500).json({ error: 'Admin profile missing' });
    return;
  }
  admin.passwordHash = hashPassword(password);
  admin.lastLoginAt = new Date().toISOString();
  db.adminClaimed = true;
  appendAuditLog({
    actorId: admin.id,
    actorName: admin.username,
    actorRole: 'admin',
    action: 'ADMIN_PASSWORD_CLAIMED',
    target: ADMIN_USERNAME,
    detail: 'Initial administrator password configured on first launch.',
  });
  saveDb();

  const session = createSession(admin.id, 'admin');
  res.status(201).json({ token: session.token, user: toPublicUser(admin) });
});

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (!rawUsername.trim() || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const normalizedInput = normalizeNameKey(rawUsername);
  const lockKey = `${req.ip || 'ip'}::${normalizedInput}`;
  const lockStatus = checkLockout(lockKey);
  if (lockStatus.locked) {
    res.status(429).json({
      error: 'Account temporarily locked due to repeated failed attempts',
      locked: true,
      remainingSec: lockStatus.remainingSec,
    });
    return;
  }

  const db = loadDb();
  const isAdminLogin = rawUsername.trim().toUpperCase() === ADMIN_USERNAME;
  const user = isAdminLogin
    ? db.users.find((u) => u.id === ADMIN_ACCOUNT_ID)
    : db.users.find(
        (u) =>
          u.role === 'auditor' &&
          (normalizeNameKey(u.username) === normalizedInput ||
            normalizeNameKey(u.displayNameTh) === normalizedInput ||
            normalizeNameKey(u.displayNameJa) === normalizedInput)
      );

  // Check ADMIN_PASSWORD environment override first if logging in as admin
  let passwordValid = false;
  if (isAdminLogin && user) {
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (envAdminPass) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envAdminPass, 'utf8');
      passwordValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (user.passwordHash) {
      passwordValid = verifyPassword(password, user.passwordHash);
    }
  } else if (user) {
    passwordValid = verifyPassword(password, user.passwordHash);
  }

  if (!user || !passwordValid) {
    const fail = recordLoginFailure(lockKey);
    appendAuditLog({
      actorId: user?.id || 'unknown',
      actorName: rawUsername.trim().slice(0, 64),
      actorRole: user?.role || 'system',
      action: 'LOGIN_FAILED',
      target: 'auth',
      detail: fail.locked
        ? 'Account locked for 5 minutes after 5 failed attempts.'
        : `Failed login attempt (${fail.remainingAttempts} remaining).`,
    });
    saveDb();
    if (fail.locked) {
      res.status(429).json({
        error: 'Account locked for 5 minutes after 5 failed attempts',
        locked: true,
        remainingSec: fail.remainingSec,
      });
      return;
    }
    res.status(401).json({
      error: 'Invalid username or password',
      remainingAttempts: fail.remainingAttempts,
    });
    return;
  }

  if (!user.active) {
    res.status(403).json({ error: 'Account has been disabled by administrator' });
    return;
  }

  clearLoginFailures(lockKey);
  user.lastLoginAt = new Date().toISOString();
  appendAuditLog({
    actorId: user.id,
    actorName: user.displayNameTh,
    actorRole: user.role,
    action: 'LOGIN_SUCCESS',
    target: 'auth',
    detail: `Signed in as ${user.role}.`,
  });
  saveDb();

  const session = createSession(user.id, user.role);
  res.json({ token: session.token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (req: AuthRequest, res) => {
  const token = extractBearerToken(req);
  revokeSession(token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: toPublicUser(req.currentUser!) });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Both current and new passwords are required' });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters' });
    return;
  }
  const user = req.currentUser!;
  if (user.role === 'admin' && (process.env.ADMIN_PASSWORD || '').trim()) {
    res.status(400).json({ error: 'Admin password is managed by ADMIN_PASSWORD environment variable' });
    return;
  }
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  user.mustChangePassword = false;
  appendAuditLog({
    actorId: user.id,
    actorName: user.displayNameTh,
    actorRole: user.role,
    action: 'PASSWORD_CHANGED',
    target: user.id,
    detail: 'User changed their own password.',
  });
  saveDb();
  res.json({ ok: true });
});

// ==========================================
// 2. Real-time Server-Sent Events (SSE)
// ==========================================
// Authenticated via short-lived query token because browser EventSource cannot set Authorization header
app.get('/api/events', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : extractBearerToken(req);
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  addSseClient(clientId, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      removeSseClient(clientId);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeSseClient(clientId);
  });
});

// ==========================================
// 3. Settings & Departments
// ==========================================
app.get('/api/settings', requireAuth, (_req, res) => {
  const db = loadDb();
  res.json({ settings: db.settings });
});

app.put('/api/settings', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const body = req.body || {};

  if (typeof body.systemTitleTh === 'string' && body.systemTitleTh.trim()) {
    db.settings.systemTitleTh = body.systemTitleTh.trim().slice(0, 80);
  }
  if (typeof body.systemTitleJa === 'string' && body.systemTitleJa.trim()) {
    db.settings.systemTitleJa = body.systemTitleJa.trim().slice(0, 80);
  }
  if (typeof body.companyName === 'string' && body.companyName.trim()) {
    db.settings.companyName = body.companyName.trim().slice(0, 100);
  }
  if (typeof body.activeYear === 'number' && body.activeYear >= 2020 && body.activeYear <= 2040) {
    db.settings.activeYear = Math.floor(body.activeYear);
  }
  if (typeof body.themePreset === 'string' && body.themePreset in THEME_PRESETS) {
    db.settings.themePreset = body.themePreset as ThemePresetId;
  }
  if (typeof body.requirePhotoOnLowScore === 'boolean') {
    db.settings.requirePhotoOnLowScore = body.requirePhotoOnLowScore;
  }
  if (body.gradeThresholds && typeof body.gradeThresholds === 'object') {
    const t = body.gradeThresholds as Partial<GradeThresholds>;
    const nextA = Number(t.A ?? db.settings.gradeThresholds.A);
    const nextB = Number(t.B ?? db.settings.gradeThresholds.B);
    const nextC = Number(t.C ?? db.settings.gradeThresholds.C);
    const nextD = Number(t.D ?? db.settings.gradeThresholds.D);
    if (nextA > nextB && nextB > nextC && nextC > nextD && nextD >= 10 && nextA <= 50) {
      db.settings.gradeThresholds = { A: nextA, B: nextB, C: nextC, D: nextD };
    }
  }

  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'SETTINGS_UPDATED',
    target: 'settings',
    detail: `Updated system settings (theme: ${db.settings.themePreset}, year: ${db.settings.activeYear}).`,
  });
  saveDb();
  broadcastEvent('settings_changed', { settings: db.settings });
  res.json({ settings: db.settings });
});

app.get('/api/departments', requireAuth, (_req, res) => {
  const db = loadDb();
  res.json({ departments: db.departments });
});

app.post('/api/departments', requireAdmin, (req: AuthRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase().slice(0, 16) : '';
  const nameTh = typeof req.body?.nameTh === 'string' ? req.body.nameTh.trim().slice(0, 100) : '';
  const nameJa = typeof req.body?.nameJa === 'string' ? req.body.nameJa.trim().slice(0, 100) : '';
  const zone = req.body?.zone as AreaZone;

  if (!code || !nameTh || !['A', 'B', 'C'].includes(zone)) {
    res.status(400).json({ error: 'Code, Thai name, and valid zone (A/B/C) are required' });
    return;
  }

  const db = loadDb();
  const newDept = {
    id: `dept-${crypto.randomUUID().slice(0, 8)}`,
    code,
    nameTh,
    nameJa: nameJa || nameTh,
    zone,
    active: true,
  };
  db.departments.push(newDept);
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'DEPARTMENT_CREATED',
    target: newDept.code,
    detail: `Added department ${newDept.nameTh} (Zone ${newDept.zone}).`,
  });
  saveDb();
  broadcastEvent('departments_changed');
  res.status(201).json({ department: newDept });
});

app.patch('/api/departments/:id', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const dept = db.departments.find((d) => d.id === req.params.id);
  if (!dept) {
    res.status(404).json({ error: 'Department not found' });
    return;
  }
  if (typeof req.body?.code === 'string' && req.body.code.trim()) {
    dept.code = req.body.code.trim().toUpperCase().slice(0, 16);
  }
  if (typeof req.body?.nameTh === 'string' && req.body.nameTh.trim()) {
    dept.nameTh = req.body.nameTh.trim().slice(0, 100);
  }
  if (typeof req.body?.nameJa === 'string') {
    dept.nameJa = req.body.nameJa.trim().slice(0, 100) || dept.nameTh;
  }
  if (req.body?.zone && ['A', 'B', 'C'].includes(req.body.zone)) {
    dept.zone = req.body.zone;
  }
  if (typeof req.body?.active === 'boolean') {
    dept.active = req.body.active;
  }
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'DEPARTMENT_UPDATED',
    target: dept.code,
    detail: `Updated department ${dept.nameTh} (active: ${dept.active}).`,
  });
  saveDb();
  broadcastEvent('departments_changed');
  res.json({ department: dept });
});

// ==========================================
// 4. Photo Upload & Authenticated Serving
// ==========================================
app.post('/api/uploads', requireAuth, (req: AuthRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const kind: PhotoKind = ['evidence', 'before', 'after'].includes(req.body?.kind)
    ? req.body.kind
    : 'evidence';
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 160) : '';

  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are allowed' });
    return;
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'Image file must be between 1 byte and 5 MB' });
    return;
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = resolveSafeFile(UPLOADS_DIR, filename);
  if (!targetPath) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  const photo: InspectionPhoto = {
    id: crypto.randomUUID(),
    filename,
    kind,
    caption,
    uploadedAt: new Date().toISOString(),
  };
  res.status(201).json({ photo });
});

app.get('/api/photos/:filename', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : extractBearerToken(req);
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const targetPath = resolveSafeFile(UPLOADS_DIR, req.params.filename);
  if (!targetPath || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.sendFile(targetPath);
});

// ==========================================
// 5. Inspections CRUD & 2-Tier Approval
// ==========================================
function sanitizeItems(rawItems: unknown): InspectionItemScore[] | null {
  if (!Array.isArray(rawItems) || rawItems.length !== 5) return null;
  const result: InspectionItemScore[] = [];
  for (let i = 0; i < 5; i++) {
    const raw = rawItems.find((item) => Number(item?.criterionId) === i + 1) ?? rawItems[i];
    const score = Number(raw?.score);
    if (![2, 4, 6, 8, 10].includes(score)) return null;
    const remark = typeof raw?.remark === 'string' ? raw.remark.trim().slice(0, 400) : '';
    const photos: InspectionPhoto[] = Array.isArray(raw?.photos)
      ? raw.photos
          .slice(0, 6)
          .filter(
            (p: unknown): p is InspectionPhoto =>
              Boolean(p) &&
              typeof p === 'object' &&
              typeof (p as InspectionPhoto).filename === 'string' &&
              resolveSafeFile(UPLOADS_DIR, (p as InspectionPhoto).filename) !== null
          )
          .map((p: InspectionPhoto) => ({
            id: typeof p.id === 'string' ? p.id.slice(0, 64) : crypto.randomUUID(),
            filename: p.filename,
            kind: ['evidence', 'before', 'after'].includes(p.kind) ? p.kind : 'evidence',
            caption: typeof p.caption === 'string' ? p.caption.trim().slice(0, 160) : '',
            uploadedAt: typeof p.uploadedAt === 'string' ? p.uploadedAt : new Date().toISOString(),
          }))
      : [];
    result.push({
      criterionId: i + 1,
      score: score as 2 | 4 | 6 | 8 | 10,
      remark,
      photos,
    });
  }
  return result;
}

app.get('/api/inspections', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  let list = db.inspections;

  if (req.query.year) {
    const y = Number(req.query.year);
    if (Number.isFinite(y)) list = list.filter((i) => i.year === y);
  }
  if (req.query.month) {
    const m = Number(req.query.month);
    if (Number.isFinite(m) && m >= 1 && m <= 12) list = list.filter((i) => i.month === m);
  }
  if (req.query.zone && ['A', 'B', 'C'].includes(String(req.query.zone))) {
    list = list.filter((i) => i.zone === req.query.zone);
  }
  if (req.query.departmentId) {
    list = list.filter((i) => i.departmentId === String(req.query.departmentId));
  }
  if (req.query.status && ['pending', 'approved', 'returned'].includes(String(req.query.status))) {
    list = list.filter((i) => i.status === String(req.query.status));
  }

  res.json({ inspections: list });
});

app.post('/api/inspections', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  const body = req.body || {};

  const dept = db.departments.find((d) => d.id === body.departmentId);
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist' });
    return;
  }

  const inspectionDate =
    typeof body.inspectionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.inspectionDate)
      ? body.inspectionDate
      : new Date().toISOString().slice(0, 10);
  const year = Number(inspectionDate.slice(0, 4));
  const month = Number(inspectionDate.slice(5, 7));

  const items = sanitizeItems(body.items);
  if (!items) {
    res.status(400).json({ error: 'All 5 inspection criteria must have a valid score (2, 4, 6, 8, or 10)' });
    return;
  }

  const totalScore = items.reduce((sum, item) => sum + item.score, 0);
  const grade = computeGrade(totalScore, db.settings.gradeThresholds);
  const now = new Date().toISOString();

  // Auditor identity is ALWAYS bound server-side from the authenticated session
  const user = req.currentUser!;
  const record: InspectionRecord = {
    id: crypto.randomUUID(),
    year,
    month,
    inspectionDate,
    zone: dept.zone,
    departmentId: dept.id,
    departmentCode: dept.code,
    departmentNameTh: dept.nameTh,
    departmentNameJa: dept.nameJa,
    auditorId: user.id,
    auditorNameTh: user.displayNameTh,
    auditorNameJa: user.displayNameJa,
    items,
    totalScore,
    grade,
    overallNote: typeof body.overallNote === 'string' ? body.overallNote.trim().slice(0, 600) : '',
    correctiveAction: typeof body.correctiveAction === 'string' ? body.correctiveAction.trim().slice(0, 600) : '',
    dueDate:
      typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null,
    signatureDataUrl: sanitizeSignatureDataUrl(body.signatureDataUrl),
    status: 'pending',
    approvedBy: null,
    approvedByName: null,
    approvedAt: null,
    reviewComment: '',
    createdAt: now,
    updatedAt: now,
  };

  db.inspections.unshift(record);
  appendAuditLog({
    actorId: user.id,
    actorName: user.displayNameTh,
    actorRole: user.role,
    action: 'INSPECTION_CREATED',
    target: `${record.departmentCode} (${record.inspectionDate})`,
    detail: `Submitted 5S audit with total score ${record.totalScore}/50 (Grade ${record.grade}).`,
  });
  saveDb();
  broadcastEvent('inspections_changed', { id: record.id });
  res.status(201).json({ inspection: record });
});

app.put('/api/inspections/:id', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  const record = db.inspections.find((i) => i.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Inspection record not found' });
    return;
  }

  const user = req.currentUser!;
  const isOwner = record.auditorId === user.id;
  const isAdmin = user.role === 'admin';
  if (!isAdmin && (!isOwner || record.status === 'approved')) {
    res.status(403).json({ error: 'Cannot edit an approved inspection or another auditor record' });
    return;
  }

  const body = req.body || {};
  const items = sanitizeItems(body.items);
  if (!items) {
    res.status(400).json({ error: 'All 5 inspection criteria must have a valid score' });
    return;
  }

  const prevScore = record.totalScore;
  record.items = items;
  record.totalScore = items.reduce((sum, item) => sum + item.score, 0);
  record.grade = computeGrade(record.totalScore, db.settings.gradeThresholds);
  if (typeof body.overallNote === 'string') record.overallNote = body.overallNote.trim().slice(0, 600);
  if (typeof body.correctiveAction === 'string') {
    record.correctiveAction = body.correctiveAction.trim().slice(0, 600);
  }
  if (typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)) {
    record.dueDate = body.dueDate;
  } else if (body.dueDate === null || body.dueDate === '') {
    record.dueDate = null;
  }
  if (body.signatureDataUrl !== undefined) {
    record.signatureDataUrl = sanitizeSignatureDataUrl(body.signatureDataUrl);
  }
  // If previously returned and resubmitted by auditor, move back to pending review
  if (!isAdmin && record.status === 'returned') {
    record.status = 'pending';
    record.reviewComment = '';
  }
  record.updatedAt = new Date().toISOString();

  appendAuditLog({
    actorId: user.id,
    actorName: user.displayNameTh,
    actorRole: user.role,
    action: 'INSPECTION_UPDATED',
    target: `${record.departmentCode} (${record.inspectionDate})`,
    detail: `Updated score from ${prevScore}/50 to ${record.totalScore}/50 (Grade ${record.grade}).`,
  });
  saveDb();
  broadcastEvent('inspections_changed', { id: record.id });
  res.json({ inspection: record });
});

app.post('/api/inspections/:id/review', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const record = db.inspections.find((i) => i.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Inspection record not found' });
    return;
  }
  const decision = req.body?.decision;
  if (decision !== 'approved' && decision !== 'returned') {
    res.status(400).json({ error: 'Decision must be approved or returned' });
    return;
  }
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 400) : '';
  const now = new Date().toISOString();

  record.status = decision;
  record.reviewComment = comment;
  record.approvedBy = req.currentUser!.id;
  record.approvedByName = req.currentUser!.displayNameTh;
  record.approvedAt = now;
  record.updatedAt = now;

  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: decision === 'approved' ? 'INSPECTION_APPROVED' : 'INSPECTION_RETURNED',
    target: `${record.departmentCode} (${record.inspectionDate})`,
    detail: comment || (decision === 'approved' ? 'Approved inspection report.' : 'Returned for revision.'),
  });
  saveDb();
  broadcastEvent('inspections_changed', { id: record.id });
  res.json({ inspection: record });
});

app.delete('/api/inspections/:id', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const idx = db.inspections.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Inspection record not found' });
    return;
  }
  const removed = db.inspections.splice(idx, 1)[0];
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'INSPECTION_DELETED',
    target: `${removed.departmentCode} (${removed.inspectionDate})`,
    detail: `Deleted inspection record (${removed.totalScore}/50).`,
  });
  saveDb();
  broadcastEvent('inspections_changed', { id: removed.id });
  res.json({ ok: true });
});

// ==========================================
// 6. Admin User Management & Audit Logs
// ==========================================
app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({ users: db.users.map(toPublicUser) });
});

app.post('/api/admin/users', requireAdmin, (req: AuthRequest, res) => {
  const empCode = typeof req.body?.empCode === 'string' ? req.body.empCode.trim().slice(0, 24) : '';
  const displayNameTh =
    typeof req.body?.displayNameTh === 'string' ? req.body.displayNameTh.trim().replace(/\s+/g, ' ').slice(0, 100) : '';
  const displayNameJa =
    typeof req.body?.displayNameJa === 'string' ? req.body.displayNameJa.trim().slice(0, 100) : '';

  if (!empCode || empCode.length < 4 || !displayNameTh) {
    res.status(400).json({ error: 'Employee ID (min 4 chars) and Thai full name are required' });
    return;
  }

  const db = loadDb();
  const duplicate = db.users.find((u) => normalizeNameKey(u.username) === normalizeNameKey(displayNameTh));
  if (duplicate) {
    res.status(409).json({ error: 'An auditor with this name already exists' });
    return;
  }

  const newUser: StoredUser = {
    id: `auditor-${crypto.randomUUID().slice(0, 8)}`,
    username: displayNameTh,
    displayNameTh,
    displayNameJa: displayNameJa || displayNameTh,
    empCode,
    role: 'auditor',
    passwordHash: hashPassword(empCode),
    active: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'USER_CREATED',
    target: newUser.displayNameTh,
    detail: 'Added new authorized auditor account.',
  });
  saveDb();
  broadcastEvent('users_changed');
  res.status(201).json({ user: toPublicUser(newUser) });
});

app.patch('/api/admin/users/:id', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (user.role === 'admin' && req.body?.active === false) {
    res.status(400).json({ error: 'Cannot disable the administrator account' });
    return;
  }
  if (typeof req.body?.active === 'boolean') {
    user.active = req.body.active;
    if (!user.active) {
      revokeUserSessions(user.id);
    }
  }
  if (typeof req.body?.displayNameTh === 'string' && req.body.displayNameTh.trim()) {
    user.displayNameTh = req.body.displayNameTh.trim().replace(/\s+/g, ' ').slice(0, 100);
    if (user.role === 'auditor') user.username = user.displayNameTh;
  }
  if (typeof req.body?.displayNameJa === 'string') {
    user.displayNameJa = req.body.displayNameJa.trim().slice(0, 100) || user.displayNameTh;
  }
  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.trim().length >= 4) {
    user.passwordHash = hashPassword(req.body.newPassword.trim());
    revokeUserSessions(user.id);
  }
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'USER_UPDATED',
    target: user.displayNameTh,
    detail: `Updated auditor account (active: ${user.active}${req.body?.newPassword ? ', password reset' : ''}).`,
  });
  saveDb();
  broadcastEvent('users_changed');
  res.json({ user: toPublicUser(user) });
});

app.get('/api/admin/logs', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({ logs: db.auditLogs.slice(0, 200) });
});

app.post('/api/admin/demo-data', requireAdmin, (req: AuthRequest, res) => {
  const count = generateDemoInspections(req.currentUser!.id, req.currentUser!.displayNameTh);
  broadcastEvent('inspections_changed');
  res.json({ ok: true, count });
});

app.delete('/api/admin/demo-data', requireAdmin, (req: AuthRequest, res) => {
  const count = clearDemoInspections(req.currentUser!.id, req.currentUser!.displayNameTh);
  broadcastEvent('inspections_changed');
  res.json({ ok: true, count });
});

// ==========================================
// 7. Before / After Kaizen Case Management
// ==========================================
function sanitizePhotosList(raw: unknown, defaultKind: PhotoKind): InspectionPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .filter(
      (p: unknown): p is InspectionPhoto =>
        Boolean(p) &&
        typeof p === 'object' &&
        typeof (p as InspectionPhoto).filename === 'string' &&
        resolveSafeFile(UPLOADS_DIR, (p as InspectionPhoto).filename) !== null
    )
    .map((p: InspectionPhoto) => ({
      id: typeof p.id === 'string' ? p.id.slice(0, 64) : crypto.randomUUID(),
      filename: p.filename,
      kind: ['evidence', 'before', 'after'].includes(p.kind) ? p.kind : defaultKind,
      caption: typeof p.caption === 'string' ? p.caption.trim().slice(0, 160) : '',
      uploadedAt: typeof p.uploadedAt === 'string' ? p.uploadedAt : new Date().toISOString(),
    }));
}

function isIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

app.get('/api/kaizen', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  let list = db.kaizenCases;
  if (req.query.year) {
    const y = Number(req.query.year);
    if (Number.isFinite(y)) list = list.filter((c) => c.year === y);
  }
  if (req.query.zone && ['A', 'B', 'C'].includes(String(req.query.zone))) {
    list = list.filter((c) => c.zone === req.query.zone);
  }
  if (req.query.status && ['open', 'in_progress', 'resolved', 'closed'].includes(String(req.query.status))) {
    list = list.filter((c) => c.status === req.query.status);
  }
  if (req.query.departmentId) {
    list = list.filter((c) => c.departmentId === String(req.query.departmentId));
  }
  res.json({ cases: list });
});

app.post('/api/kaizen', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  const body = req.body || {};

  const dept = db.departments.find((d) => d.id === body.departmentId);
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist' });
    return;
  }

  const problemTitle = typeof body.problemTitle === 'string' ? body.problemTitle.trim().slice(0, 160) : '';
  const problemDescription =
    typeof body.problemDescription === 'string' ? body.problemDescription.trim().slice(0, 1000) : '';
  if (!problemTitle) {
    res.status(400).json({ error: 'Problem title is required' });
    return;
  }

  const reportedDate = isIsoDate(body.reportedDate)
    ? body.reportedDate
    : new Date().toISOString().slice(0, 10);
  const year = Number(reportedDate.slice(0, 4));
  const month = Number(reportedDate.slice(5, 7));

  const priority: KaizenPriority = ['low', 'medium', 'high'].includes(body.priority)
    ? body.priority
    : 'medium';

  const beforePhotos = sanitizePhotosList(body.beforePhotos, 'before');
  const afterPhotos = sanitizePhotosList(body.afterPhotos, 'after');
  const resolvedDate = isIsoDate(body.resolvedDate) ? body.resolvedDate : null;
  const solutionDescription =
    typeof body.solutionDescription === 'string' ? body.solutionDescription.trim().slice(0, 1000) : '';
  const preventiveAction =
    typeof body.preventiveAction === 'string' ? body.preventiveAction.trim().slice(0, 600) : '';
  const supervisorName =
    typeof body.supervisorName === 'string' ? body.supervisorName.trim().slice(0, 100) : '';
  const reporterName =
    typeof body.reporterName === 'string' && body.reporterName.trim()
      ? body.reporterName.trim().slice(0, 100)
      : req.currentUser!.displayNameTh;

  let status: KaizenStatus = ['open', 'in_progress', 'resolved'].includes(body.status)
    ? body.status
    : afterPhotos.length > 0 && resolvedDate
      ? 'resolved'
      : 'open';
  if (status === 'closed') status = 'resolved';

  // Generate sequential code e.g. KZ-2026-001
  const sameYearCount = db.kaizenCases.filter((c) => c.year === year).length + 1;
  const caseCode = `KZ-${year}-${String(sameYearCount).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const criterionIdRaw = Number(body.criterionId);
  const criterionId =
    Number.isFinite(criterionIdRaw) && criterionIdRaw >= 1 && criterionIdRaw <= 5
      ? criterionIdRaw
      : null;

  const newCase: KaizenCase = {
    id: crypto.randomUUID(),
    caseCode,
    year,
    month,
    zone: dept.zone,
    departmentId: dept.id,
    departmentCode: dept.code,
    departmentNameTh: dept.nameTh,
    departmentNameJa: dept.nameJa,
    locationDetail: typeof body.locationDetail === 'string' ? body.locationDetail.trim().slice(0, 160) : '',
    criterionId,
    linkedInspectionId:
      typeof body.linkedInspectionId === 'string' && body.linkedInspectionId.trim()
        ? body.linkedInspectionId.trim().slice(0, 80)
        : null,
    priority,
    status,
    problemTitle,
    problemDescription,
    reportedDate,
    reporterId: req.currentUser!.id,
    reporterName,
    beforePhotos,
    dueDate: isIsoDate(body.dueDate) ? body.dueDate : null,
    solutionDescription,
    preventiveAction,
    resolvedDate,
    supervisorName,
    afterPhotos,
    approvedBy: null,
    approvedByName: null,
    approvedAt: null,
    executiveNote: typeof body.executiveNote === 'string' ? body.executiveNote.trim().slice(0, 600) : '',
    createdAt: now,
    updatedAt: now,
  };

  db.kaizenCases.unshift(newCase);
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: req.currentUser!.role,
    action: 'KAIZEN_CREATED',
    target: `${newCase.caseCode} (${newCase.departmentCode})`,
    detail: `Reported Before/After issue: ${newCase.problemTitle}.`,
  });
  saveDb();
  broadcastEvent('kaizen_changed', { id: newCase.id });
  res.status(201).json({ caseItem: newCase });
});

app.put('/api/kaizen/:id', requireAuth, (req: AuthRequest, res) => {
  const db = loadDb();
  const item = db.kaizenCases.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Before/After record not found' });
    return;
  }

  const user = req.currentUser!;
  if (item.status === 'closed' && user.role !== 'admin') {
    res.status(403).json({ error: 'Closed case can only be edited by administrator' });
    return;
  }

  const body = req.body || {};

  if (body.departmentId && typeof body.departmentId === 'string') {
    const dept = db.departments.find((d) => d.id === body.departmentId);
    if (dept) {
      item.departmentId = dept.id;
      item.departmentCode = dept.code;
      item.departmentNameTh = dept.nameTh;
      item.departmentNameJa = dept.nameJa;
      item.zone = dept.zone;
    }
  }
  if (typeof body.locationDetail === 'string') {
    item.locationDetail = body.locationDetail.trim().slice(0, 160);
  }
  if (body.criterionId !== undefined) {
    const cid = Number(body.criterionId);
    item.criterionId = Number.isFinite(cid) && cid >= 1 && cid <= 5 ? cid : null;
  }
  if (body.priority && ['low', 'medium', 'high'].includes(body.priority)) {
    item.priority = body.priority;
  }
  if (typeof body.problemTitle === 'string' && body.problemTitle.trim()) {
    item.problemTitle = body.problemTitle.trim().slice(0, 160);
  }
  if (typeof body.problemDescription === 'string') {
    item.problemDescription = body.problemDescription.trim().slice(0, 1000);
  }
  if (isIsoDate(body.reportedDate)) {
    item.reportedDate = body.reportedDate;
    item.year = Number(body.reportedDate.slice(0, 4));
    item.month = Number(body.reportedDate.slice(5, 7));
  }
  if (typeof body.reporterName === 'string' && body.reporterName.trim()) {
    item.reporterName = body.reporterName.trim().slice(0, 100);
  }
  if (Array.isArray(body.beforePhotos)) {
    item.beforePhotos = sanitizePhotosList(body.beforePhotos, 'before');
  }
  if (body.dueDate !== undefined) {
    item.dueDate = isIsoDate(body.dueDate) ? body.dueDate : null;
  }
  if (typeof body.solutionDescription === 'string') {
    item.solutionDescription = body.solutionDescription.trim().slice(0, 1000);
  }
  if (typeof body.preventiveAction === 'string') {
    item.preventiveAction = body.preventiveAction.trim().slice(0, 600);
  }
  if (body.resolvedDate !== undefined) {
    item.resolvedDate = isIsoDate(body.resolvedDate) ? body.resolvedDate : null;
  }
  if (typeof body.supervisorName === 'string') {
    item.supervisorName = body.supervisorName.trim().slice(0, 100);
  }
  if (Array.isArray(body.afterPhotos)) {
    item.afterPhotos = sanitizePhotosList(body.afterPhotos, 'after');
  }
  if (typeof body.executiveNote === 'string' && user.role === 'admin') {
    item.executiveNote = body.executiveNote.trim().slice(0, 600);
  }
  if (body.status && ['open', 'in_progress', 'resolved'].includes(body.status)) {
    item.status = body.status;
  } else if (item.afterPhotos.length > 0 && item.resolvedDate && item.status !== 'closed') {
    item.status = 'resolved';
  }
  item.updatedAt = new Date().toISOString();

  appendAuditLog({
    actorId: user.id,
    actorName: user.displayNameTh,
    actorRole: user.role,
    action: 'KAIZEN_UPDATED',
    target: `${item.caseCode} (${item.departmentCode})`,
    detail: `Updated Before/After case status=${item.status}, resolver=${item.supervisorName || '-'}.`,
  });
  saveDb();
  broadcastEvent('kaizen_changed', { id: item.id });
  res.json({ caseItem: item });
});

app.post('/api/kaizen/:id/review', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const item = db.kaizenCases.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Before/After record not found' });
    return;
  }
  const decision = req.body?.decision;
  if (decision !== 'closed' && decision !== 'in_progress') {
    res.status(400).json({ error: 'Decision must be closed or in_progress' });
    return;
  }
  const executiveNote =
    typeof req.body?.executiveNote === 'string' ? req.body.executiveNote.trim().slice(0, 600) : '';
  const now = new Date().toISOString();

  item.status = decision;
  item.executiveNote = executiveNote;
  if (decision === 'closed') {
    item.approvedBy = req.currentUser!.id;
    item.approvedByName = req.currentUser!.displayNameTh;
    item.approvedAt = now;
  } else {
    item.approvedBy = null;
    item.approvedByName = null;
    item.approvedAt = null;
  }
  item.updatedAt = now;

  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: decision === 'closed' ? 'KAIZEN_CLOSED' : 'KAIZEN_REOPENED',
    target: `${item.caseCode} (${item.departmentCode})`,
    detail: executiveNote || (decision === 'closed' ? 'Approved & closed case.' : 'Returned for follow-up.'),
  });
  saveDb();
  broadcastEvent('kaizen_changed', { id: item.id });
  res.json({ caseItem: item });
});

app.delete('/api/kaizen/:id', requireAdmin, (req: AuthRequest, res) => {
  const db = loadDb();
  const idx = db.kaizenCases.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Before/After record not found' });
    return;
  }
  const removed = db.kaizenCases.splice(idx, 1)[0];
  appendAuditLog({
    actorId: req.currentUser!.id,
    actorName: req.currentUser!.displayNameTh,
    actorRole: 'admin',
    action: 'KAIZEN_DELETED',
    target: `${removed.caseCode} (${removed.departmentCode})`,
    detail: `Deleted Before/After case: ${removed.problemTitle}.`,
  });
  saveDb();
  broadcastEvent('kaizen_changed', { id: removed.id });
  res.json({ ok: true });
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// ==========================================
// 7. Vite Dev Middleware / Production Static
// ==========================================
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`5S Audit Pro server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
