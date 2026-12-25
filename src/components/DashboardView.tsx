import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Database, Download, Plus, Trash2 } from 'lucide-react';
import {
  computeGrade,
  FIVE_S_CRITERIA,
  GRADE_META,
  THEME_PRESETS,
  type AreaZone,
  type Department,
  type GradeLetter,
  type InspectionRecord,
  type Lang,
  type PublicUser,
  type SystemSettings,
} from '../shared/types';
import { exportFiveSWorkbook } from '../lib/exportExcel';
import { formatThaiJapaneseYear, MONTHS_FULL, MONTHS_SHORT, t } from '../lib/i18n';

interface DashboardViewProps {
  lang: Lang;
  user: PublicUser;
  settings: SystemSettings;
  departments: Department[];
  inspections: InspectionRecord[];
  selectedYear: number;
  selectedMonth: number;
  zoneFilter: 'ALL' | AreaZone;
  onChangeYear: (y: number) => void;
  onChangeMonth: (m: number) => void;
  onChangeZone: (z: 'ALL' | AreaZone) => void;
  onStartInspection: () => void;
  onSelectRecord: (record: InspectionRecord) => void;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  demoBusy: boolean;
}

export function DashboardView({
  lang,
  user,
  settings,
  departments,
  inspections,
  selectedYear,
  selectedMonth,
  zoneFilter,
  onChangeYear,
  onChangeMonth,
  onChangeZone,
  onStartInspection,
  onSelectRecord,
  onLoadDemo,
  onClearDemo,
  demoBusy,
}: DashboardViewProps) {
  const accentHex = THEME_PRESETS[settings.themePreset]?.accent ?? '#1d4ed8';
  const activeDepts = useMemo(
    () => departments.filter((d) => d.active && (zoneFilter === 'ALL' || d.zone === zoneFilter)),
    [departments, zoneFilter]
  );
  const yearRecords = useMemo(
    () =>
      inspections.filter(
        (r) => r.year === selectedYear && (zoneFilter === 'ALL' || r.zone === zoneFilter)
      ),
    [inspections, selectedYear, zoneFilter]
  );
  const monthRecords = useMemo(
    () => yearRecords.filter((r) => r.month === selectedMonth),
    [yearRecords, selectedMonth]
  );
  const hasDemoRecords = useMemo(() => inspections.some((r) => r.isDemo), [inspections]);

  // Latest inspection per department for selected month
  const latestByDeptMonth = useMemo(() => {
    const map = new Map<string, InspectionRecord>();
    for (const rec of monthRecords) {
      if (!map.has(rec.departmentId)) map.set(rec.departmentId, rec);
    }
    return map;
  }, [monthRecords]);

  // Previous month latest per dept for decline alerts
  const latestByDeptPrevMonth = useMemo(() => {
    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    const map = new Map<string, InspectionRecord>();
    for (const rec of inspections) {
      if (rec.year !== prevYear || rec.month !== prevMonth) continue;
      if (zoneFilter !== 'ALL' && rec.zone !== zoneFilter) continue;
      if (!map.has(rec.departmentId)) map.set(rec.departmentId, rec);
    }
    return map;
  }, [inspections, selectedMonth, selectedYear, zoneFilter]);

  const monthAvg = useMemo(() => {
    const list = Array.from(latestByDeptMonth.values());
    if (list.length === 0) return null;
    return Math.round((list.reduce((s, r) => s + r.totalScore, 0) / list.length) * 10) / 10;
  }, [latestByDeptMonth]);

  const pendingCount = useMemo(
    () => yearRecords.filter((r) => r.status === 'pending').length,
    [yearRecords]
  );

  // Declining departments (>= 2 points drop vs prior month)
  const declines = useMemo(() => {
    const list: Array<{ record: InspectionRecord; prevScore: number; diff: number }> = [];
    latestByDeptMonth.forEach((rec, deptId) => {
      const prev = latestByDeptPrevMonth.get(deptId);
      if (prev && rec.totalScore <= prev.totalScore - 2) {
        list.push({ record: rec, prevScore: prev.totalScore, diff: rec.totalScore - prev.totalScore });
      }
    });
    return list.sort((a, b) => a.diff - b.diff);
  }, [latestByDeptMonth, latestByDeptPrevMonth]);

  // 12-Month trend series
  const monthlyTrendData = useMemo(() => {
    return MONTHS_SHORT[lang].map((label, idx) => {
      const m = idx + 1;
      const recs = yearRecords.filter((r) => r.month === m);
      const avg =
        recs.length > 0
          ? Math.round((recs.reduce((s, r) => s + r.totalScore, 0) / recs.length) * 10) / 10
          : null;
      return { month: label, avg, count: recs.length };
    });
  }, [lang, yearRecords]);

  // Dept comparison chart (selected month, sorted desc)
  const deptComparisonData = useMemo(() => {
    return Array.from(latestByDeptMonth.values())
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 12)
      .map((rec) => ({
        name: rec.departmentCode,
        fullName: lang === 'th' ? rec.departmentNameTh : rec.departmentNameJa,
        score: rec.totalScore,
        grade: rec.grade,
        fill: GRADE_META[rec.grade].hex,
        record: rec,
      }));
  }, [latestByDeptMonth, lang]);

  // Criteria average chart
  const criteriaData = useMemo(() => {
    const source = monthRecords.length > 0 ? monthRecords : yearRecords;
    return FIVE_S_CRITERIA.map((c) => {
      const vals = source
        .map((r) => r.items.find((it) => it.criterionId === c.id)?.score)
        .filter((v): v is 2 | 4 | 6 | 8 | 10 => typeof v === 'number');
      const avg =
        vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
      return {
        code: c.code,
        label: lang === 'th' ? c.pillarTh : c.pillarJa,
        avg,
      };
    });
  }, [monthRecords, yearRecords, lang]);

  // Grade distribution
  const gradeDistribution = useMemo(() => {
    const source = Array.from(latestByDeptMonth.values());
    const counts: Record<GradeLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    source.forEach((r) => {
      counts[r.grade] = (counts[r.grade] ?? 0) + 1;
    });
    return (['A', 'B', 'C', 'D', 'E'] as GradeLetter[]).map((letter) => ({
      letter,
      count: counts[letter],
      pct: source.length > 0 ? Math.round((counts[letter] / source.length) * 100) : 0,
      meta: GRADE_META[letter],
    }));
  }, [latestByDeptMonth]);

  const topRanking = useMemo(() => {
    return Array.from(latestByDeptMonth.values())
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 6);
  }, [latestByDeptMonth]);

  function handleExport() {
    exportFiveSWorkbook({
      lang,
      year: selectedYear,
      selectedMonth,
      departments,
      inspections,
      thresholds: settings.gradeThresholds,
      companyName: settings.companyName,
    });
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {t(lang, 'dashboardTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t(lang, 'dashboardSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Zone filter */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70">
            {(['ALL', 'A', 'B', 'C'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => onChangeZone(z)}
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

          {/* Month select */}
          <select
            value={selectedMonth}
            onChange={(e) => onChangeMonth(Number(e.target.value))}
            aria-label={t(lang, 'monthLabel')}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800"
          >
            {MONTHS_FULL[lang].map((name, i) => (
              <option key={i + 1} value={i + 1}>
                {name}
              </option>
            ))}
          </select>

          {/* Year select */}
          <select
            value={selectedYear}
            onChange={(e) => onChangeYear(Number(e.target.value))}
            aria-label={t(lang, 'yearLabel')}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono font-medium text-slate-800"
          >
            {[settings.activeYear - 1, settings.activeYear, settings.activeYear + 1].map((y) => (
              <option key={y} value={y}>
                {formatThaiJapaneseYear(y, lang)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExport}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportExcel')}</span>
          </button>

          {user.role === 'admin' && hasDemoRecords && (
            <button
              type="button"
              disabled={demoBusy}
              onClick={onClearDemo}
              className="min-h-[38px] px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'clearDemoData')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {inspections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 px-6 py-16 text-center max-w-2xl mx-auto">
          <h2 className="text-xl font-semibold text-slate-900">
            {t(lang, 'emptyDashboardTitle')}
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            {t(lang, 'emptyDashboardDesc')}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartInspection}
              className="min-h-[44px] px-5 rounded-xl accent-bg text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'startFirstAudit')}</span>
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={onLoadDemo}
                className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Database className="w-4 h-4" />
                <span>{t(lang, 'loadDemoData')}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* 4-column Clean KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">{t(lang, 'kpiAvgScore')}</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {monthAvg !== null ? monthAvg.toFixed(1) : '—'}
                </span>
                <span className="font-mono text-sm text-slate-400">{t(lang, 'outOf50')}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {monthAvg !== null
                  ? `${t(lang, 'grade')} ${computeGrade(monthAvg, settings.gradeThresholds)} · ${
                      lang === 'th'
                        ? GRADE_META[computeGrade(monthAvg, settings.gradeThresholds)].labelTh
                        : GRADE_META[computeGrade(monthAvg, settings.gradeThresholds)].labelJa
                    }`
                  : MONTHS_FULL[lang][selectedMonth - 1]}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">{t(lang, 'kpiCoverage')}</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {latestByDeptMonth.size}
                </span>
                <span className="font-mono text-sm text-slate-400">/ {activeDepts.length}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {activeDepts.length > 0
                  ? `${Math.round((latestByDeptMonth.size / activeDepts.length) * 100)}% ${t(lang, 'inspected')}`
                  : '—'}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">{t(lang, 'kpiPending')}</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {pendingCount}
                </span>
                <span className="text-xs text-slate-500">{t(lang, 'pendingCount')}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {formatThaiJapaneseYear(selectedYear, lang)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">{t(lang, 'kpiDeclines')}</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-3xl font-bold tabular-nums ${
                    declines.length > 0 ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {declines.length}
                </span>
                <span className="text-xs text-slate-500">{t(lang, 'deptUnit')}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {declines.length > 0 ? t(lang, 'declineAlertTitle') : t(lang, 'noDeclines')}
              </div>
            </div>
          </div>

          {/* Primary Charts Grid */}
          <div className="grid lg:grid-cols-12 gap-6">
            {/* 12-Month Trend Line Chart */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  {t(lang, 'chartMonthlyTrend')}
                </h2>
                <span className="text-xs font-mono text-slate-500">{selectedYear}</span>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyTrendData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 50]} ticks={[0, 10, 20, 30, 40, 50]} tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e4e7ec',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avg"
                      name={t(lang, 'score')}
                      stroke={accentHex}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: accentHex, strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 6 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 5 Criteria Average Bar Chart */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  {t(lang, 'chartCriteriaAvg')}
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {MONTHS_SHORT[lang][selectedMonth - 1]}
                </span>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={criteriaData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" horizontal={false} />
                    <XAxis type="number" domain={[0, 10]} tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="code"
                      width={36}
                      tick={{ fontSize: 12, fontWeight: 600, fill: '#374151' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`${val} / 10`, t(lang, 'score')]}
                      labelFormatter={(code) => {
                        const item = criteriaData.find((c) => c.code === code);
                        return item ? `${item.code} · ${item.label}` : String(code);
                      }}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e4e7ec',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avg" fill={accentHex} radius={[0, 6, 6, 0]} barSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Secondary Grid: Dept Comparison + Grade Distribution */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  {t(lang, 'chartDeptRanking')}
                </h2>
                <span className="text-xs text-slate-500">
                  {MONTHS_FULL[lang][selectedMonth - 1]}
                </span>
              </div>
              {deptComparisonData.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
                  {t(lang, 'noRecords')}
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={deptComparisonData}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#374151' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 50]} tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: unknown) => [`${val} / 50`, t(lang, 'score')]}
                        labelFormatter={(name) => {
                          const item = deptComparisonData.find((d) => d.name === name);
                          return item ? `${item.fullName} (${item.grade})` : String(name);
                        }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e4e7ec',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={38}>
                        {deptComparisonData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                {t(lang, 'chartGradeDist')}
              </h2>
              <div className="space-y-3.5 pt-1">
                {gradeDistribution.map((g) => (
                  <div key={g.letter} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        <span className="font-mono font-bold mr-1.5">{g.letter}</span>
                        {lang === 'th' ? g.meta.labelTh : g.meta.labelJa}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {g.count} ({g.pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${g.pct}%`, backgroundColor: g.meta.hex }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Row: Top Ranking + Decline Alerts */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  {t(lang, 'topPerformers')}
                </h2>
                <span className="text-xs text-slate-500">
                  {MONTHS_FULL[lang][selectedMonth - 1]}
                </span>
              </div>
              {topRanking.length === 0 ? (
                <div className="p-6 text-sm text-slate-500 text-center">{t(lang, 'noRecords')}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs text-slate-500 font-medium">
                        <th className="py-3 pl-6 pr-3 text-left">{t(lang, 'rank')}</th>
                        <th className="py-3 px-3 text-left">{t(lang, 'department')}</th>
                        <th className="py-3 px-3 text-left">{t(lang, 'zoneLabel')}</th>
                        <th className="py-3 px-3 text-right">{t(lang, 'score')}</th>
                        <th className="py-3 pl-3 pr-6 text-right">{t(lang, 'grade')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {topRanking.map((rec, idx) => (
                        <tr
                          key={rec.id}
                          onClick={() => onSelectRecord(rec)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-3 pl-6 pr-3 font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-900">
                            {lang === 'th' ? rec.departmentNameTh : rec.departmentNameJa}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-600">{rec.zone}</td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {rec.totalScore} / 50
                          </td>
                          <td
                            className={`py-3 pl-3 pr-6 text-right font-mono font-bold ${GRADE_META[rec.grade].textClass}`}
                          >
                            {rec.grade}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>{t(lang, 'declineAlertTitle')}</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{t(lang, 'declineAlertSubtitle')}</p>
              </div>
              {declines.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">{t(lang, 'noDeclines')}</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {declines.map(({ record, prevScore, diff }) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => onSelectRecord(record)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {lang === 'th' ? record.departmentNameTh : record.departmentNameJa}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {prevScore} → {record.totalScore} ({t(lang, 'grade')} {record.grade})
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-red-600 shrink-0 tabular-nums">
                        {diff}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
