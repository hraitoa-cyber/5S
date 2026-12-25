export type Lang = 'th' | 'ja';
export type UserRole = 'auditor' | 'admin';
export type AreaZone = 'A' | 'B' | 'C';
export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E';
export type InspectionStatus = 'pending' | 'approved' | 'returned';
export type PhotoKind = 'evidence' | 'before' | 'after';
export type ThemePresetId = 'steel' | 'emerald' | 'slate' | 'indigo' | 'teal' | 'amber';

export interface ThemePreset {
  id: ThemePresetId;
  labelTh: string;
  labelJa: string;
  accent: string;
  hover: string;
  soft: string;
  ring: string;
}

export const THEME_PRESETS: Record<ThemePresetId, ThemePreset> = {
  steel: {
    id: 'steel',
    labelTh: 'น้ำเงินอุตสาหกรรม',
    labelJa: 'インダストリアルブルー',
    accent: '#1d4ed8',
    hover: '#1e40af',
    soft: '#eff6ff',
    ring: 'rgba(29, 78, 216, 0.2)',
  },
  emerald: {
    id: 'emerald',
    labelTh: 'เขียวมรกตคุณภาพ',
    labelJa: 'エメラルドグリーン',
    accent: '#047857',
    hover: '#065f46',
    soft: '#ecfdf5',
    ring: 'rgba(4, 120, 87, 0.2)',
  },
  teal: {
    id: 'teal',
    labelTh: 'เขียวน้ำทะเล',
    labelJa: 'ティール',
    accent: '#0f766e',
    hover: '#115e59',
    soft: '#f0fdfa',
    ring: 'rgba(15, 118, 110, 0.2)',
  },
  indigo: {
    id: 'indigo',
    labelTh: 'ครามมาตรฐาน',
    labelJa: 'インディゴ',
    accent: '#4338ca',
    hover: '#3730a3',
    soft: '#eef2ff',
    ring: 'rgba(67, 56, 202, 0.2)',
  },
  slate: {
    id: 'slate',
    labelTh: 'เทาเข้มมืออาชีพ',
    labelJa: 'スレートグレー',
    accent: '#334155',
    hover: '#1e293b',
    soft: '#f1f5f9',
    ring: 'rgba(51, 65, 85, 0.2)',
  },
  amber: {
    id: 'amber',
    labelTh: 'อำพันความปลอดภัย',
    labelJa: 'アンバー',
    accent: '#b45309',
    hover: '#92400e',
    soft: '#fffbeb',
    ring: 'rgba(180, 83, 9, 0.2)',
  },
};

export interface ScoreLevel {
  value: 2 | 4 | 6 | 8 | 10;
  labelEn: string;
  labelTh: string;
  labelJa: string;
  descTh: string;
  descJa: string;
}

export const SCORE_LEVELS: ScoreLevel[] = [
  {
    value: 2,
    labelEn: 'Very bad',
    labelTh: 'แย่มาก',
    labelJa: '非常に悪い',
    descTh: 'ไม่เป็นไปตามมาตรฐานอย่างชัดเจน',
    descJa: '基準から大きく逸脱している',
  },
  {
    value: 4,
    labelEn: 'Bad',
    labelTh: 'แย่',
    labelJa: '悪い',
    descTh: 'พบข้อบกพร่องหลายจุด ต้องแก้ไขเร่งด่วน',
    descJa: '複数の不備があり早急な改善が必要',
  },
  {
    value: 6,
    labelEn: 'Medium',
    labelTh: 'ปานกลาง',
    labelJa: '普通',
    descTh: 'อยู่ในระดับพอใช้ ควรปรับปรุงให้ดีขึ้น',
    descJa: '概ね問題ないが改善の余地あり',
  },
  {
    value: 8,
    labelEn: 'Good',
    labelTh: 'ดี',
    labelJa: '良い',
    descTh: 'เรียบร้อยตามมาตรฐาน มีจุดเล็กน้อย',
    descJa: '基準どおり良好に維持されている',
  },
  {
    value: 10,
    labelEn: 'Very good',
    labelTh: 'ดีมาก',
    labelJa: '非常に良い',
    descTh: 'ดีเยี่ยม เป็นแบบอย่างให้แผนกอื่นได้',
    descJa: '模範的な状態が維持されている',
  },
];

export interface CriterionDef {
  id: number;
  code: string;
  titleTh: string;
  titleJa: string;
  detailTh: string;
  detailJa: string;
  pillarTh: string;
  pillarJa: string;
}

export const FIVE_S_CRITERIA: CriterionDef[] = [
  {
    id: 1,
    code: 'C1',
    titleTh: 'การกำหนดพื้นที่จัดวางและป้ายชี้บ่งสิ่งของ',
    titleJa: '置き場の設定と表示標識',
    detailTh: 'มีการตีเส้นกำหนดพื้นที่วางชัดเจน ติดป้ายชื่อ/จำนวน/ผู้รับผิดชอบครบถ้วน',
    detailJa: '区画線・番地表示・数量表示・管理責任者表示が明確で整っている',
    pillarTh: 'ส2 สะดวก',
    pillarJa: '整頓',
  },
  {
    id: 2,
    code: 'C2',
    titleTh: 'ความสะอาดของพื้นที่ทำงาน',
    titleJa: '作業エリアの清掃状態',
    detailTh: 'พื้น โต๊ะ ชั้นวาง และผนังปราศจากฝุ่น คราบน้ำมัน เศษขยะ และสิ่งของไม่จำเป็น',
    detailJa: '床・作業台・棚・壁にゴミ、油汚れ、不要物がない',
    pillarTh: 'ส3 สะอาด',
    pillarJa: '清掃',
  },
  {
    id: 3,
    code: 'C3',
    titleTh: 'ความสะอาดและความพร้อมใช้งานของเครื่องจักรและอุปกรณ์',
    titleJa: '機械・設備の清掃と稼働準備',
    detailTh: 'เครื่องจักร เครื่องมือ และอุปกรณ์อยู่ในสภาพสะอาด ตรวจสอบง่าย ไม่มีรอยรั่วซึม',
    detailJa: '機械・工具・備品が清掃され、点検しやすく、油漏れや異常がない',
    pillarTh: 'ส3-ส4 สะอาด/สุขลักษณะ',
    pillarJa: '清掃・清潔',
  },
  {
    id: 4,
    code: 'C4',
    titleTh: 'การไม่มีสิ่งกีดขวางบริเวณถังดับเพลิงและตู้ควบคุมไฟฟ้า',
    titleJa: '消火器・分電盤周辺の障害物なし',
    detailTh: 'พื้นที่หน้าถังดับเพลิง ตู้ไฟ สวิตช์ฉุกเฉิน เปิดโล่ง เข้าถึงได้ทันที ไม่มีของวางทับ',
    detailJa: '消火器・分電盤・非常停止周辺に障害物がなく、即時アクセス可能',
    pillarTh: 'ความปลอดภัย',
    pillarJa: '安全',
  },
  {
    id: 5,
    code: 'C5',
    titleTh: 'สภาพเส้นทางเดินและพื้นที่ NG-O, NG-X, FG',
    titleJa: '通路およびNG-O・NG-X・FGエリアの状態',
    detailTh: 'เส้นทางเดินคมชัดไม่หลุดลอก ไม่มีสิ่งกีดขวาง และแยกโซน NG-O / NG-X / FG ชัดเจน',
    detailJa: '通路ラインが鮮明で障害物がなく、NG-O・NG-X・FGの識別が明確',
    pillarTh: 'ส1-ส5 วินัย/มาตรฐาน',
    pillarJa: '整理・躾',
  },
];

export interface GradeThresholds {
  A: number;
  B: number;
  C: number;
  D: number;
}

export const DEFAULT_GRADE_THRESHOLDS: GradeThresholds = {
  A: 45,
  B: 38,
  C: 30,
  D: 20,
};

export function computeGrade(totalScore: number, thresholds: GradeThresholds = DEFAULT_GRADE_THRESHOLDS): GradeLetter {
  if (totalScore >= thresholds.A) return 'A';
  if (totalScore >= thresholds.B) return 'B';
  if (totalScore >= thresholds.C) return 'C';
  if (totalScore >= thresholds.D) return 'D';
  return 'E';
}

export interface GradeMeta {
  letter: GradeLetter;
  labelTh: string;
  labelJa: string;
  textClass: string;
  bgClass: string;
  hex: string;
}

export const GRADE_META: Record<GradeLetter, GradeMeta> = {
  A: {
    letter: 'A',
    labelTh: 'ดีเยี่ยม',
    labelJa: '優秀',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    hex: '#059669',
  },
  B: {
    letter: 'B',
    labelTh: 'ดี',
    labelJa: '良好',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    hex: '#2563eb',
  },
  C: {
    letter: 'C',
    labelTh: 'ปานกลาง',
    labelJa: '普通',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    hex: '#d97706',
  },
  D: {
    letter: 'D',
    labelTh: 'ต้องปรับปรุง',
    labelJa: '要改善',
    textClass: 'text-orange-700',
    bgClass: 'bg-orange-50',
    hex: '#ea580c',
  },
  E: {
    letter: 'E',
    labelTh: 'เร่งด่วน',
    labelJa: '緊急改善',
    textClass: 'text-red-700',
    bgClass: 'bg-red-50',
    hex: '#dc2626',
  },
};

export interface PublicUser {
  id: string;
  username: string;
  displayNameTh: string;
  displayNameJa: string;
  empCodeMasked: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  auditCount: number;
}

export interface Department {
  id: string;
  code: string;
  nameTh: string;
  nameJa: string;
  zone: AreaZone;
  active: boolean;
}

export interface InspectionPhoto {
  id: string;
  filename: string;
  kind: PhotoKind;
  caption: string;
  uploadedAt: string;
}

export interface InspectionItemScore {
  criterionId: number;
  score: 2 | 4 | 6 | 8 | 10;
  remark: string;
  photos: InspectionPhoto[];
}

export interface InspectionRecord {
  id: string;
  year: number;
  month: number; // 1-12
  inspectionDate: string; // YYYY-MM-DD
  zone: AreaZone;
  departmentId: string;
  departmentCode: string;
  departmentNameTh: string;
  departmentNameJa: string;
  auditorId: string;
  auditorNameTh: string;
  auditorNameJa: string;
  items: InspectionItemScore[];
  totalScore: number;
  grade: GradeLetter;
  overallNote: string;
  correctiveAction: string;
  dueDate: string | null;
  signatureDataUrl: string | null;
  status: InspectionStatus;
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  reviewComment: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SystemSettings {
  systemTitleTh: string;
  systemTitleJa: string;
  companyName: string;
  activeYear: number;
  themePreset: ThemePresetId;
  gradeThresholds: GradeThresholds;
  requirePhotoOnLowScore: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  target: string;
  detail: string;
}

export interface PublicBootstrapInfo {
  systemTitleTh: string;
  systemTitleJa: string;
  companyName: string;
  activeYear: number;
  themePreset: ThemePresetId;
  adminSetupRequired: boolean;
  auditorNames: Array<{
    id: string;
    username: string;
    displayNameTh: string;
    displayNameJa: string;
    active: boolean;
  }>;
}

export type KaizenStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type KaizenPriority = 'low' | 'medium' | 'high';

export interface KaizenCase {
  id: string;
  caseCode: string; // e.g., KZ-2026-001
  year: number;
  month: number;
  zone: AreaZone;
  departmentId: string;
  departmentCode: string;
  departmentNameTh: string;
  departmentNameJa: string;
  locationDetail: string;
  criterionId: number | null;
  linkedInspectionId: string | null;
  priority: KaizenPriority;
  status: KaizenStatus;

  // Before (Problem Report)
  problemTitle: string;
  problemDescription: string;
  reportedDate: string; // YYYY-MM-DD
  reporterId: string;
  reporterName: string;
  beforePhotos: InspectionPhoto[];

  // Target Timeline
  dueDate: string | null; // YYYY-MM-DD

  // After (Supervisor Resolution)
  solutionDescription: string;
  preventiveAction: string;
  resolvedDate: string | null; // YYYY-MM-DD
  supervisorName: string;
  afterPhotos: InspectionPhoto[];

  // Approval / Closing
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  executiveNote: string;

  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export function daysBetweenIso(startIso: string, endIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return null;
  }
  const start = new Date(`${startIso}T00:00:00Z`).getTime();
  const end = new Date(`${endIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

export function computeKaizenDuration(item: Pick<KaizenCase, 'reportedDate' | 'dueDate' | 'resolvedDate' | 'status'>): {
  durationDays: number | null;
  isOverdue: boolean;
  isOnTime: boolean | null;
} {
  const todayIso = new Date().toISOString().slice(0, 10);
  if (item.resolvedDate) {
    const days = daysBetweenIso(item.reportedDate, item.resolvedDate);
    const isOnTime = item.dueDate ? item.resolvedDate <= item.dueDate : null;
    return { durationDays: days !== null ? Math.max(0, days) : null, isOverdue: false, isOnTime };
  }
  const elapsed = daysBetweenIso(item.reportedDate, todayIso);
  const overdue = Boolean(item.dueDate && todayIso > item.dueDate && item.status !== 'closed');
  return { durationDays: elapsed !== null ? Math.max(0, elapsed) : null, isOverdue: overdue, isOnTime: null };
}
