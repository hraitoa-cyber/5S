import ExcelJS from 'exceljs';
import {
  computeKaizenDuration,
  FIVE_S_CRITERIA,
  THEME_PRESETS,
  type KaizenCase,
  type Lang,
  type SystemSettings,
} from '../shared/types';
import { getPhotoUrl } from './api';

async function fetchImageAsJpegBase64(filename: string): Promise<string | null> {
  try {
    const url = getPhotoUrl(filename);
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('decode error'));
        el.src = objUrl;
      });
      // Scale cleanly to crisp thumbnail for Excel embedding
      const maxW = 480;
      const maxH = 360;
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      return dataUrl.split(',')[1] ?? null;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

function statusLabel(status: KaizenCase['status'], lang: Lang): string {
  if (lang === 'ja') {
    if (status === 'closed') return '完了（承認済）';
    if (status === 'resolved') return '改善済（確認待）';
    if (status === 'in_progress') return '対応中';
    return '未対応';
  }
  if (status === 'closed') return 'ปิดงานแล้ว';
  if (status === 'resolved') return 'แก้ไขแล้ว (รอปิดงาน)';
  if (status === 'in_progress') return 'กำลังดำเนินการ';
  return 'รอแก้ไข';
}

function priorityLabel(p: KaizenCase['priority'], lang: Lang): string {
  if (lang === 'ja') return p === 'high' ? '緊急' : p === 'low' ? '低' : '中';
  return p === 'high' ? 'เร่งด่วน' : p === 'low' ? 'ต่ำ' : 'ปานกลาง';
}

function formatDateDisplay(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export async function exportKaizenExecutiveExcel(params: {
  cases: KaizenCase[];
  lang: Lang;
  settings: SystemSettings;
  year: number;
}): Promise<void> {
  const { cases, lang, settings, year } = params;
  const accentHex = (THEME_PRESETS[settings.themePreset]?.accent ?? '#1d4ed8')
    .replace('#', '')
    .toUpperCase();
  const accentArgb = `FF${accentHex}`;
  const darkSlateArgb = 'FF0F172A';
  const softBgArgb = 'FFF8FAFC';
  const borderColor = { argb: 'FFCBD5E1' };

  const wb = new ExcelJS.Workbook();
  wb.creator = settings.companyName;
  wb.created = new Date();
  wb.title = `5S Before-After Executive Report ${year}`;

  // ========================================================
  // SHEET 1: Detailed Before / After Report WITH Photos
  // ========================================================
  const ws = wb.addWorksheet('Before_After_Report', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  // Column widths
  ws.columns = [
    { key: 'code', width: 14 },
    { key: 'dept', width: 22 },
    { key: 'title', width: 28 },
    { key: 'beforeImg', width: 28 },
    { key: 'problem', width: 32 },
    { key: 'reporter', width: 20 },
    { key: 'afterImg', width: 28 },
    { key: 'solution', width: 32 },
    { key: 'supervisor', width: 20 },
    { key: 'duration', width: 15 },
    { key: 'status', width: 17 },
  ];

  // Title banner
  ws.mergeCells('A1:K1');
  const titleCell = ws.getCell('A1');
  titleCell.value =
    lang === 'th'
      ? `รายงานเปรียบเทียบก่อน–หลังปรับปรุง 5ส. (Before / After Executive Report) — ปี ${year} (พ.ศ. ${year + 543})`
      : `5S 改善前後比較レポート（役員提出用 Before / After）— ${year}年`;
  titleCell.font = { name: 'Tahoma', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: darkSlateArgb } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 34;

  // Subtitle / Meta row
  ws.mergeCells('A2:K2');
  const subCell = ws.getCell('A2');
  const todayStr = new Date().toLocaleDateString(lang === 'th' ? 'th-TH' : 'ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  subCell.value =
    lang === 'th'
      ? `${settings.companyName}  |  วันที่จัดทำรายงาน: ${todayStr}  |  จำนวนรายการทั้งหมด: ${cases.length} รายการ`
      : `${settings.companyName}  |  作成日: ${todayStr}  |  対象件数: ${cases.length} 件`;
  subCell.font = { name: 'Tahoma', size: 10, color: { argb: 'FFE2E8F0' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: accentArgb } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 22;

  // KPI strip
  const totalCount = cases.length;
  const doneCount = cases.filter((c) => c.status === 'resolved' || c.status === 'closed').length;
  const pendingCount = totalCount - doneCount;
  const overdueCount = cases.filter((c) => computeKaizenDuration(c).isOverdue).length;
  const completedDurations = cases
    .filter((c) => c.resolvedDate)
    .map((c) => computeKaizenDuration(c).durationDays)
    .filter((d): d is number => d !== null);
  const avgDays =
    completedDurations.length > 0
      ? Math.round((completedDurations.reduce((a, b) => a + b, 0) / completedDurations.length) * 10) / 10
      : 0;

  ws.getRow(3).height = 8; // breathing space

  const kpiCells: Array<[string, string, string]> = [
    ['A4:B4', lang === 'th' ? 'ทั้งหมด' : '総件数', `${totalCount}`],
    ['C4:D4', lang === 'th' ? 'แก้ไขเสร็จ / ปิดงาน' : '完了・改善済', `${doneCount} (${totalCount ? Math.round((doneCount / totalCount) * 100) : 0}%)`],
    ['E4:F4', lang === 'th' ? 'รอแก้ไข / กำลังทำ' : '対応中・未対応', `${pendingCount}`],
    ['G4:H4', lang === 'th' ? 'เกินกำหนด' : '期限超過', `${overdueCount}`],
    ['I4:K4', lang === 'th' ? 'ระยะเวลาแก้ไขเฉลี่ย' : '平均対応日数', `${avgDays} ${lang === 'th' ? 'วัน' : '日'}`],
  ];
  for (const [range, label, val] of kpiCells) {
    ws.mergeCells(range);
    const cell = ws.getCell(range.split(':')[0]);
    cell.value = `${label}:  ${val}`;
    cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: darkSlateArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: softBgArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: borderColor },
      left: { style: 'thin', color: borderColor },
      bottom: { style: 'medium', color: { argb: accentArgb } },
      right: { style: 'thin', color: borderColor },
    };
  }
  ws.getRow(4).height = 26;
  ws.getRow(5).height = 8;

  // Table Headers (row 6)
  const headers =
    lang === 'th'
      ? [
          'รหัส',
          'แผนก / โซน',
          'หัวข้อปัญหา / ตำแหน่ง',
          'ภาพก่อนปรับปรุง\n(Before)',
          'คำอธิบายปัญหา',
          'ผู้รายงานปัญหา /\nวันเดือนปี',
          'ภาพหลังปรับปรุง\n(After)',
          'คำอธิบายการแก้ไข /\nป้องกันเกิดซ้ำ',
          'หัวหน้างานผู้แก้ไข /\nวันเดือนปี',
          'ระยะเวลา\n(วัน)',
          'สถานะ /\nกำหนดเสร็จ',
        ]
      : [
          '管理No.',
          '部署 / エリア',
          '問題件名 / 発生箇所',
          '改善前写真\n(Before)',
          '問題内容の説明',
          '報告者 /\n報告年月日',
          '改善後写真\n(After)',
          '対策説明 /\n再発防止策',
          '現場監督・対策者 /\n完了年月日',
          '所要期間\n(日)',
          '状態 /\n完了予定',
        ];

  const headerRow = ws.getRow(6);
  headers.forEach((h, i) => {
    const c = headerRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      // Slight semantic distinction: Before (slate/amber tint) vs After (emerald tint)
      fgColor: {
        argb: i === 3 || i === 4 || i === 5 ? 'FF9A3412' : i === 6 || i === 7 || i === 8 ? 'FF065F46' : darkSlateArgb,
      },
    };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF475569' } },
    };
  });
  headerRow.height = 36;

  // Data Rows (with embedded Before & After photos!)
  for (let idx = 0; idx < cases.length; idx++) {
    const item = cases[idx];
    const rowIdx = 7 + idx;
    const row = ws.getRow(rowIdx);
    const dur = computeKaizenDuration(item);
    const criterion = item.criterionId
      ? FIVE_S_CRITERIA.find((c) => c.id === item.criterionId)
      : null;

    const bgColor = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    const hasPhoto = item.beforePhotos.length > 0 || item.afterPhotos.length > 0;
    row.height = hasPhoto ? 126 : 64;

    const deptText = `${item.departmentCode} (Zone ${item.zone})\n${
      lang === 'th' ? item.departmentNameTh : item.departmentNameJa
    }`;
    const titleText = `${item.problemTitle}${item.locationDetail ? `\n[${item.locationDetail}]` : ''}${
      criterion ? `\n${criterion.code}: ${lang === 'th' ? criterion.pillarTh : criterion.pillarJa}` : ''
    }\n${lang === 'th' ? 'ระดับ' : '重要度'}: ${priorityLabel(item.priority, lang)}`;
    const reporterText = `${item.reporterName}\n${formatDateDisplay(item.reportedDate)}`;
    const solutionText = `${item.solutionDescription || '-'}${
      item.preventiveAction
        ? `\n\n${lang === 'th' ? 'ป้องกันเกิดซ้ำ' : '再発防止'}: ${item.preventiveAction}`
        : ''
    }`;
    const supervisorText = item.supervisorName
      ? `${item.supervisorName}\n${formatDateDisplay(item.resolvedDate)}`
      : `-`;
    const durationText =
      dur.durationDays !== null
        ? `${dur.durationDays} ${lang === 'th' ? 'วัน' : '日'}${
            item.resolvedDate
              ? dur.isOnTime === true
                ? lang === 'th'
                  ? '\n(ตรงเวลา)'
                  : '\n(期限内)'
                : dur.isOnTime === false
                  ? lang === 'th'
                    ? '\n(ล่าช้า)'
                    : '\n(遅延)'
                  : ''
              : dur.isOverdue
                ? lang === 'th'
                  ? '\n(เกินกำหนด)'
                  : '\n(超過)'
                : lang === 'th'
                  ? '\n(ดำเนินการอยู่)'
                  : '\n(進行中)'
          }`
        : '-';
    const statusText = `${statusLabel(item.status, lang)}${
      item.dueDate ? `\n${lang === 'th' ? 'กำหนด' : '期限'}: ${formatDateDisplay(item.dueDate)}` : ''
    }`;

    const values = [
      item.caseCode,
      deptText,
      titleText,
      '', // Before photo cell
      item.problemDescription || '-',
      reporterText,
      '', // After photo cell
      solutionText,
      supervisorText,
      durationText,
      statusText,
    ];

    values.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = {
        name: 'Tahoma',
        size: 9.5,
        bold: cIdx === 0 || cIdx === 9,
        color: {
          argb:
            cIdx === 9 && dur.isOverdue
              ? 'FFDC2626'
              : cIdx === 10 && (item.status === 'closed' || item.status === 'resolved')
                ? 'FF047857'
                : 'FF1E293B',
        },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      cell.alignment = {
        vertical: cIdx === 3 || cIdx === 6 ? 'middle' : 'top',
        horizontal: cIdx === 0 || cIdx === 5 || cIdx === 8 || cIdx === 9 || cIdx === 10 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: borderColor },
        left: { style: 'thin', color: borderColor },
        bottom: { style: 'thin', color: borderColor },
        right: { style: 'thin', color: borderColor },
      };
    });

    // Embed Before image (first photo)
    if (item.beforePhotos.length > 0) {
      const base64 = await fetchImageAsJpegBase64(item.beforePhotos[0].filename);
      if (base64) {
        const imgId = wb.addImage({ base64, extension: 'jpeg' });
        ws.addImage(imgId, {
          tl: { col: 3.06, row: rowIdx - 1 + 0.08 },
          ext: { width: 178, height: 144 },
        });
      } else {
        row.getCell(4).value = `[${item.beforePhotos.length} ${lang === 'th' ? 'ภาพ' : '枚'}]`;
      }
    } else {
      row.getCell(4).value = lang === 'th' ? 'ไม่มีภาพ' : '写真なし';
      row.getCell(4).font = { name: 'Tahoma', size: 9, italic: true, color: { argb: 'FF94A3B8' } };
      row.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
    }

    // Embed After image (first photo)
    if (item.afterPhotos.length > 0) {
      const base64 = await fetchImageAsJpegBase64(item.afterPhotos[0].filename);
      if (base64) {
        const imgId = wb.addImage({ base64, extension: 'jpeg' });
        ws.addImage(imgId, {
          tl: { col: 6.06, row: rowIdx - 1 + 0.08 },
          ext: { width: 178, height: 144 },
        });
      } else {
        row.getCell(7).value = `[${item.afterPhotos.length} ${lang === 'th' ? 'ภาพ' : '枚'}]`;
      }
    } else {
      row.getCell(7).value = lang === 'th' ? 'รอภาพ After' : '未登録';
      row.getCell(7).font = { name: 'Tahoma', size: 9, italic: true, color: { argb: 'FF94A3B8' } };
      row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
    }
  }

  // ========================================================
  // SHEET 2: Department Executive Summary
  // ========================================================
  const wsSum = wb.addWorksheet('Executive_Summary', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 },
  });
  wsSum.columns = [
    { width: 14 },
    { width: 32 },
    { width: 10 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
  ];

  wsSum.mergeCells('A1:H1');
  const sumTitle = wsSum.getCell('A1');
  sumTitle.value =
    lang === 'th'
      ? `สรุปภาพรวมการปรับปรุง Before / After แยกตามแผนก (${year})`
      : `部署別 Before / After 改善集計サマリー (${year}年)`;
  sumTitle.font = { name: 'Tahoma', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  sumTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: darkSlateArgb } };
  sumTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsSum.getRow(1).height = 32;

  const sumHeaders =
    lang === 'th'
      ? ['รหัส', 'แผนก', 'โซน', 'ทั้งหมด', 'ปิด/แก้ไขแล้ว', 'ค้างแก้ไข', 'อัตราปิดงาน', 'เฉลี่ย (วัน)']
      : ['コード', '部署名', 'エリア', '総件数', '完了・改善済', '未完了', '完了率', '平均日数'];
  const sumHeaderRow = wsSum.getRow(3);
  sumHeaders.forEach((h, i) => {
    const c = sumHeaderRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: accentArgb } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = {
      top: { style: 'thin', color: borderColor },
      left: { style: 'thin', color: borderColor },
      bottom: { style: 'medium', color: { argb: darkSlateArgb } },
      right: { style: 'thin', color: borderColor },
    };
  });
  sumHeaderRow.height = 26;

  // Group by department
  const byDept = new Map<string, KaizenCase[]>();
  cases.forEach((c) => {
    const arr = byDept.get(c.departmentId) ?? [];
    arr.push(c);
    byDept.set(c.departmentId, arr);
  });

  let sRow = 4;
  byDept.forEach((arr) => {
    const first = arr[0];
    const done = arr.filter((c) => c.status === 'resolved' || c.status === 'closed').length;
    const open = arr.length - done;
    const rate = arr.length > 0 ? done / arr.length : 0;
    const durs = arr
      .filter((c) => c.resolvedDate)
      .map((c) => computeKaizenDuration(c).durationDays)
      .filter((d): d is number => d !== null);
    const avg = durs.length > 0 ? Math.round((durs.reduce((a, b) => a + b, 0) / durs.length) * 10) / 10 : '-';

    const row = wsSum.getRow(sRow);
    const rowVals = [
      first.departmentCode,
      lang === 'th' ? first.departmentNameTh : first.departmentNameJa,
      first.zone,
      arr.length,
      done,
      open,
      rate,
      avg,
    ];
    rowVals.forEach((val, i) => {
      const c = row.getCell(i + 1);
      c.value = val;
      c.font = { name: 'Tahoma', size: 10, color: { argb: 'FF1E293B' } };
      if (i === 6) c.numFmt = '0.0%';
      c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'left' : 'center' };
      c.border = {
        top: { style: 'thin', color: borderColor },
        left: { style: 'thin', color: borderColor },
        bottom: { style: 'thin', color: borderColor },
        right: { style: 'thin', color: borderColor },
      };
    });
    row.height = 22;
    sRow++;
  });

  // Trigger browser download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `5S_Before_After_Report_${year}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(downloadUrl);
}
