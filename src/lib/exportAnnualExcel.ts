import * as XLSX from 'xlsx';
import type { Lang } from '../shared/types';
import type { AnnualNoteKey, AnnualSummaryDataset } from '../data/annualSummaries';
import { computeGradeFromPct, type YearComparisonRow } from './annualAnalytics';
import { MONTHS_SHORT } from './i18n';

function noteText(noteKey: AnnualNoteKey, lang: Lang): string {
  if (lang === 'ja') {
    if (noteKey === 'continuous') return '継続的に改善・発展';
    if (noteKey === 'improving') return '良い方向へ改善開始';
    return '他部署と比べて改善が少ない';
  }
  if (noteKey === 'continuous') return 'ปรับปรุงพัฒนาอย่างต่อเนื่อง';
  if (noteKey === 'improving') return 'เริ่มมีการพัฒนาในทางที่ดี';
  return 'พัฒนาน้อยเมื่อเทียบกับแผนกอื่นๆ';
}

export function exportAnnualSummaryExcel(dataset: AnnualSummaryDataset, lang: Lang): void {
  const monthLabels = MONTHS_SHORT[lang];
  const rows = dataset.rows.map((r) => {
    const obj: Record<string, string | number> = {
      [lang === 'th' ? 'ลำดับ' : 'No.']: r.no,
      [lang === 'th' ? 'รหัสแผนก' : '部署コード']: r.deptCode,
      [lang === 'th' ? 'แผนก' : '部署']: r.deptLabel,
      [lang === 'th' ? 'โซน' : 'エリア']: r.zone,
    };
    r.months.forEach((val, idx) => {
      obj[monthLabels[idx]] = val === null ? 'X' : val;
    });
    obj[lang === 'th' ? 'เฉลี่ย (/50)' : '平均 (/50)'] = r.printedAvgScore;
    obj[lang === 'th' ? 'เฉลี่ย (%)' : '平均 (%)'] = r.printedAvgPct;
    obj[lang === 'th' ? 'เกรด' : 'ランク'] = computeGradeFromPct(r.printedAvgPct);
    obj[lang === 'th' ? 'หมายเหตุ (NOTE)' : '備考 (NOTE)'] = noteText(r.noteKey, lang);
    return obj;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, `5S_${dataset.yearBE}_${dataset.yearCE}`);
  XLSX.writeFile(wb, `5S_Annual_Summary_${dataset.yearBE}_${dataset.yearCE}.xlsx`);
}

export function exportComparisonExcel(rows: YearComparisonRow[], lang: Lang): void {
  const sheetRows = rows.map((r, idx) => ({
    [lang === 'th' ? 'ลำดับ' : 'No.']: idx + 1,
    [lang === 'th' ? 'รหัสแผนก' : '部署コード']: r.deptCode,
    [lang === 'th' ? 'แผนก' : '部署']: r.deptLabel,
    [lang === 'th' ? 'โซน' : 'エリア']: r.zone,
    [lang === 'th' ? 'ปี 2568 (/50)' : '2025年 (/50)']: r.avg2025 ?? '—',
    [lang === 'th' ? 'ปี 2568 (%)' : '2025年 (%)']: r.pct2025 ?? '—',
    [lang === 'th' ? 'ปี 2569 (/50)' : '2026年 (/50)']: r.avg2026 ?? '—',
    [lang === 'th' ? 'ปี 2569 (%)' : '2026年 (%)']: r.pct2026 ?? '—',
    [lang === 'th' ? 'ผลต่างคะแนน' : 'スコア差']: r.deltaScore ?? '—',
    [lang === 'th' ? 'ผลต่าง (%)' : '差分 (%)']: r.deltaPct ?? '—',
    [lang === 'th' ? 'แนวโน้ม' : '推移']:
      r.status === 'improved'
        ? lang === 'th'
          ? 'ดีขึ้น'
          : '向上'
        : r.status === 'declined'
          ? lang === 'th'
            ? 'ลดลง'
            : '低下'
          : r.status === 'new'
            ? lang === 'th'
              ? 'แผนกใหม่ปี 2569'
              : '2026年新規'
            : lang === 'th'
              ? 'คงที่'
              : '横ばい',
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Compare_2568_vs_2569');
  XLSX.writeFile(wb, '5S_Comparison_2568_vs_2569.xlsx');
}
