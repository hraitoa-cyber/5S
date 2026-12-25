import type { AreaZone, Department, SystemSettings, UserRole } from '../src/shared/types.ts';
import { DEFAULT_GRADE_THRESHOLDS } from '../src/shared/types.ts';

export interface StoredUser {
  id: string;
  username: string;
  displayNameTh: string;
  displayNameJa: string;
  empCode: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export const ADMIN_ACCOUNT_ID = 'admin-anucha00';
export const ADMIN_USERNAME = 'ANUCHA00';

export const SEED_AUDITOR_PROFILES: Array<{
  empCode: string;
  displayNameTh: string;
  displayNameJa: string;
}> = [
  { empCode: '06717182', displayNameTh: 'นาย ชิเกะสึกุ มาเอะคาวะ', displayNameJa: '前川 茂次' },
  { empCode: '0340007', displayNameTh: 'นายพิสุทธ์ วิริยะนรอนันต์', displayNameJa: 'ピスット・ウィリヤナロナン' },
  { empCode: '0479765', displayNameTh: 'นายสรพงษ์ น้อยเสวก', displayNameJa: 'ソラポン・ノーイサウェーク' },
  { empCode: '05212814', displayNameTh: 'นายยิ่งใหญ่ สัปทนต์', displayNameJa: 'インヤイ・サッパトン' },
  { empCode: '5112589', displayNameTh: 'นายวินัย ชาคะริเวช', displayNameJa: 'ウィナイ・チャーカリウェート' },
  { empCode: '04810432', displayNameTh: 'นายวิทยา ค้ำคูณ', displayNameJa: 'ウィッタヤー・カムクーン' },
  { empCode: '0457595', displayNameTh: 'นายพินิจ พัดเพ็ชร', displayNameJa: 'ピニット・パットペット' },
  { empCode: '0403205', displayNameTh: 'น.ส.วงเดือน โสภารักษ์', displayNameJa: 'ウォンドゥアン・ソーパーラック' },
  { empCode: '05413485', displayNameTh: 'นายธีรภัทร ว่องไว', displayNameJa: 'ティーラパット・ウォンワイ' },
  { empCode: '436065', displayNameTh: 'นายชนะชน เอี่ยมสอาด', displayNameJa: 'チャナチョン・イアムサアート' },
  { empCode: '05112597', displayNameTh: 'นายประพนธ์ เจียมกรกต', displayNameJa: 'プラポン・ジアムコラコット' },
  { empCode: '06315144', displayNameTh: 'นายวิชิต หงษ์สระแก้ว', displayNameJa: 'ウィチット・ホンサケーオ' },
  { empCode: '0414435', displayNameTh: 'น.ส.ยุภา พวงดอกไม้', displayNameJa: 'ユパー・プアンドークマイ' },
  { empCode: '05011881', displayNameTh: 'นายไพศาล พรมสูงเนิน', displayNameJa: 'パイサーン・プロムスーンヌーン' },
  { empCode: '0457968', displayNameTh: 'นายรักธรรม สมบูรณ์', displayNameJa: 'ラックタム・ソンブーン' },
  { empCode: '05212867', displayNameTh: 'นายชุมพล จำปี', displayNameJa: 'チュムポン・ジャンピー' },
  { empCode: '06415548', displayNameTh: 'น.ส.มาลา ลาเสือ', displayNameJa: 'マーラー・ラースア' },
];

export const DEPARTMENTS_SCHEMA_VERSION = 2;

export const SEED_DEPARTMENTS: Array<{
  code: string;
  nameTh: string;
  nameJa: string;
  zone: AreaZone;
}> = [
  // Zone A (13 departments — from Image 3)
  { code: 'L07', nameTh: 'L07 AIR CONDITION', nameJa: 'L07 エアコン (AIR CONDITION)', zone: 'A' },
  { code: 'L08', nameTh: 'L08 HOME APP', nameJa: 'L08 家電 (HOME APP)', zone: 'A' },
  { code: 'L10', nameTh: 'L10 SHOP FITTING', nameJa: 'L10 店舗什器 (SHOP FITTING)', zone: 'A' },
  { code: 'L11', nameTh: 'L11 AIR CONDITION', nameJa: 'L11 エアコン (AIR CONDITION)', zone: 'A' },
  { code: 'L12', nameTh: 'L12 HOME APP', nameJa: 'L12 家電 (HOME APP)', zone: 'A' },
  { code: 'L13', nameTh: 'L13 EPOXY COATING', nameJa: 'L13 エポキシ塗装 (EPOXY COATING)', zone: 'A' },
  { code: 'L24', nameTh: 'L24 HOME APP', nameJa: 'L24 家電 (HOME APP)', zone: 'A' },
  { code: 'L25', nameTh: 'L25 PLATING', nameJa: 'L25 メッキ (PLATING)', zone: 'A' },
  { code: 'L28', nameTh: 'L28 AIR CONDITION', nameJa: 'L28 エアコン (AIR CONDITION)', zone: 'A' },
  { code: 'L29', nameTh: 'L29 EDP', nameJa: 'L29 電着塗装 (EDP)', zone: 'A' },
  { code: 'L61', nameTh: 'L61 CHEMICAL CONDITION', nameJa: 'L61 薬品管理 (CHEMICAL CONDITION)', zone: 'A' },
  { code: 'L34-2', nameTh: 'L34 WELDING(2)', nameJa: 'L34 溶接 (2) (WELDING 2)', zone: 'A' },
  { code: 'L55', nameTh: 'L55 STORE', nameJa: 'L55 ストア・資材庫 (STORE)', zone: 'A' },

  // Zone B (13 departments — from Image 2)
  { code: 'L04', nameTh: 'L04 TREATMENT', nameJa: 'L04 表面処理 (TREATMENT)', zone: 'B' },
  { code: 'L14', nameTh: 'L14 COATING 1.', nameJa: 'L14 塗装 1 (COATING 1)', zone: 'B' },
  { code: 'L16', nameTh: 'L16 ELECTROPOLISHING', nameJa: 'L16 電解研磨 (ELECTROPOLISHING)', zone: 'B' },
  { code: 'L17', nameTh: 'L17 PACKING', nameJa: 'L17 梱包 (PACKING)', zone: 'B' },
  { code: 'L23', nameTh: 'L23 COATING 2.', nameJa: 'L23 塗装 2 (COATING 2)', zone: 'B' },
  { code: 'L27', nameTh: 'L27 COATING 3.', nameJa: 'L27 塗装 3 (COATING 3)', zone: 'B' },
  { code: 'L32', nameTh: 'L32 COATING 4.', nameJa: 'L32 塗装 4 (COATING 4)', zone: 'B' },
  { code: 'L33', nameTh: 'L33 COATING 5.', nameJa: 'L33 塗装 5 (COATING 5)', zone: 'B' },
  { code: 'L54', nameTh: 'L54 JIG & MOLD', nameJa: 'L54 治具・金型 (JIG & MOLD)', zone: 'B' },
  { code: 'L51', nameTh: 'L51 SAMPLE', nameJa: 'L51 試作・サンプル (SAMPLE)', zone: 'B' },
  { code: 'L52', nameTh: 'L52 ENGINEERING', nameJa: 'L52 技術 (ENGINEERING)', zone: 'B' },
  { code: 'L53', nameTh: 'L53 WAREHOUSING', nameJa: 'L53 倉庫 (WAREHOUSING)', zone: 'B' },
  { code: 'JMM', nameTh: 'JIG & MOLD MAINTENANCE', nameJa: '治具・金型保全 (JIG & MOLD MAINTENANCE)', zone: 'B' },

  // Zone C (16 departments — from Image 1)
  { code: 'L01', nameTh: 'L01 WIRE CUTTING', nameJa: 'L01 ワイヤーカット (WIRE CUTTING)', zone: 'C' },
  { code: 'L02', nameTh: 'L02 CNC', nameJa: 'L02 CNC加工 (CNC)', zone: 'C' },
  { code: 'L03', nameTh: 'L03 PARTS', nameJa: 'L03 部品 (PARTS)', zone: 'C' },
  { code: 'L05', nameTh: 'L05 AIR CONDITION', nameJa: 'L05 エアコン (AIR CONDITION)', zone: 'C' },
  { code: 'L06', nameTh: 'L06 AIR CONDITION', nameJa: 'L06 エアコン (AIR CONDITION)', zone: 'C' },
  { code: 'L09', nameTh: 'L09 HOME APP', nameJa: 'L09 家電 (HOME APP)', zone: 'C' },
  { code: 'L15', nameTh: 'L15 SUS LINE', nameJa: 'L15 SUSライン (SUS LINE)', zone: 'C' },
  { code: 'L18', nameTh: 'L18 AIR CONDITION', nameJa: 'L18 エアコン (AIR CONDITION)', zone: 'C' },
  { code: 'L19', nameTh: 'L19 HOME APP', nameJa: 'L19 家電 (HOME APP)', zone: 'C' },
  { code: 'L20', nameTh: 'L20 AIR CONDITION', nameJa: 'L20 エアコン (AIR CONDITION)', zone: 'C' },
  { code: 'L21', nameTh: 'L21 SCH', nameJa: 'L21 SCH', zone: 'C' },
  { code: 'L22', nameTh: 'L22 AIR CONDITION', nameJa: 'L22 エアコン (AIR CONDITION)', zone: 'C' },
  { code: 'L26', nameTh: 'L26 HOME APP', nameJa: 'L26 家電 (HOME APP)', zone: 'C' },
  { code: 'L30', nameTh: 'L30 RINNAI', nameJa: 'L30 リンナイ (RINNAI)', zone: 'C' },
  { code: 'L31', nameTh: 'L31 GAS STOVE', nameJa: 'L31 ガスコンロ (GAS STOVE)', zone: 'C' },
  { code: 'L34-1', nameTh: 'L34 WELDING (1)', nameJa: 'L34 溶接 (1) (WELDING 1)', zone: 'C' },
];

export const DEFAULT_SETTINGS: SystemSettings = {
  systemTitleTh: 'ระบบตรวจประเมินกิจกรรม 5ส.',
  systemTitleJa: '5S監査・評価管理システム',
  companyName: 'Manufacturing Plant 5S Committee',
  activeYear: 2026,
  themePreset: 'steel',
  gradeThresholds: { ...DEFAULT_GRADE_THRESHOLDS },
  requirePhotoOnLowScore: true,
};

export function createSeedDepartments(): Department[] {
  return SEED_DEPARTMENTS.map((d, idx) => ({
    id: `dept-${String(idx + 1).padStart(3, '0')}`,
    code: d.code,
    nameTh: d.nameTh,
    nameJa: d.nameJa,
    zone: d.zone,
    active: true,
  }));
}
