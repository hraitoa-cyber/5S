import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogEntry,
  Department,
  InspectionRecord,
  KaizenCase,
  PublicUser,
  SystemSettings,
  UserRole,
} from '../src/shared/types.ts';
import { computeGrade } from '../src/shared/types.ts';
import { hashPassword, maskEmpCode } from './security.ts';
import {
  ADMIN_ACCOUNT_ID,
  ADMIN_USERNAME,
  createSeedDepartments,
  DEFAULT_SETTINGS,
  DEPARTMENTS_SCHEMA_VERSION,
  SEED_AUDITOR_PROFILES,
  type StoredUser,
} from './seed.ts';

export interface DatabaseState {
  version: number;
  departmentsVersion?: number;
  users: StoredUser[];
  departments: Department[];
  inspections: InspectionRecord[];
  kaizenCases: KaizenCase[];
  auditLogs: AuditLogEntry[];
  settings: SystemSettings;
  adminClaimed: boolean;
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'store.json');

let state: DatabaseState | null = null;

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function createInitialState(): DatabaseState {
  const now = new Date().toISOString();
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();

  const users: StoredUser[] = [
    {
      id: ADMIN_ACCOUNT_ID,
      username: ADMIN_USERNAME,
      displayNameTh: 'ผู้ควบคุมระบบ (ANUCHA00)',
      displayNameJa: 'システム管理者 (ANUCHA00)',
      empCode: 'ADMIN',
      role: 'admin',
      passwordHash: envAdminPass ? hashPassword(envAdminPass) : '',
      active: true,
      mustChangePassword: false,
      lastLoginAt: null,
      createdAt: now,
    },
    ...SEED_AUDITOR_PROFILES.map((p, idx) => ({
      id: `auditor-${String(idx + 1).padStart(2, '0')}`,
      username: p.displayNameTh.replace(/\s+/g, ' ').trim(),
      displayNameTh: p.displayNameTh.replace(/\s+/g, ' ').trim(),
      displayNameJa: p.displayNameJa,
      empCode: p.empCode,
      role: 'auditor' as UserRole,
      passwordHash: hashPassword(p.empCode),
      active: true,
      mustChangePassword: false,
      lastLoginAt: null,
      createdAt: now,
    })),
  ];

  return {
    version: 1,
    departmentsVersion: DEPARTMENTS_SCHEMA_VERSION,
    users,
    departments: createSeedDepartments(),
    inspections: [],
    kaizenCases: [],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        timestamp: now,
        actorId: 'system',
        actorName: 'System',
        actorRole: 'system',
        action: 'SYSTEM_INIT',
        target: 'database',
        detail: 'Initialized 17 authorized auditors, ANUCHA00 admin account, and 42 plant departments (Zone A: 13, Zone B: 13, Zone C: 16).',
      },
    ],
    settings: { ...DEFAULT_SETTINGS },
    adminClaimed: Boolean(envAdminPass),
  };
}

export function loadDb(): DatabaseState {
  if (state) return state;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.departments)) {
        let dirty = false;
        if (!Array.isArray(parsed.kaizenCases)) {
          parsed.kaizenCases = [];
          dirty = true;
        }
        if ((parsed.departmentsVersion ?? 1) < DEPARTMENTS_SCHEMA_VERSION) {
          const freshDepts = createSeedDepartments();
          const byCode = new Map(freshDepts.map((d) => [d.code, d]));

          // Remap existing inspection and kaizen department references where codes match
          if (Array.isArray(parsed.inspections)) {
            parsed.inspections.forEach((rec) => {
              const matched = byCode.get(rec.departmentCode);
              if (matched) {
                rec.departmentId = matched.id;
                rec.departmentNameTh = matched.nameTh;
                rec.departmentNameJa = matched.nameJa;
                rec.zone = matched.zone;
              }
            });
          }
          if (Array.isArray(parsed.kaizenCases)) {
            parsed.kaizenCases.forEach((c) => {
              const matched = byCode.get(c.departmentCode);
              if (matched) {
                c.departmentId = matched.id;
                c.departmentNameTh = matched.nameTh;
                c.departmentNameJa = matched.nameJa;
                c.zone = matched.zone;
              }
            });
          }

          parsed.departments = freshDepts;
          parsed.departmentsVersion = DEPARTMENTS_SCHEMA_VERSION;
          parsed.auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
          parsed.auditLogs.unshift({
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            actorId: 'system',
            actorName: 'System',
            actorRole: 'system',
            action: 'DEPARTMENTS_UPDATED',
            target: 'departments',
            detail: 'Updated master department list to 42 departments (Zone A: 13, Zone B: 13, Zone C: 16).',
          });
          dirty = true;
        }
        state = parsed;
        if (dirty) saveDb();
        return state;
      }
    } catch (err) {
      console.error('Failed to read store.json, creating fresh state:', err);
    }
  }
  state = createInitialState();
  saveDb();
  return state;
}

export function saveDb(): void {
  if (!state) return;
  ensureDirs();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function isAdminSetupRequired(): boolean {
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  if (envAdminPass) return false;
  const db = loadDb();
  const admin = db.users.find((u) => u.id === ADMIN_ACCOUNT_ID);
  return !db.adminClaimed && (!admin || !admin.passwordHash);
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
  const db = loadDb();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  const db = loadDb();
  const auditCount = db.inspections.filter((i) => i.auditorId === user.id).length;
  return {
    id: user.id,
    username: user.username,
    displayNameTh: user.displayNameTh,
    displayNameJa: user.displayNameJa,
    empCodeMasked: user.role === 'admin' ? 'ADMIN' : maskEmpCode(user.empCode),
    role: user.role,
    active: user.active,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
    auditCount,
  };
}

export function generateDemoInspections(actorId: string, actorName: string): number {
  const db = loadDb();
  // Remove previous demo records first so clicking twice stays idempotent
  db.inspections = db.inspections.filter((rec) => !rec.isDemo);

  const activeDepts = db.departments.filter((d) => d.active);
  const auditors = db.users.filter((u) => u.role === 'auditor' && u.active);
  const year = db.settings.activeYear;
  const currentMonth = Math.min(12, Math.max(1, new Date().getMonth() + 1));
  const monthsToSeed = Math.max(6, Math.min(currentMonth, 12));

  const sampleRemarks = [
    'จัดวางอุปกรณ์เรียบร้อยดี ควรติดป้ายระบุจำนวนสูงสุดเพิ่ม',
    'พบคราบน้ำมันเล็กน้อยบริเวณใต้แท่นเครื่อง แจ้งทำความสะอาดแล้ว',
    'พื้นที่หน้าถังดับเพลิงโล่ง ชัดเจน ผ่านเกณฑ์ดีเยี่ยม',
    'เส้นตีขอบเขตพื้นที่ NG-X เริ่มซีดจาง แนะนำตีเส้นใหม่',
    'แยกโซน FG และ NG-O ได้ชัดเจน ปฏิบัติตามมาตรฐานสม่ำเสมอ',
  ];

  const sampleActions = [
    'ทาสีเส้นทางเดินและตีเส้นพื้นที่ NG-X ใหม่ภายในสิ้นเดือน',
    'เพิ่มตารางตรวจเช็กคราบน้ำมันประจำวันหน้าเครื่องจักร',
    'จัดทำป้ายชื่อจุดวางเครื่องมือแบบสองภาษา (TH/JA)',
    '',
  ];

  let added = 0;
  // Seed a realistic subset of departments across months
  const selectedDepts = activeDepts.slice(0, 14);
  for (let m = 1; m <= monthsToSeed; m++) {
    for (let dIdx = 0; dIdx < selectedDepts.length; dIdx++) {
      // Leave a couple un-inspected in the latest month to showcase pending coverage
      if (m === monthsToSeed && dIdx >= selectedDepts.length - 3) continue;
      const dept = selectedDepts[dIdx];
      const auditor = auditors[(m * 3 + dIdx) % auditors.length];
      // Deterministic gentle upward trend with occasional dips for decline alerts
      const baseWave = ((dIdx * 7 + m * 5) % 3) * 2;
      const isDip = m === monthsToSeed && (dIdx === 2 || dIdx === 6);
      const scoreValues: Array<2 | 4 | 6 | 8 | 10> = [1, 2, 3, 4, 5].map((cIdx) => {
        const raw = 6 + ((m + dIdx + cIdx) % 3 === 0 ? 2 : 0) + (baseWave >= 4 ? 2 : 0) - (isDip && cIdx <= 3 ? 2 : 0);
        const clamped = Math.min(10, Math.max(4, raw % 2 === 0 ? raw : raw - 1));
        return clamped as 2 | 4 | 6 | 8 | 10;
      });
      const totalScore = scoreValues.reduce((sum, s) => sum + s, 0);
      const grade = computeGrade(totalScore, db.settings.gradeThresholds);
      const day = String(Math.min(26, 4 + ((dIdx * 2 + m) % 21))).padStart(2, '0');
      const monthStr = String(m).padStart(2, '0');
      const isoDate = `${year}-${monthStr}-${day}`;
      const ts = new Date(`${isoDate}T09:30:00.000Z`).toISOString();
      const status = m === monthsToSeed && dIdx % 3 === 0 ? 'pending' : 'approved';

      db.inspections.push({
        id: crypto.randomUUID(),
        year,
        month: m,
        inspectionDate: isoDate,
        zone: dept.zone,
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentNameTh: dept.nameTh,
        departmentNameJa: dept.nameJa,
        auditorId: auditor.id,
        auditorNameTh: auditor.displayNameTh,
        auditorNameJa: auditor.displayNameJa,
        items: scoreValues.map((score, i) => ({
          criterionId: i + 1,
          score,
          remark: score <= 6 ? sampleRemarks[i] : '',
          photos: [],
        })),
        totalScore,
        grade,
        overallNote: totalScore >= 44 ? 'พื้นที่อยู่ในเกณฑ์ดีเยี่ยม รักษามาตรฐานต่อเนื่อง' : 'มีจุดที่ควรติดตามแก้ไขตามหมายเหตุรายข้อ',
        correctiveAction: totalScore < 42 ? sampleActions[(dIdx + m) % sampleActions.length] : '',
        dueDate: totalScore < 42 ? `${year}-${monthStr}-28` : null,
        signatureDataUrl: null,
        status,
        approvedBy: status === 'approved' ? ADMIN_ACCOUNT_ID : null,
        approvedByName: status === 'approved' ? 'ผู้ควบคุมระบบ (ANUCHA00)' : null,
        approvedAt: status === 'approved' ? ts : null,
        reviewComment: status === 'approved' ? 'ตรวจสอบข้อมูลครบถ้วน รับรองผลการประเมิน' : '',
        isDemo: true,
        createdAt: ts,
        updatedAt: ts,
      });
      added++;
    }
  }

  db.inspections.sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate) || b.createdAt.localeCompare(a.createdAt));

  appendAuditLog({
    actorId,
    actorName,
    actorRole: 'admin',
    action: 'DEMO_DATA_LOADED',
    target: 'inspections',
    detail: `Loaded ${added} sample inspections across ${monthsToSeed} months for demonstration.`,
  });

  saveDb();
  return added;
}

export function clearDemoInspections(actorId: string, actorName: string): number {
  const db = loadDb();
  const before = db.inspections.length;
  db.inspections = db.inspections.filter((rec) => !rec.isDemo);
  const removed = before - db.inspections.length;
  if (removed > 0) {
    appendAuditLog({
      actorId,
      actorName,
      actorRole: 'admin',
      action: 'DEMO_DATA_CLEARED',
      target: 'inspections',
      detail: `Removed ${removed} sample demonstration inspections.`,
    });
    saveDb();
  }
  return removed;
}
