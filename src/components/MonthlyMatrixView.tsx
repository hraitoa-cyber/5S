import React, { useMemo, useState } from 'react';
import {
  computeGrade,
  GRADE_META,
  type AreaZone,
  type Department,
  type InspectionRecord,
  type Lang,
  type SystemSettings,
} from '../shared/types';
import { formatThaiJapaneseYear, MONTHS_SHORT, t } from '../lib/i18n';

interface MonthlyMatrixViewProps {
  lang: Lang;
  settings: SystemSettings;
  departments: Department[];
  inspections: InspectionRecord[];
  selectedYear: number;
  onChangeYear: (y: number) => void;
  onSelectRecord: (rec: InspectionRecord) => void;
  onQuickInspect: (dept: Department, year: number, month: number) => void;
}

export function MonthlyMatrixView({
  lang,
  settings,
  departments,
  inspections,
  selectedYear,
  onChangeYear,
  onSelectRecord,
  onQuickInspect,
}: MonthlyMatrixViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'ALL' | AreaZone>('ALL');

  const activeDepts = useMemo(
    () => departments.filter((d) => d.active && (zoneFilter === 'ALL' || d.zone === zoneFilter)),
    [departments, zoneFilter]
  );

  const cellMap = useMemo(() => {
    const map = new Map<string, InspectionRecord>();
    for (const rec of inspections) {
      if (rec.year !== selectedYear) continue;
      const key = `${rec.departmentId}::${rec.month}`;
      if (!map.has(key)) map.set(key, rec);
    }
    return map;
  }, [inspections, selectedYear]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {t(lang, 'matrixTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t(lang, 'matrixSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70">
            {(['ALL', 'A', 'B', 'C'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                  zoneFilter === z
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {z === 'ALL' ? t(lang, 'zoneAll') : `${t(lang, 'zoneLabel')} ${z}`}
              </button>
            ))}
          </div>

          <select
            value={selectedYear}
            onChange={(e) => onChangeYear(Number(e.target.value))}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono font-medium text-slate-800"
          >
            {[settings.activeYear - 1, settings.activeYear, settings.activeYear + 1].map((y) => (
              <option key={y} value={y}>
                {formatThaiJapaneseYear(y, lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-xs text-slate-500">{t(lang, 'clickCellHint')}</p>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="py-3 pl-4 pr-3 text-left sticky left-0 bg-slate-50 z-10 min-w-[200px]">
                  {t(lang, 'department')}
                </th>
                <th className="py-3 px-2 text-center w-12">{t(lang, 'zoneLabel')}</th>
                {MONTHS_SHORT[lang].map((label, i) => (
                  <th key={i} className="py-3 px-1.5 text-center w-14 font-mono">
                    {label}
                  </th>
                ))}
                <th className="py-3 pl-2 pr-4 text-right min-w-[90px]">{t(lang, 'annualAvg')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeDepts.map((dept) => {
                const scores: number[] = [];
                for (let m = 1; m <= 12; m++) {
                  const rec = cellMap.get(`${dept.id}::${m}`);
                  if (rec) scores.push(rec.totalScore);
                }
                const avg =
                  scores.length > 0
                    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
                    : null;
                const avgGrade = avg !== null ? computeGrade(avg, settings.gradeThresholds) : null;

                return (
                  <tr key={dept.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-4 pr-3 sticky left-0 bg-white font-medium text-slate-900">
                      <div className="truncate max-w-[210px]">
                        {lang === 'th' ? dept.nameTh : dept.nameJa}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-500">{dept.zone}</td>
                    {Array.from({ length: 12 }).map((_, i) => {
                      const month = i + 1;
                      const rec = cellMap.get(`${dept.id}::${month}`);
                      if (rec) {
                        const meta = GRADE_META[rec.grade];
                        return (
                          <td key={month} className="py-1.5 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => onSelectRecord(rec)}
                              title={`${rec.inspectionDate} · ${rec.totalScore}/50 (${rec.grade})`}
                              className={`w-full min-h-[34px] rounded-lg font-mono font-semibold tabular-nums cursor-pointer hover:ring-2 hover:ring-slate-300 ${meta.bgClass} ${meta.textClass}`}
                            >
                              {rec.totalScore}
                            </button>
                          </td>
                        );
                      }
                      return (
                        <td key={month} className="py-1.5 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => onQuickInspect(dept, selectedYear, month)}
                            title={t(lang, 'notInspected')}
                            className="w-full min-h-[34px] rounded-lg text-slate-300 hover:bg-slate-100 hover:text-slate-600 font-mono cursor-pointer"
                          >
                            ·
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums">
                      {avg !== null && avgGrade ? (
                        <span className={`font-bold ${GRADE_META[avgGrade].textClass}`}>
                          {avg.toFixed(1)} ({avgGrade})
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
