import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  ExternalLink,
  Minus,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GRADE_META, type AreaZone, type GradeLetter, type Lang } from '../shared/types';
import {
  ANNUAL_SUMMARY_2568,
  ANNUAL_SUMMARY_2569,
  type AnnualNoteKey,
  type AnnualRankKey,
  type AnnualScoreRow,
  type AnnualSummaryDataset,
} from '../data/annualSummaries';
import {
  compareAnnualYears,
  computeAnnualOverview,
  computeGradeFromPct,
  summarizeComparison,
  type YearComparisonRow,
} from '../lib/annualAnalytics';
import { exportAnnualSummaryExcel, exportComparisonExcel } from '../lib/exportAnnualExcel';
import { MONTHS_SHORT, t } from '../lib/i18n';

const COLOR_2025 = '#64748b'; // Neutral slate for baseline year 2568 (2025)
const COLOR_2026 = '#1d4ed8'; // Primary industrial blue for current year 2569 (2026)

function getNoteLabel(lang: Lang, key: AnnualNoteKey): string {
  if (key === 'continuous') return t(lang, 'annualNoteContinuous');
  if (key === 'improving') return t(lang, 'annualNoteImproving');
  return t(lang, 'annualNoteLow');
}

function getNoteBadgeClass(key: AnnualNoteKey): string {
  if (key === 'continuous') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (key === 'improving') return 'text-amber-800 bg-amber-50 border-amber-200';
  return 'text-red-700 bg-red-50 border-red-200';
}

function getRankLabel(lang: Lang, key?: AnnualRankKey): string | null {
  if (!key) return null;
  if (key === 'best_1') return t(lang, 'annualRankBest1');
  if (key === 'best_2') return t(lang, 'annualRankBest2');
  if (key === 'best_3') return t(lang, 'annualRankBest3');
  if (key === 'worst_1') return t(lang, 'annualRankWorst1');
  if (key === 'worst_2') return t(lang, 'annualRankWorst2');
  return t(lang, 'annualRankWorst3');
}

function getRankBadgeClass(key?: AnnualRankKey): string {
  if (!key) return '';
  return key.startsWith('best')
    ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
    : 'text-red-800 bg-red-50 border-red-200';
}

function formatSigned(val: number, decimals = 1): string {
  const fixed = val.toFixed(decimals);
  return val > 0 ? `+${fixed}` : fixed;
}

/* ============================================================
   Department Monthly Comparison Drilldown Modal
   ============================================================ */
interface DeptDrilldownModalProps {
  lang: Lang;
  deptCode: string;
  deptLabel: string;
  zone: AreaZone;
  row2025: AnnualScoreRow | null;
  row2026: AnnualScoreRow | null;
  onClose: () => void;
}

function DeptDrilldownModal({
  lang,
  deptCode,
  deptLabel,
  zone,
  row2025,
  row2026,
  onClose,
}: DeptDrilldownModalProps) {
  const chartData = useMemo(() => {
    const labels = MONTHS_SHORT[lang];
    return labels.map((month, idx) => ({
      month,
      y2025: row2025?.months[idx] ?? null,
      y2026: row2026?.months[idx] ?? null,
    }));
  }, [lang, row2025, row2026]);

  const deltaPct =
    row2025 && row2026
      ? Math.round((row2026.printedAvgPct - row2025.printedAvgPct) * 10) / 10
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${deptLabel} ${t(lang, 'annualDrilldownTitle')}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-mono text-slate-500">
              {deptCode} · {t(lang, 'zoneLabel')} {zone}
            </div>
            <h2 className="text-lg font-semibold text-slate-900 truncate">{deptLabel}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60">
              <div className="text-[11px] font-medium text-slate-500">
                {t(lang, 'annualYearLabel2568')}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-xl font-bold text-slate-700 tabular-nums">
                  {row2025 ? `${row2025.printedAvgPct.toFixed(1)}%` : '—'}
                </span>
                {row2025 && (
                  <span className="font-mono text-xs text-slate-400">
                    ({row2025.printedAvgScore.toFixed(2)})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-blue-200 p-3.5 bg-blue-50/50">
              <div className="text-[11px] font-medium text-blue-700">
                {t(lang, 'annualYearLabel2569')}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-xl font-bold text-blue-900 tabular-nums">
                  {row2026 ? `${row2026.printedAvgPct.toFixed(1)}%` : '—'}
                </span>
                {row2026 && (
                  <span className="font-mono text-xs text-blue-600">
                    ({row2026.printedAvgScore.toFixed(2)})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
              <div className="text-[11px] font-medium text-slate-500">
                {t(lang, 'annualColDelta')}
              </div>
              <div className="mt-1 flex items-center gap-1">
                {deltaPct !== null ? (
                  <>
                    {deltaPct > 0 ? (
                      <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                    ) : deltaPct < 0 ? (
                      <ArrowDownRight className="w-4 h-4 text-red-600" />
                    ) : (
                      <Minus className="w-4 h-4 text-slate-400" />
                    )}
                    <span
                      className={`font-mono text-xl font-bold tabular-nums ${
                        deltaPct > 0
                          ? 'text-emerald-700'
                          : deltaPct < 0
                            ? 'text-red-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatSigned(deltaPct)}%
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-blue-700">
                    {t(lang, 'annualStatusNew')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[15, 50]}
                  ticks={[20, 30, 40, 50]}
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' ? `${value.toFixed(2)} / 50 (${(value * 2).toFixed(1)}%)` : '—',
                    String(name),
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {row2025 && (
                  <Line
                    type="monotone"
                    dataKey="y2025"
                    name={t(lang, 'annualYearLabel2568')}
                    stroke={COLOR_2025}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3.5, fill: COLOR_2025, strokeWidth: 1.5, stroke: '#fff' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
                {row2026 && (
                  <Line
                    type="monotone"
                    dataKey="y2026"
                    name={t(lang, 'annualYearLabel2569')}
                    stroke={COLOR_2026}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: COLOR_2026, strokeWidth: 2, stroke: '#fff' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Single-Year Annual Score Table View (2568 or 2569)
   ============================================================ */
interface AnnualYearTableViewProps {
  lang: Lang;
  dataset: AnnualSummaryDataset;
  otherYearDataset: AnnualSummaryDataset;
}

export function AnnualYearTableView({
  lang,
  dataset,
  otherYearDataset,
}: AnnualYearTableViewProps) {
  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<'ALL' | AreaZone>('ALL');
  const [noteFilter, setNoteFilter] = useState<'ALL' | AnnualNoteKey>('ALL');
  const [sortBy, setSortBy] = useState<'no' | 'pct_desc' | 'pct_asc'>('no');
  const [selectedDept, setSelectedDept] = useState<AnnualScoreRow | null>(null);

  const otherMap = useMemo(
    () => new Map(otherYearDataset.rows.map((r) => [r.deptCode, r])),
    [otherYearDataset]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = dataset.rows.filter((r) => {
      if (zoneFilter !== 'ALL' && r.zone !== zoneFilter) return false;
      if (noteFilter !== 'ALL' && r.noteKey !== noteFilter) return false;
      if (!q) return true;
      return (
        r.deptLabel.toLowerCase().includes(q) ||
        r.deptCode.toLowerCase().includes(q) ||
        getNoteLabel(lang, r.noteKey).toLowerCase().includes(q)
      );
    });
    if (sortBy === 'pct_desc') return [...rows].sort((a, b) => b.printedAvgPct - a.printedAvgPct);
    if (sortBy === 'pct_asc') return [...rows].sort((a, b) => a.printedAvgPct - b.printedAvgPct);
    return rows;
  }, [dataset.rows, zoneFilter, noteFilter, query, sortBy, lang]);

  const overview = useMemo(() => computeAnnualOverview(filtered), [filtered]);
  const monthLabels = MONTHS_SHORT[lang];
  const hasRankColumn = dataset.rows.some((r) => Boolean(r.rankKey));

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
            <span>
              {dataset.yearBE} ({dataset.yearCE})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {dataset.yearCE === 2025
                ? dataset.reportDateLabel
                : `${dataset.rows.length} ${t(lang, 'deptUnit')}`}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            {lang === 'th' ? dataset.reportTitleTh : dataset.reportTitleJa}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            {lang === 'th' ? dataset.activeMonthsNoteTh : dataset.activeMonthsNoteJa}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={dataset.sourcePdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t(lang, 'annualOpenPdf')}</span>
          </a>
          <button
            type="button"
            onClick={() => exportAnnualSummaryExcel(dataset, lang)}
            className="min-h-[38px] px-3.5 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'annualExportXlsx')}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">{t(lang, 'annualSectionAvgPct')}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
              {overview.avgPct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 tabular-nums">
            {overview.avgScore.toFixed(2)} / 50 · {t(lang, 'grade')} {computeGradeFromPct(overview.avgPct)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">{t(lang, 'annualSectionDepts')}</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {overview.deptCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            A: {overview.gradeCounts.A} · B: {overview.gradeCounts.B} · C: {overview.gradeCounts.C}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">{t(lang, 'annualSectionTopDept')}</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
            {overview.highestRow ? `${overview.highestRow.printedAvgPct.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-700 font-medium truncate">
            {overview.highestRow?.deptLabel ?? '—'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">{t(lang, 'annualSectionLowDept')}</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-red-700 tabular-nums">
            {overview.lowestRow ? `${overview.lowestRow.printedAvgPct.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-700 font-medium truncate">
            {overview.lowestRow?.deptLabel ?? '—'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70">
            {(['ALL', 'A', 'B', 'C'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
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
            value={noteFilter}
            onChange={(e) => setNoteFilter(e.target.value as 'ALL' | AnnualNoteKey)}
            aria-label={t(lang, 'annualColNote')}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700"
          >
            <option value="ALL">{t(lang, 'annualNoteAll')}</option>
            <option value="continuous">{t(lang, 'annualNoteContinuous')}</option>
            <option value="improving">{t(lang, 'annualNoteImproving')}</option>
            <option value="low">{t(lang, 'annualNoteLow')}</option>
          </select>
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'no' | 'pct_desc' | 'pct_asc')}
          aria-label="Sort rows"
          className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 self-start lg:self-auto"
        >
          <option value="no">{t(lang, 'annualSortOrder')}</option>
          <option value="pct_desc">{t(lang, 'score')} (↑→↓)</option>
          <option value="pct_asc">{t(lang, 'score')} (↓→↑)</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 pl-2.5 pr-1 text-center w-8 sticky left-0 bg-slate-50 z-20">
                  {t(lang, 'annualColNo')}
                </th>
                <th className="py-2.5 px-2 text-left sticky left-8 bg-slate-50 z-20 min-w-[140px] border-r border-slate-200">
                  {t(lang, 'department')}
                </th>
                <th className="py-2.5 px-1 text-center w-8">{t(lang, 'zoneLabel')}</th>
                {monthLabels.map((mLabel, i) => (
                  <th key={i} className="py-2.5 px-1 text-right font-mono whitespace-nowrap">
                    {mLabel}
                  </th>
                ))}
                <th className="py-2.5 px-1.5 text-right font-mono bg-slate-100/80 border-l border-slate-200 whitespace-nowrap">
                  {t(lang, 'annualColAvg50')}
                </th>
                <th className="py-2.5 px-1.5 text-right font-mono bg-slate-100/80 whitespace-nowrap">
                  {t(lang, 'annualColAvgPct')}
                </th>
                <th className="py-2.5 px-1.5 text-center w-10 bg-slate-100/80">
                  {t(lang, 'grade')}
                </th>
                <th className="py-2.5 px-2 text-left whitespace-nowrap">
                  {t(lang, 'annualColNote')}
                </th>
                {hasRankColumn && (
                  <th className="py-2.5 pl-1 pr-3 text-left whitespace-nowrap">
                    {t(lang, 'annualColRank')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => {
                const grade = computeGradeFromPct(row.printedAvgPct);
                const gradeMeta = GRADE_META[grade];
                const rankLabel = getRankLabel(lang, row.rankKey);
                return (
                  <tr
                    key={`${dataset.yearCE}-${row.deptCode}`}
                    onClick={() => setSelectedDept(row)}
                    className="hover:bg-blue-50/40 cursor-pointer group"
                  >
                    <td className="py-2 pl-2.5 pr-1 text-center font-mono text-slate-400 sticky left-0 bg-white group-hover:bg-blue-50/40 z-10 tabular-nums">
                      {row.no}
                    </td>
                    <td className="py-2 px-2 font-medium text-slate-900 sticky left-8 bg-white group-hover:bg-blue-50/40 z-10 border-r border-slate-100">
                      <div className="truncate max-w-[148px]" title={row.deptLabel}>
                        {row.deptLabel}
                      </div>
                    </td>
                    <td className="py-2 px-1 text-center font-mono text-slate-500">{row.zone}</td>
                    {row.months.map((val, mIdx) => (
                      <td
                        key={mIdx}
                        className={`py-2 px-1 text-right font-mono tabular-nums whitespace-nowrap ${
                          val === null
                            ? 'text-slate-300 bg-slate-50/70 text-center'
                            : 'text-slate-700'
                        }`}
                      >
                        {val === null ? 'X' : val.toFixed(dataset.yearCE === 2025 ? 1 : 2)}
                      </td>
                    ))}
                    <td className="py-2 px-1.5 text-right font-mono font-semibold text-slate-900 bg-slate-50/60 border-l border-slate-200 tabular-nums whitespace-nowrap">
                      {row.printedAvgScore.toFixed(2)}
                    </td>
                    <td
                      className={`py-2 px-1.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${gradeMeta.bgClass} ${gradeMeta.textClass}`}
                    >
                      {row.printedAvgPct.toFixed(1)}%
                    </td>
                    <td className={`py-2 px-1.5 text-center font-mono font-bold ${gradeMeta.textClass} ${gradeMeta.bgClass}`}>
                      {grade}
                    </td>
                    <td className="py-2 px-2">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap ${getNoteBadgeClass(
                          row.noteKey
                        )}`}
                      >
                        {getNoteLabel(lang, row.noteKey)}
                      </span>
                    </td>
                    {hasRankColumn && (
                      <td className="py-2 pl-1 pr-3">
                        {rankLabel ? (
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${getRankBadgeClass(
                              row.rankKey
                            )}`}
                          >
                            {rankLabel}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Grade Legend Footer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-slate-700">{t(lang, 'annualGradeLegendTitle')}:</span>
            <span className="inline-flex items-center gap-1">
              <strong className="font-mono text-emerald-700">A</strong> {t(lang, 'annualGradeA')}
            </span>
            <span className="inline-flex items-center gap-1">
              <strong className="font-mono text-blue-700">B</strong> {t(lang, 'annualGradeB')}
            </span>
            <span className="inline-flex items-center gap-1">
              <strong className="font-mono text-amber-700">C</strong> {t(lang, 'annualGradeC')}
            </span>
            <span className="inline-flex items-center gap-1">
              <strong className="font-mono text-orange-700">D</strong> {t(lang, 'annualGradeD')}
            </span>
            <span className="inline-flex items-center gap-1">
              <strong className="font-mono text-red-700">E</strong> {t(lang, 'annualGradeE')}
            </span>
          </div>
          <span className="text-slate-500">{t(lang, 'annualDrilldownHint')}</span>
        </div>
      </div>

      {selectedDept && (
        <DeptDrilldownModal
          lang={lang}
          deptCode={selectedDept.deptCode}
          deptLabel={selectedDept.deptLabel}
          zone={selectedDept.zone}
          row2025={
            dataset.yearCE === 2025
              ? selectedDept
              : otherMap.get(selectedDept.deptCode) ?? null
          }
          row2026={
            dataset.yearCE === 2026
              ? selectedDept
              : otherMap.get(selectedDept.deptCode) ?? null
          }
          onClose={() => setSelectedDept(null)}
        />
      )}
    </div>
  );
}

/* ============================================================
   Year-over-Year Comparison View (2568 vs 2569 Charts + Table)
   ============================================================ */
interface AnnualComparisonViewProps {
  lang: Lang;
}

export function AnnualComparisonView({ lang }: AnnualComparisonViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'ALL' | AreaZone>('ALL');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<
    'delta_desc' | 'delta_asc' | 'y2026_desc' | 'y2025_desc' | 'order'
  >('delta_desc');
  const [selectedRow, setSelectedRow] = useState<YearComparisonRow | null>(null);

  const allCompared = useMemo(
    () => compareAnnualYears(ANNUAL_SUMMARY_2568.rows, ANNUAL_SUMMARY_2569.rows),
    []
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allCompared.filter((r) => {
      if (zoneFilter !== 'ALL' && r.zone !== zoneFilter) return false;
      if (!q) return true;
      return r.deptLabel.toLowerCase().includes(q) || r.deptCode.toLowerCase().includes(q);
    });
    const sorted = [...list];
    if (sortMode === 'delta_desc') {
      sorted.sort((a, b) => (b.deltaPct ?? -999) - (a.deltaPct ?? -999));
    } else if (sortMode === 'delta_asc') {
      sorted.sort((a, b) => (a.deltaPct ?? 999) - (b.deltaPct ?? 999));
    } else if (sortMode === 'y2026_desc') {
      sorted.sort((a, b) => (b.pct2026 ?? -1) - (a.pct2026 ?? -1));
    } else if (sortMode === 'y2025_desc') {
      sorted.sort((a, b) => (b.pct2025 ?? -1) - (a.pct2025 ?? -1));
    }
    return sorted;
  }, [allCompared, zoneFilter, query, sortMode]);

  const summary = useMemo(() => summarizeComparison(filteredRows), [filteredRows]);

  const overview2025 = useMemo(
    () =>
      computeAnnualOverview(
        ANNUAL_SUMMARY_2568.rows.filter((r) => zoneFilter === 'ALL' || r.zone === zoneFilter)
      ),
    [zoneFilter]
  );
  const overview2026 = useMemo(
    () =>
      computeAnnualOverview(
        ANNUAL_SUMMARY_2569.rows.filter((r) => zoneFilter === 'ALL' || r.zone === zoneFilter)
      ),
    [zoneFilter]
  );

  // Monthly trend data comparing 2568 vs 2569
  const monthlyCompareData = useMemo(() => {
    const labels = MONTHS_SHORT[lang];
    return labels.map((month, idx) => ({
      month,
      pct2025: overview2025.monthlyAverages[idx].avgPct,
      pct2026: overview2026.monthlyAverages[idx].avgPct,
    }));
  }, [lang, overview2025, overview2026]);

  // Top movers diverging bar chart (6 best gainers + 6 biggest decliners)
  const moversChartData = useMemo(() => {
    const gainers = summary.topGainers.slice(0, 5);
    const decliners = summary.topDecliners.slice(0, 5).reverse();
    return [...gainers, ...decliners].map((r) => ({
      code: r.deptCode,
      name: r.deptLabel,
      delta: r.deltaPct ?? 0,
      row: r,
    }));
  }, [summary]);

  // Department side-by-side comparison bar chart (matched + new filtered)
  const deptBarChartData = useMemo(() => {
    return filteredRows.map((r) => ({
      code: r.deptCode,
      name: r.deptLabel,
      pct2025: r.pct2025 ?? 0,
      pct2026: r.pct2026 ?? 0,
      has2025: r.pct2025 !== null,
      row: r,
    }));
  }, [filteredRows]);

  // Grade distribution comparison (A-E)
  const gradeCompareData = useMemo(() => {
    return (['A', 'B', 'C', 'D', 'E'] as GradeLetter[]).map((letter) => ({
      grade: `${letter}`,
      y2025: overview2025.gradeCounts[letter],
      y2026: overview2026.gradeCounts[letter],
    }));
  }, [overview2025, overview2026]);

  // Note distribution comparison
  const noteCompareData = useMemo(() => {
    const keys: AnnualNoteKey[] = ['continuous', 'improving', 'low'];
    return keys.map((key) => ({
      label:
        key === 'continuous'
          ? lang === 'th'
            ? 'พัฒนาต่อเนื่อง'
            : '継続改善'
          : key === 'improving'
            ? lang === 'th'
              ? 'เริ่มพัฒนาดีขึ้น'
              : '改善開始'
            : lang === 'th'
              ? 'พัฒนาน้อย'
              : '改善少',
      fullLabel: getNoteLabel(lang, key),
      y2025: overview2025.noteCounts[key],
      y2026: overview2026.noteCounts[key],
    }));
  }, [overview2025, overview2026, lang]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">
            {t(lang, 'annualCompareTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">{t(lang, 'annualCompareSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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

          <button
            type="button"
            onClick={() => exportComparisonExcel(filteredRows, lang)}
            className="min-h-[38px] px-3.5 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'annualExportXlsx')}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">
            {t(lang, 'annualCompareAvgDiff')}
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
                summary.plantDeltaPct >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatSigned(summary.plantDeltaPct)}
            </span>
            <span className="text-xs text-slate-500">{t(lang, 'annualUnitPctPt')}</span>
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 tabular-nums">
            {summary.plantAvgPct2025.toFixed(1)}% → {summary.plantAvgPct2026.toFixed(1)}%
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t(lang, 'annualCompareImproved')}</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
            {summary.improvedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            / {summary.matchedCount} {t(lang, 'annualUnitMatched')}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <TrendingDown className="w-3.5 h-3.5 text-red-600" />
            <span>{t(lang, 'annualCompareDeclined')}</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-red-700 tabular-nums">
            {summary.declinedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            / {summary.matchedCount} {t(lang, 'annualUnitMatched')}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>{t(lang, 'annualCompareNew')}</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-blue-700 tabular-nums">
            {summary.newIn2026Count}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {ANNUAL_SUMMARY_2568.rows.length} → {ANNUAL_SUMMARY_2569.rows.length} {t(lang, 'deptUnit')}
          </div>
        </div>
      </div>

      {/* Primary Charts Grid: Monthly Trend + Top Movers */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t(lang, 'annualChartMonthlyCompare')}
          </h3>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyCompareData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={[45, 78]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' ? `${value.toFixed(1)}%` : '—',
                    String(name),
                  ]}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="pct2025"
                  name={t(lang, 'annualYearLabel2568')}
                  stroke={COLOR_2025}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 3.5, fill: COLOR_2025, strokeWidth: 1.5, stroke: '#fff' }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="pct2026"
                  name={t(lang, 'annualYearLabel2569')}
                  stroke={COLOR_2026}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: COLOR_2026, strokeWidth: 2, stroke: '#fff' }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t(lang, 'annualChartTopDelta')}
          </h3>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={moversChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="code"
                  width={48}
                  tick={{ fontSize: 11, fontWeight: 600, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1} />
                <Tooltip
                  formatter={(value: unknown) => [
                    typeof value === 'number' ? `${formatSigned(value)}%` : '—',
                    t(lang, 'annualColDelta'),
                  ]}
                  labelFormatter={(code) => {
                    const found = moversChartData.find((d) => d.code === code);
                    return found ? found.name : String(code);
                  }}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Bar dataKey="delta" radius={[4, 4, 4, 4]} barSize={18} isAnimationActive={false}>
                  {moversChartData.map((entry) => (
                    <Cell
                      key={entry.code}
                      fill={entry.delta >= 0 ? '#059669' : '#dc2626'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Side-by-Side Department Grouped Bar Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            {t(lang, 'annualChartDeptCompare')}
          </h3>
          <span className="text-xs text-slate-500">
            {t(lang, 'annualShowDepts')} {deptBarChartData.length} {t(lang, 'deptUnit')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <div style={{ minWidth: `${Math.max(760, deptBarChartData.length * 36)}px`, height: '300px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptBarChartData}
                margin={{ top: 10, right: 16, left: -12, bottom: 24 }}
                barGap={2}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={0}
                  angle={-35}
                  textAnchor="end"
                  height={48}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' && value > 0 ? `${value.toFixed(1)}%` : t(lang, 'annualNoDataYear'),
                    String(name),
                  ]}
                  labelFormatter={(code) => {
                    const item = deptBarChartData.find((d) => d.code === code);
                    return item ? item.name : String(code);
                  }}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} verticalAlign="top" height={28} />
                <Bar
                  dataKey="pct2025"
                  name={t(lang, 'annualYearLabel2568')}
                  fill={COLOR_2025}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="pct2026"
                  name={t(lang, 'annualYearLabel2569')}
                  fill={COLOR_2026}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Grade & Note Distribution Comparison */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t(lang, 'annualChartGradeCompare')}
          </h3>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeCompareData} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis dataKey="grade" tick={{ fontSize: 12, fontWeight: 600, fill: '#334155' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="y2025" name={t(lang, 'annualYearLabel2568')} fill={COLOR_2025} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                <Bar dataKey="y2026" name={t(lang, 'annualYearLabel2569')} fill={COLOR_2026} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t(lang, 'annualChartNoteCompare')}
          </h3>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={noteCompareData} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  labelFormatter={(label) => {
                    const item = noteCompareData.find((n) => n.label === label);
                    return item ? item.fullLabel : String(label);
                  }}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="y2025" name={t(lang, 'annualYearLabel2568')} fill={COLOR_2025} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                <Bar dataKey="y2026" name={t(lang, 'annualYearLabel2569')} fill={COLOR_2026} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Comparison Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, 'annualTableCompareTitle')}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">{t(lang, 'annualDrilldownHint')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(lang, 'searchPlaceholder')}
                className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
              />
            </div>
            <select
              value={sortMode}
              onChange={(e) =>
                setSortMode(
                  e.target.value as 'delta_desc' | 'delta_asc' | 'y2026_desc' | 'y2025_desc' | 'order'
                )
              }
              aria-label="Sort comparison"
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
            >
              <option value="delta_desc">{t(lang, 'annualSortDeltaDesc')}</option>
              <option value="delta_asc">{t(lang, 'annualSortDeltaAsc')}</option>
              <option value="y2026_desc">{t(lang, 'annualSort2026Desc')}</option>
              <option value="y2025_desc">{t(lang, 'annualSort2025Desc')}</option>
              <option value="order">{t(lang, 'annualSortOrder')}</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 pl-5 pr-2 text-left w-12">{t(lang, 'annualColNo')}</th>
                <th className="py-3 px-3 text-left">{t(lang, 'department')}</th>
                <th className="py-3 px-2 text-center w-14">{t(lang, 'zoneLabel')}</th>
                <th className="py-3 px-3 text-right font-mono">{t(lang, 'annualYearLabel2568')}</th>
                <th className="py-3 px-3 text-right font-mono">{t(lang, 'annualYearLabel2569')}</th>
                <th className="py-3 px-3 text-right font-mono">{t(lang, 'annualColDelta')}</th>
                <th className="py-3 pl-3 pr-5 text-right">{t(lang, 'annualColTrend')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row, idx) => (
                <tr
                  key={row.deptCode}
                  onClick={() => setSelectedRow(row)}
                  className="hover:bg-blue-50/40 cursor-pointer"
                >
                  <td className="py-3 pl-5 pr-2 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                  <td className="py-3 px-3 font-medium text-slate-900">{row.deptLabel}</td>
                  <td className="py-3 px-2 text-center font-mono text-slate-500">{row.zone}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {row.pct2025 !== null && row.avg2025 !== null ? (
                      <>
                        <span className="font-semibold">{row.pct2025.toFixed(1)}%</span>
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          ({row.avg2025.toFixed(2)})
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {row.pct2026 !== null && row.avg2026 !== null ? (
                      <>
                        <span className="font-bold">{row.pct2026.toFixed(1)}%</span>
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          ({row.avg2026.toFixed(2)})
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                    {row.deltaPct !== null ? (
                      <span
                        className={
                          row.deltaPct > 0
                            ? 'text-emerald-700'
                            : row.deltaPct < 0
                              ? 'text-red-700'
                              : 'text-slate-500'
                        }
                      >
                        {formatSigned(row.deltaPct)}%
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    {row.status === 'improved' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                        <ArrowUpRight className="w-3 h-3" />
                        {t(lang, 'annualStatusImproved')}
                      </span>
                    )}
                    {row.status === 'declined' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200 font-semibold text-[11px]">
                        <ArrowDownRight className="w-3 h-3" />
                        {t(lang, 'annualStatusDeclined')}
                      </span>
                    )}
                    {row.status === 'unchanged' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 font-semibold text-[11px]">
                        <Minus className="w-3 h-3" />
                        {t(lang, 'annualStatusUnchanged')}
                      </span>
                    )}
                    {row.status === 'new' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]">
                        <Sparkles className="w-3 h-3" />
                        {t(lang, 'annualStatusNew')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedRow && (
        <DeptDrilldownModal
          lang={lang}
          deptCode={selectedRow.deptCode}
          deptLabel={selectedRow.deptLabel}
          zone={selectedRow.zone}
          row2025={selectedRow.row2025}
          row2026={selectedRow.row2026}
          onClose={() => setSelectedRow(null)}
        />
      )}
    </div>
  );
}
