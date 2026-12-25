import * as XLSX from 'xlsx';
import {
  computeGrade,
  FIVE_S_CRITERIA,
  type Department,
  type GradeThresholds,
  type InspectionRecord,
  type Lang,
} from '../shared/types';
import { MONTHS_SHORT } from './i18n';

export function exportFiveSWorkbook(params: {
  lang: Lang;
  year: number;
  selectedMonth: number;
  departments: Department[];
  inspections: InspectionRecord[];
  thresholds: GradeThresholds;
  companyName: string;
}): void {
  const { lang, year, selectedMonth, departments, inspections, thresholds, companyName } = params;
  const monthNames = MONTHS_SHORT[lang];
  const yearRecords = inspections.filter((r) => r.year === year);
  const monthRecords = yearRecords.filter((r) => r.month === selectedMonth);

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `5S Audit Report ${year}`,
    Author: companyName,
    CreatedDate: new Date(),
  };

  // Sheet 1: Monthly Summary
  const monthlyRows = departments
    .filter((d) => d.active)
    .map((dept) => {
      const deptRecs = monthRecords.filter((r) => r.departmentId === dept.id);
      const latest = deptRecs[0];
      return {
        [lang === 'th' ? 'รหัสแผนก' : '部署コード']: dept.code,
        [lang === 'th' ? 'ชื่อแผนก (TH)' : '部署名 (TH)']: dept.nameTh,
        [lang === 'th' ? 'ชื่อแผนก (JA)' : '部署名 (JA)']: dept.nameJa,
        [lang === 'th' ? 'โซน' : 'エリア']: dept.zone,
        [lang === 'th' ? 'สถานะการตรวจ' : '実施状態']: latest
          ? lang === 'th'
            ? 'ตรวจแล้ว'
            : '監査済'
          : lang === 'th'
            ? 'ยังไม่ตรวจ'
            : '未実施',
        [lang === 'th' ? 'วันที่ตรวจ' : '監査日']: latest?.inspectionDate ?? '',
        [lang === 'th' ? 'คะแนนรวม (/50)' : '合計点 (/50)']: latest?.totalScore ?? '',
        [lang === 'th' ? 'เกรด' : 'ランク']: latest?.grade ?? '',
        [lang === 'th' ? 'ผู้ตรวจประเมิน' : '監査員']: latest
          ? lang === 'th'
            ? latest.auditorNameTh
            : latest.auditorNameJa
          : '',
        [lang === 'th' ? 'สถานะรับรอง' : '承認状態']: latest
          ? latest.status === 'approved'
            ? lang === 'th'
              ? 'รับรองแล้ว'
              : '承認済'
            : latest.status === 'returned'
              ? lang === 'th'
                ? 'ส่งกลับแก้ไข'
                : '差戻し'
              : lang === 'th'
                ? 'รอรับรอง'
                : '承認待ち'
          : '',
        [lang === 'th' ? 'ข้อเสนอแนะแก้ไข' : '改善提案']: latest?.correctiveAction ?? '',
      };
    });

  const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
  XLSX.utils.book_append_sheet(wb, wsMonthly, `Month_${String(selectedMonth).padStart(2, '0')}`);

  // Sheet 2: Annual 12-Month Matrix
  const annualRows = departments
    .filter((d) => d.active)
    .map((dept) => {
      const row: Record<string, string | number> = {
        [lang === 'th' ? 'รหัส' : 'コード']: dept.code,
        [lang === 'th' ? 'แผนก' : '部署']: lang === 'th' ? dept.nameTh : dept.nameJa,
        [lang === 'th' ? 'โซน' : 'エリア']: dept.zone,
      };
      const scores: number[] = [];
      for (let m = 1; m <= 12; m++) {
        const recs = yearRecords.filter((r) => r.departmentId === dept.id && r.month === m);
        if (recs.length > 0) {
          const avg = Math.round((recs.reduce((s, r) => s + r.totalScore, 0) / recs.length) * 10) / 10;
          row[monthNames[m - 1]] = avg;
          scores.push(avg);
        } else {
          row[monthNames[m - 1]] = '';
        }
      }
      if (scores.length > 0) {
        const annualAvg = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
        row[lang === 'th' ? 'เฉลี่ยทั้งปี' : '年間平均'] = annualAvg;
        row[lang === 'th' ? 'เกรดเฉลี่ย' : '年間ランク'] = computeGrade(annualAvg, thresholds);
      } else {
        row[lang === 'th' ? 'เฉลี่ยทั้งปี' : '年間平均'] = '';
        row[lang === 'th' ? 'เกรดเฉลี่ย' : '年間ランク'] = '';
      }
      return row;
    });

  const wsAnnual = XLSX.utils.json_to_sheet(annualRows);
  XLSX.utils.book_append_sheet(wb, wsAnnual, `Annual_${year}`);

  // Sheet 3: Detailed Item Scores
  const detailRows = yearRecords.map((rec) => {
    const photoCount = rec.items.reduce((sum, it) => sum + it.photos.length, 0);
    const obj: Record<string, string | number> = {
      [lang === 'th' ? 'วันที่ตรวจ' : '監査日']: rec.inspectionDate,
      [lang === 'th' ? 'เดือน' : '月']: monthNames[rec.month - 1],
      [lang === 'th' ? 'โซน' : 'エリア']: rec.zone,
      [lang === 'th' ? 'รหัสแผนก' : '部署コード']: rec.departmentCode,
      [lang === 'th' ? 'แผนก' : '部署']: lang === 'th' ? rec.departmentNameTh : rec.departmentNameJa,
      [lang === 'th' ? 'ผู้ตรวจ' : '監査員']: lang === 'th' ? rec.auditorNameTh : rec.auditorNameJa,
    };
    FIVE_S_CRITERIA.forEach((c) => {
      const item = rec.items.find((it) => it.criterionId === c.id);
      obj[`${c.code}`] = item?.score ?? '';
    });
    obj[lang === 'th' ? 'คะแนนรวม' : '合計'] = rec.totalScore;
    obj[lang === 'th' ? 'เกรด' : 'ランク'] = rec.grade;
    obj[lang === 'th' ? 'จำนวนภาพ' : '写真数'] = photoCount;
    obj[lang === 'th' ? 'สถานะ' : '状態'] = rec.status;
    obj[lang === 'th' ? 'ผู้รับรอง' : '承認者'] = rec.approvedByName ?? '';
    obj[lang === 'th' ? 'หมายเหตุรวม' : '総評'] = rec.overallNote;
    obj[lang === 'th' ? 'แผนแก้ไข' : '改善計画'] = rec.correctiveAction;
    obj[lang === 'th' ? 'กำหนดเสร็จ' : '期限'] = rec.dueDate ?? '';
    return obj;
  });

  const wsDetails = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Detail_Items');

  // Sheet 4: Criteria Averages
  const criteriaRows = FIVE_S_CRITERIA.map((c) => {
    const allScores = yearRecords
      .map((r) => r.items.find((it) => it.criterionId === c.id)?.score)
      .filter((v): v is 2 | 4 | 6 | 8 | 10 => typeof v === 'number');
    const monthScores = monthRecords
      .map((r) => r.items.find((it) => it.criterionId === c.id)?.score)
      .filter((v): v is 2 | 4 | 6 | 8 | 10 => typeof v === 'number');
    return {
      [lang === 'th' ? 'รหัส' : 'コード']: c.code,
      [lang === 'th' ? 'หัวข้อการตรวจสอบ' : '評価項目']: lang === 'th' ? c.titleTh : c.titleJa,
      [lang === 'th' ? `เฉลี่ยเดือน ${monthNames[selectedMonth - 1]}` : `${monthNames[selectedMonth - 1]}平均`]:
        monthScores.length ? Math.round((monthScores.reduce((a, b) => a + b, 0) / monthScores.length) * 100) / 100 : '',
      [lang === 'th' ? `เฉลี่ยปี ${year}` : `${year}年平均`]: allScores.length
        ? Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 100) / 100
        : '',
    };
  });

  const wsCriteria = XLSX.utils.json_to_sheet(criteriaRows);
  XLSX.utils.book_append_sheet(wb, wsCriteria, 'Criteria_Summary');

  const fileName = `5S_Audit_${year}_M${String(selectedMonth).padStart(2, '0')}.xlsx`;
  XLSX.writeFile(wb, fileName);
}
