import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Columns2,
  Download,
  Edit3,
  ImagePlus,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  computeKaizenDuration,
  daysBetweenIso,
  FIVE_S_CRITERIA,
  type AreaZone,
  type Department,
  type InspectionPhoto,
  type KaizenCase,
  type KaizenPriority,
  type KaizenStatus,
  type Lang,
  type PublicUser,
  type SystemSettings,
} from '../shared/types';
import { api, getPhotoUrl } from '../lib/api';
import { exportKaizenExecutiveExcel } from '../lib/exportKaizenExcel';
import { formatThaiJapaneseYear, t } from '../lib/i18n';
import { compressImageFile } from '../lib/imageUtils';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface KaizenViewProps {
  lang: Lang;
  user: PublicUser;
  settings: SystemSettings;
  departments: Department[];
  cases: KaizenCase[];
  selectedYear: number;
  onChangeYear: (y: number) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

function formatDateDMY(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function KaizenView({
  lang,
  user,
  settings,
  departments,
  cases,
  selectedYear,
  onChangeYear,
  onRefresh,
  onToast,
}: KaizenViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'ALL' | AreaZone>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | KaizenStatus>('all');
  const [query, setQuery] = useState('');
  const [presentationMode, setPresentationMode] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [editingCase, setEditingCase] = useState<KaizenCase | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [detailCase, setDetailCase] = useState<KaizenCase | null>(null);

  const yearCases = useMemo(
    () =>
      cases.filter(
        (c) => c.year === selectedYear && (zoneFilter === 'ALL' || c.zone === zoneFilter)
      ),
    [cases, selectedYear, zoneFilter]
  );

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return yearCases.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.caseCode.toLowerCase().includes(q) ||
        c.problemTitle.toLowerCase().includes(q) ||
        c.departmentNameTh.toLowerCase().includes(q) ||
        c.departmentNameJa.toLowerCase().includes(q) ||
        c.departmentCode.toLowerCase().includes(q) ||
        c.reporterName.toLowerCase().includes(q) ||
        c.supervisorName.toLowerCase().includes(q)
      );
    });
  }, [yearCases, statusFilter, query]);

  // Executive KPIs
  const kpis = useMemo(() => {
    const total = yearCases.length;
    const resolved = yearCases.filter((c) => c.status === 'resolved' || c.status === 'closed').length;
    const pending = total - resolved;
    const overdue = yearCases.filter((c) => computeKaizenDuration(c).isOverdue).length;
    const durs = yearCases
      .filter((c) => c.resolvedDate)
      .map((c) => computeKaizenDuration(c).durationDays)
      .filter((d): d is number => d !== null);
    const avgDays =
      durs.length > 0 ? Math.round((durs.reduce((a, b) => a + b, 0) / durs.length) * 10) / 10 : null;
    return { total, resolved, pending, overdue, avgDays };
  }, [yearCases]);

  const statusText = (s: KaizenStatus) =>
    s === 'closed'
      ? t(lang, 'kaizenStatusClosed')
      : s === 'resolved'
        ? t(lang, 'kaizenStatusResolved')
        : s === 'in_progress'
          ? t(lang, 'kaizenStatusInProgress')
          : t(lang, 'kaizenStatusOpen');

  const statusColor = (s: KaizenStatus) =>
    s === 'closed'
      ? 'text-emerald-700'
      : s === 'resolved'
        ? 'text-blue-700'
        : s === 'in_progress'
          ? 'text-amber-700'
          : 'text-slate-700';

  const priorityText = (p: KaizenPriority) =>
    p === 'high'
      ? t(lang, 'kaizenPriorityHigh')
      : p === 'low'
        ? t(lang, 'kaizenPriorityLow')
        : t(lang, 'kaizenPriorityMedium');

  async function handleExportExcel() {
    setExporting(true);
    try {
      await exportKaizenExecutiveExcel({
        cases: filteredCases,
        lang,
        settings,
        year: selectedYear,
      });
      onToast(t(lang, 'kaizenExportSuccess'), 'success');
    } catch {
      onToast(t(lang, 'kaizenExportError'), 'error');
    } finally {
      setExporting(false);
    }
  }

  // ========================================================
  // EXECUTIVE PRESENTATION DECK MODE (Print / PDF Friendly)
  // ========================================================
  if (presentationMode) {
    return (
      <div className="space-y-6 pb-10">
        {/* Presentation Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-5 py-3.5 no-print">
          <button
            type="button"
            onClick={() => setPresentationMode(false)}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t(lang, 'kaizenExitPresentation')}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting || filteredCases.length === 0}
              onClick={() => void handleExportExcel()}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? t(lang, 'kaizenExporting') : t(lang, 'kaizenExportExcel')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t(lang, 'kaizenPrintDeck')}</span>
            </button>
          </div>
        </div>

        {/* Cover Summary Sheet */}
        <section className="bg-slate-900 text-white rounded-2xl p-8 sm:p-10 print-break-inside-avoid">
          <div className="text-xs font-mono text-slate-300 tracking-wide">
            {settings.companyName} · {formatThaiJapaneseYear(selectedYear, lang)}
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
            {t(lang, 'kaizenTitle')}
          </h1>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-5 gap-6 pt-6 border-t border-white/15">
            <div>
              <div className="text-xs text-slate-400">{t(lang, 'kaizenKpiTotal')}</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums">{kpis.total}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{t(lang, 'kaizenKpiResolved')}</div>
              <div className="mt-1 font-mono text-3xl font-bold text-emerald-400 tabular-nums">
                {kpis.resolved}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{t(lang, 'kaizenKpiPending')}</div>
              <div className="mt-1 font-mono text-3xl font-bold text-amber-300 tabular-nums">
                {kpis.pending}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{t(lang, 'kaizenKpiOverdue')}</div>
              <div className="mt-1 font-mono text-3xl font-bold text-red-400 tabular-nums">
                {kpis.overdue}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{t(lang, 'kaizenKpiAvgDays')}</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums">
                {kpis.avgDays !== null ? `${kpis.avgDays}` : '—'}
                <span className="ml-1 text-sm font-normal text-slate-300">{t(lang, 'daysUnit')}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Individual Executive Presentation Cards */}
        {filteredCases.map((item) => {
          const dur = computeKaizenDuration(item);
          const beforeUrl = item.beforePhotos[0] ? getPhotoUrl(item.beforePhotos[0].filename) : null;
          const afterUrl = item.afterPhotos[0] ? getPhotoUrl(item.afterPhotos[0].filename) : null;

          return (
            <article
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden print-break-inside-avoid"
            >
              {/* Slide Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-mono text-slate-500">
                    {item.caseCode} · {item.departmentCode} (Zone {item.zone}) ·{' '}
                    {lang === 'th' ? item.departmentNameTh : item.departmentNameJa}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">{item.problemTitle}</h2>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span className="font-mono text-slate-700 tabular-nums">
                    {t(lang, 'kaizenDurationLabel')}:{' '}
                    {dur.durationDays !== null ? `${dur.durationDays} ${t(lang, 'daysUnit')}` : '—'}
                    {dur.isOnTime === true ? ` (${t(lang, 'kaizenOnTime')})` : ''}
                    {dur.isOverdue ? ` (${t(lang, 'kaizenLate')})` : ''}
                  </span>
                  <span className={statusColor(item.status)}>{statusText(item.status)}</span>
                </div>
              </div>

              {/* Side-by-side Before / After Slide Content */}
              <div className="p-6 grid md:grid-cols-2 gap-6">
                {/* BEFORE Column */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-800 border-b border-amber-200 pb-2">
                    <span>BEFORE · {lang === 'th' ? 'ก่อนปรับปรุง' : '改善前'}</span>
                    <span className="font-mono">{formatDateDMY(item.reportedDate)}</span>
                  </div>
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                    {beforeUrl ? (
                      <img
                        src={beforeUrl}
                        alt="Before"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain bg-slate-50"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">{t(lang, 'kaizenNoBeforePhoto')}</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed min-h-[40px]">
                    {item.problemDescription || '—'}
                  </p>
                  <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span>
                      {t(lang, 'kaizenReporterName')}: <strong>{item.reporterName}</strong>
                    </span>
                    <span className="font-mono">{formatDateDMY(item.reportedDate)}</span>
                  </div>
                </div>

                {/* AFTER Column */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 border-b border-emerald-200 pb-2">
                    <span>AFTER · {lang === 'th' ? 'หลังปรับปรุง' : '改善後'}</span>
                    <span className="font-mono">{formatDateDMY(item.resolvedDate)}</span>
                  </div>
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                    {afterUrl ? (
                      <img
                        src={afterUrl}
                        alt="After"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain bg-slate-50"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">{t(lang, 'kaizenNoAfterPhoto')}</span>
                    )}
                  </div>
                  <div className="space-y-1.5 min-h-[40px]">
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {item.solutionDescription || '—'}
                    </p>
                    {item.preventiveAction && (
                      <p className="text-xs text-slate-600">
                        <strong>{t(lang, 'kaizenPreventiveAction')}:</strong> {item.preventiveAction}
                      </p>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span>
                      {t(lang, 'kaizenSupervisorName')}:{' '}
                      <strong>{item.supervisorName || '—'}</strong>
                    </span>
                    <span className="font-mono">{formatDateDMY(item.resolvedDate)}</span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  // ========================================================
  // STANDARD MANAGEMENT VIEW
  // ========================================================
  return (
    <div className="space-y-6 pb-8">
      {/* Header + Actions */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {t(lang, 'kaizenTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t(lang, 'kaizenSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredCases.length === 0}
            onClick={() => setPresentationMode(true)}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Presentation className="w-4 h-4" />
            <span>{t(lang, 'kaizenPresentationBtn')}</span>
          </button>

          <button
            type="button"
            disabled={exporting || filteredCases.length === 0}
            onClick={() => void handleExportExcel()}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? t(lang, 'kaizenExporting') : t(lang, 'kaizenExportExcel')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingCase(null);
              setShowForm(true);
            }}
            className="min-h-[40px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'kaizenNewBtn')}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">{t(lang, 'kaizenKpiTotal')}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.total}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">{t(lang, 'kaizenKpiResolved')}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {kpis.resolved}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">{t(lang, 'kaizenKpiPending')}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {kpis.pending}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">{t(lang, 'kaizenKpiOverdue')}</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              kpis.overdue > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {kpis.overdue}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">{t(lang, 'kaizenKpiAvgDays')}</div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {kpis.avgDays !== null ? kpis.avgDays : '—'}
            </span>
            {kpis.avgDays !== null && (
              <span className="text-xs text-slate-500">{t(lang, 'daysUnit')}</span>
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'searchPlaceholder')}
            className="w-full min-h-[40px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70">
            {(['ALL', 'A', 'B', 'C'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                  zoneFilter === z ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {z === 'ALL' ? t(lang, 'zoneAll') : `${t(lang, 'zoneLabel')} ${z}`}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | KaizenStatus)}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800"
          >
            <option value="all">{t(lang, 'filterAll')}</option>
            <option value="open">{t(lang, 'kaizenStatusOpen')}</option>
            <option value="in_progress">{t(lang, 'kaizenStatusInProgress')}</option>
            <option value="resolved">{t(lang, 'kaizenStatusResolved')}</option>
            <option value="closed">{t(lang, 'kaizenStatusClosed')}</option>
          </select>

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

      {/* Empty State or Case Comparison Grid */}
      {filteredCases.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 px-6 py-16 text-center max-w-2xl mx-auto">
          <h2 className="text-lg font-semibold text-slate-900">{t(lang, 'kaizenEmptyTitle')}</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            {t(lang, 'kaizenEmptyDesc')}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingCase(null);
              setShowForm(true);
            }}
            className="mt-6 min-h-[44px] px-5 rounded-xl accent-bg text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'kaizenNewBtn')}</span>
          </button>
        </div>
      ) : (
        <div className="grid xl:grid-cols-2 gap-6">
          {filteredCases.map((item) => {
            const dur = computeKaizenDuration(item);
            const beforeUrl = item.beforePhotos[0]
              ? getPhotoUrl(item.beforePhotos[0].filename)
              : null;
            const afterUrl = item.afterPhotos[0]
              ? getPhotoUrl(item.afterPhotos[0].filename)
              : null;
            const canEdit = item.status !== 'closed' || user.role === 'admin';

            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
              >
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-slate-700">
                        {item.caseCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {lang === 'th' ? item.departmentNameTh : item.departmentNameJa}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{priorityText(item.priority)}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900 truncate">
                      {item.problemTitle}
                    </h3>
                  </div>

                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${statusColor(item.status)}`}
                  >
                    {statusText(item.status)}
                  </span>
                </div>

                {/* Before vs After Photos */}
                <div className="p-4 grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
                      <span>BEFORE</span>
                      <span className="font-mono text-slate-500 font-normal">
                        {formatDateDMY(item.reportedDate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailCase(item)}
                      className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      {beforeUrl ? (
                        <img
                          src={beforeUrl}
                          alt="Before"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs text-slate-400 px-2 text-center">
                          {t(lang, 'kaizenNoBeforePhoto')}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
                      <span>AFTER</span>
                      <span className="font-mono text-slate-500 font-normal">
                        {formatDateDMY(item.resolvedDate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailCase(item)}
                      className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      {afterUrl ? (
                        <img
                          src={afterUrl}
                          alt="After"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs text-slate-400 px-2 text-center">
                          {t(lang, 'kaizenNoAfterPhoto')}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Metadata & Timeline */}
                <div className="px-5 pb-4 space-y-2.5 text-xs text-slate-600 flex-1">
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div className="min-w-0">
                      <div className="text-slate-400">{t(lang, 'kaizenReporterName')}</div>
                      <div className="font-medium text-slate-800 truncate">{item.reporterName}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-slate-400">{t(lang, 'kaizenSupervisorName')}</div>
                      <div className="font-medium text-slate-800 truncate">
                        {item.supervisorName || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span className={dur.isOverdue ? 'text-red-600 font-semibold' : 'text-slate-700'}>
                        {dur.durationDays !== null
                          ? `${item.resolvedDate ? '' : `${t(lang, 'kaizenElapsedPrefix')} `}${dur.durationDays} ${t(lang, 'daysUnit')}`
                          : '—'}
                      </span>
                      {dur.isOnTime === true && (
                        <span className="text-emerald-700">· {t(lang, 'kaizenOnTime')}</span>
                      )}
                      {dur.isOverdue && (
                        <span className="text-red-600">· {t(lang, 'kaizenLate')}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCase(item);
                            setShowForm(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          {t(lang, 'edit')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailCase(item)}
                        className="px-3 py-1.5 rounded-lg accent-soft-bg accent-text text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        {t(lang, 'viewDetail')}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showForm && (
        <KaizenFormModal
          lang={lang}
          user={user}
          departments={departments}
          settings={settings}
          editingCase={editingCase}
          onClose={() => {
            setShowForm(false);
            setEditingCase(null);
          }}
          onSaved={async () => {
            setShowForm(false);
            setEditingCase(null);
            await onRefresh();
            onToast(t(lang, 'kaizenSavedToast'), 'success');
          }}
          onToast={onToast}
        />
      )}

      {/* Detail Comparison / Approval Modal */}
      {detailCase && (
        <KaizenDetailModal
          lang={lang}
          user={user}
          caseItem={detailCase}
          onClose={() => setDetailCase(null)}
          onEdit={(rec) => {
            setDetailCase(null);
            setEditingCase(rec);
            setShowForm(true);
          }}
          onUpdated={async (updated) => {
            setDetailCase(updated);
            await onRefresh();
          }}
          onDeleted={async () => {
            setDetailCase(null);
            await onRefresh();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}

// ========================================================
// FORM MODAL: BEFORE (Reporter) + AFTER (Supervisor)
// ========================================================
interface KaizenFormModalProps {
  lang: Lang;
  user: PublicUser;
  departments: Department[];
  settings: SystemSettings;
  editingCase: KaizenCase | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

function KaizenFormModal({
  lang,
  user,
  departments,
  settings,
  editingCase,
  onClose,
  onSaved,
  onToast,
}: KaizenFormModalProps) {
  const activeDepts = useMemo(() => departments.filter((d) => d.active), [departments]);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [zone, setZone] = useState<AreaZone>(editingCase?.zone ?? 'A');
  const [departmentId, setDepartmentId] = useState(editingCase?.departmentId ?? '');
  const [locationDetail, setLocationDetail] = useState(editingCase?.locationDetail ?? '');
  const [criterionId, setCriterionId] = useState<string>(
    editingCase?.criterionId ? String(editingCase.criterionId) : ''
  );
  const [priority, setPriority] = useState<KaizenPriority>(editingCase?.priority ?? 'medium');
  const [status, setStatus] = useState<KaizenStatus>(
    editingCase?.status === 'closed' ? 'resolved' : editingCase?.status ?? 'open'
  );

  // Before fields
  const [problemTitle, setProblemTitle] = useState(editingCase?.problemTitle ?? '');
  const [problemDescription, setProblemDescription] = useState(editingCase?.problemDescription ?? '');
  const [reportedDate, setReportedDate] = useState(editingCase?.reportedDate ?? todayIso);
  const [reporterName, setReporterName] = useState(
    editingCase?.reporterName ?? (lang === 'th' ? user.displayNameTh : user.displayNameJa)
  );
  const [dueDate, setDueDate] = useState(editingCase?.dueDate ?? '');
  const [beforePhotos, setBeforePhotos] = useState<InspectionPhoto[]>(
    editingCase?.beforePhotos ? [...editingCase.beforePhotos] : []
  );

  // After fields (Supervisor)
  const [supervisorName, setSupervisorName] = useState(editingCase?.supervisorName ?? '');
  const [resolvedDate, setResolvedDate] = useState(editingCase?.resolvedDate ?? '');
  const [solutionDescription, setSolutionDescription] = useState(
    editingCase?.solutionDescription ?? ''
  );
  const [preventiveAction, setPreventiveAction] = useState(editingCase?.preventiveAction ?? '');
  const [afterPhotos, setAfterPhotos] = useState<InspectionPhoto[]>(
    editingCase?.afterPhotos ? [...editingCase.afterPhotos] : []
  );

  const [uploadingSide, setUploadingSide] = useState<'before' | 'after' | null>(null);
  const [saving, setSaving] = useState(false);

  const beforeCamRef = useRef<HTMLInputElement | null>(null);
  const beforeGalRef = useRef<HTMLInputElement | null>(null);
  const afterCamRef = useRef<HTMLInputElement | null>(null);
  const afterGalRef = useRef<HTMLInputElement | null>(null);

  const zoneDepts = useMemo(() => activeDepts.filter((d) => d.zone === zone), [activeDepts, zone]);

  const liveDuration = useMemo(() => {
    if (!reportedDate || !resolvedDate) return null;
    const d = daysBetweenIso(reportedDate, resolvedDate);
    return d !== null ? Math.max(0, d) : null;
  }, [reportedDate, resolvedDate]);

  async function handleUpload(side: 'before' | 'after', files: FileList | null) {
    if (!files || files.length === 0) return;
    const current = side === 'before' ? beforePhotos : afterPhotos;
    const remaining = 6 - current.length;
    if (remaining <= 0) return;
    setUploadingSide(side);
    try {
      const uploaded: InspectionPhoto[] = [];
      for (const file of Array.from(files).slice(0, remaining)) {
        const compressed = await compressImageFile(file, 1280, 0.78);
        const res = await api.uploadPhoto(compressed, side, '');
        uploaded.push(res.photo);
      }
      if (side === 'before') setBeforePhotos((prev) => [...prev, ...uploaded]);
      else {
        setAfterPhotos((prev) => [...prev, ...uploaded]);
        if (!resolvedDate) setResolvedDate(todayIso);
        if (status === 'open') setStatus('resolved');
      }
    } catch {
      onToast(t(lang, 'photoUploadError'), 'error');
    } finally {
      setUploadingSide(null);
      if (beforeCamRef.current) beforeCamRef.current.value = '';
      if (beforeGalRef.current) beforeGalRef.current.value = '';
      if (afterCamRef.current) afterCamRef.current.value = '';
      if (afterGalRef.current) afterGalRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!departmentId || !problemTitle.trim()) return;
    setSaving(true);
    try {
      const payload = {
        departmentId,
        locationDetail,
        criterionId: criterionId ? Number(criterionId) : null,
        priority,
        status,
        problemTitle: problemTitle.trim(),
        problemDescription,
        reportedDate,
        reporterName: reporterName.trim() || user.displayNameTh,
        beforePhotos,
        dueDate: dueDate || null,
        solutionDescription,
        preventiveAction,
        resolvedDate: resolvedDate || null,
        supervisorName: supervisorName.trim(),
        afterPhotos,
      };
      if (editingCase) {
        await api.updateKaizenCase(editingCase.id, payload);
      } else {
        await api.createKaizenCase(payload);
      }
      await onSaved();
    } catch {
      onToast('Failed to save record', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
      <div className="w-full max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingCase
              ? `${t(lang, 'edit')} ${editingCase.caseCode}`
              : t(lang, 'kaizenNewBtn')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* General Info */}
          <div className="grid sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'selectZone')}
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
                {(['A', 'B', 'C'] as AreaZone[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => {
                      setZone(z);
                      if (!activeDepts.some((d) => d.zone === z && d.id === departmentId)) {
                        setDepartmentId('');
                      }
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                      zone === z ? 'bg-white accent-text shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {z}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'selectDepartment')}
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="">{t(lang, 'selectDeptPlaceholder')}</option>
                {zoneDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'th' ? d.nameTh : d.nameJa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenPriorityLabel')}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as KaizenPriority)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="low">{t(lang, 'kaizenPriorityLow')}</option>
                <option value="medium">{t(lang, 'kaizenPriorityMedium')}</option>
                <option value="high">{t(lang, 'kaizenPriorityHigh')}</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenProblemTitle')} *
              </label>
              <input
                type="text"
                value={problemTitle}
                onChange={(e) => setProblemTitle(e.target.value)}
                required
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenCriterionLink')}
              </label>
              <select
                value={criterionId}
                onChange={(e) => setCriterionId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="">—</option>
                {FIVE_S_CRITERIA.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {lang === 'th' ? c.pillarTh : c.pillarJa}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* SECTION 1: BEFORE (Problem Reporter) */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-amber-900">
              {t(lang, 'kaizenBeforeSection')}
            </h3>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenReportedDate')}
                </label>
                <input
                  type="date"
                  value={reportedDate}
                  onChange={(e) => setReportedDate(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenReporterName')}
                </label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenDueDate')}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenLocationDetail')}
                </label>
                <input
                  type="text"
                  value={locationDetail}
                  onChange={(e) => setLocationDetail(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenProblemDesc')}
              </label>
              <textarea
                rows={3}
                value={problemDescription}
                onChange={(e) => setProblemDescription(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm resize-none"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'kaizenBeforePhotos')} ({beforePhotos.length}/6)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={beforeCamRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleUpload('before', e.target.files)}
                  />
                  <input
                    ref={beforeGalRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUpload('before', e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploadingSide === 'before' || beforePhotos.length >= 6}
                    onClick={() => beforeCamRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{t(lang, 'takePhoto')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingSide === 'before' || beforePhotos.length >= 6}
                    onClick={() => beforeGalRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{t(lang, 'pickGallery')}</span>
                  </button>
                </div>
              </div>
              {uploadingSide === 'before' && (
                <p className="text-xs accent-text">{t(lang, 'uploadingPhoto')}</p>
              )}
              {beforePhotos.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {beforePhotos.map((p) => (
                    <div
                      key={p.id}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white"
                    >
                      <img
                        src={getPhotoUrl(p.filename)}
                        alt="Before"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setBeforePhotos((prev) => prev.filter((item) => item.id !== p.id))
                        }
                        className="absolute top-1 right-1 h-6 w-6 rounded-md bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: AFTER (Supervisor Resolution) */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-emerald-900">
                {t(lang, 'kaizenAfterSection')}
              </h3>
              {liveDuration !== null && (
                <span className="font-mono text-xs font-semibold text-emerald-800">
                  {t(lang, 'kaizenDurationLabel')}: {liveDuration} {t(lang, 'daysUnit')}
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenResolvedDate')}
                </label>
                <input
                  type="date"
                  value={resolvedDate}
                  onChange={(e) => setResolvedDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'kaizenSupervisorName')}
                </label>
                <input
                  type="text"
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t(lang, 'status')}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as KaizenStatus)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="open">{t(lang, 'kaizenStatusOpen')}</option>
                  <option value="in_progress">{t(lang, 'kaizenStatusInProgress')}</option>
                  <option value="resolved">{t(lang, 'kaizenStatusResolved')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenSolutionDesc')}
              </label>
              <textarea
                rows={3}
                value={solutionDescription}
                onChange={(e) => setSolutionDescription(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'kaizenPreventiveAction')}
              </label>
              <input
                type="text"
                value={preventiveAction}
                onChange={(e) => setPreventiveAction(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'kaizenAfterPhotos')} ({afterPhotos.length}/6)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={afterCamRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleUpload('after', e.target.files)}
                  />
                  <input
                    ref={afterGalRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUpload('after', e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploadingSide === 'after' || afterPhotos.length >= 6}
                    onClick={() => afterCamRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{t(lang, 'takePhoto')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingSide === 'after' || afterPhotos.length >= 6}
                    onClick={() => afterGalRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{t(lang, 'pickGallery')}</span>
                  </button>
                </div>
              </div>
              {uploadingSide === 'after' && (
                <p className="text-xs accent-text">{t(lang, 'uploadingPhoto')}</p>
              )}
              {afterPhotos.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {afterPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white"
                    >
                      <img
                        src={getPhotoUrl(p.filename)}
                        alt="After"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setAfterPhotos((prev) => prev.filter((item) => item.id !== p.id))
                        }
                        className="absolute top-1 right-1 h-6 w-6 rounded-md bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={saving || !departmentId || !problemTitle.trim()}
              className="min-h-[44px] px-6 rounded-xl accent-bg text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {t(lang, 'kaizenSaveCase')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ========================================================
// DETAIL COMPARISON MODAL (Side-by-Side & Slider + Approval)
// ========================================================
interface KaizenDetailModalProps {
  lang: Lang;
  user: PublicUser;
  caseItem: KaizenCase;
  onClose: () => void;
  onEdit: (c: KaizenCase) => void;
  onUpdated: (c: KaizenCase) => Promise<void>;
  onDeleted: () => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

function KaizenDetailModal({
  lang,
  user,
  caseItem,
  onClose,
  onEdit,
  onUpdated,
  onDeleted,
  onToast,
}: KaizenDetailModalProps) {
  const [compareMode, setCompareMode] = useState<'side' | 'slider'>('side');
  const [beforeIdx, setBeforeIdx] = useState(0);
  const [afterIdx, setAfterIdx] = useState(0);
  const [executiveNote, setExecutiveNote] = useState(caseItem.executiveNote ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dur = computeKaizenDuration(caseItem);
  const beforePhoto = caseItem.beforePhotos[beforeIdx] ?? null;
  const afterPhoto = caseItem.afterPhotos[afterIdx] ?? null;
  const beforeUrl = beforePhoto ? getPhotoUrl(beforePhoto.filename) : null;
  const afterUrl = afterPhoto ? getPhotoUrl(afterPhoto.filename) : null;
  const canEdit = caseItem.status !== 'closed' || user.role === 'admin';

  async function handleReview(decision: 'closed' | 'in_progress') {
    setBusy(true);
    try {
      const res = await api.reviewKaizenCase(caseItem.id, decision, executiveNote);
      await onUpdated(res.caseItem);
      onToast(
        decision === 'closed' ? t(lang, 'kaizenStatusClosed') : t(lang, 'kaizenStatusInProgress'),
        'success'
      );
    } catch {
      onToast('Action failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await api.deleteKaizenCase(caseItem.id);
      await onDeleted();
    } catch {
      onToast('Delete failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
      <div className="w-full max-w-5xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-mono text-slate-500">
              {caseItem.caseCode} · {caseItem.departmentCode} (Zone {caseItem.zone}) ·{' '}
              {lang === 'th' ? caseItem.departmentNameTh : caseItem.departmentNameJa}
            </div>
            <h2 className="text-lg font-semibold text-slate-900 truncate">
              {caseItem.problemTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {beforeUrl && afterUrl && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setCompareMode('side')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    compareMode === 'side' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(lang, 'kaizenViewSideBySide')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompareMode('slider')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    compareMode === 'slider' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(lang, 'kaizenViewSlider')}</span>
                </button>
              </div>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(caseItem)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t(lang, 'edit')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Timeline Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-slate-700">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                <span>{t(lang, 'kaizenReportedDate')}:</span>
                <strong className="font-mono">{formatDateDMY(caseItem.reportedDate)}</strong>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <div className="inline-flex items-center gap-1.5 text-slate-700">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t(lang, 'kaizenResolvedDate')}:</span>
                <strong className="font-mono">{formatDateDMY(caseItem.resolvedDate)}</strong>
              </div>
            </div>
            <div className="font-mono font-bold tabular-nums text-slate-900">
              {t(lang, 'kaizenDurationLabel')}:{' '}
              {dur.durationDays !== null ? `${dur.durationDays} ${t(lang, 'daysUnit')}` : '—'}
              {dur.isOnTime === true && (
                <span className="ml-2 text-emerald-700">({t(lang, 'kaizenOnTime')})</span>
              )}
              {dur.isOverdue && (
                <span className="ml-2 text-red-600">({t(lang, 'kaizenLate')})</span>
              )}
            </div>
          </div>

          {/* Slider Mode vs Side-by-Side Mode */}
          {compareMode === 'slider' && beforeUrl && afterUrl ? (
            <BeforeAfterSlider
              lang={lang}
              beforeUrl={beforeUrl}
              afterUrl={afterUrl}
              beforeCaption={formatDateDMY(caseItem.reportedDate)}
              afterCaption={formatDateDMY(caseItem.resolvedDate)}
            />
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {/* Before Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-800 border-b border-amber-200 pb-1.5">
                  <span>BEFORE · {t(lang, 'kaizenBeforePhotos')}</span>
                  <span className="font-mono">{formatDateDMY(caseItem.reportedDate)}</span>
                </div>
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                  {beforeUrl ? (
                    <img
                      src={beforeUrl}
                      alt="Before"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain bg-slate-900"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">{t(lang, 'kaizenNoBeforePhoto')}</span>
                  )}
                </div>
                {caseItem.beforePhotos.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {caseItem.beforePhotos.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setBeforeIdx(idx)}
                        className={`h-14 w-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                          beforeIdx === idx ? 'border-amber-600' : 'border-transparent opacity-70'
                        }`}
                      >
                        <img
                          src={getPhotoUrl(p.filename)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* After Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 border-b border-emerald-200 pb-1.5">
                  <span>AFTER · {t(lang, 'kaizenAfterPhotos')}</span>
                  <span className="font-mono">{formatDateDMY(caseItem.resolvedDate)}</span>
                </div>
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                  {afterUrl ? (
                    <img
                      src={afterUrl}
                      alt="After"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain bg-slate-900"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">{t(lang, 'kaizenNoAfterPhoto')}</span>
                  )}
                </div>
                {caseItem.afterPhotos.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {caseItem.afterPhotos.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setAfterIdx(idx)}
                        className={`h-14 w-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                          afterIdx === idx ? 'border-emerald-600' : 'border-transparent opacity-70'
                        }`}
                      >
                        <img
                          src={getPhotoUrl(p.filename)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Explanations & Accountability */}
          <div className="grid md:grid-cols-2 gap-6 pt-2 border-t border-slate-100 text-sm">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-800">
                {t(lang, 'kaizenProblemDesc')}
              </div>
              <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                {caseItem.problemDescription || '—'}
              </p>
              <div className="text-xs text-slate-600 flex items-center gap-1.5 pt-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {t(lang, 'kaizenReporterName')}: <strong>{caseItem.reporterName}</strong>
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-emerald-800">
                {t(lang, 'kaizenSolutionDesc')}
              </div>
              <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                {caseItem.solutionDescription || '—'}
              </p>
              {caseItem.preventiveAction && (
                <p className="text-xs text-slate-600">
                  <strong>{t(lang, 'kaizenPreventiveAction')}:</strong> {caseItem.preventiveAction}
                </p>
              )}
              <div className="text-xs text-slate-600 flex items-center gap-1.5 pt-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {t(lang, 'kaizenSupervisorName')}:{' '}
                  <strong>{caseItem.supervisorName || '—'}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Admin Approval Controls */}
          {user.role === 'admin' && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <label className="block text-sm font-medium text-slate-700">
                {t(lang, 'kaizenExecNote')}
              </label>
              <input
                type="text"
                value={executiveNote}
                onChange={(e) => setExecutiveNote(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReview('closed')}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t(lang, 'kaizenCloseApprove')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReview('in_progress')}
                    className="min-h-[42px] px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{t(lang, 'kaizenReopen')}</span>
                  </button>
                </div>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="min-h-[42px] px-3 rounded-xl text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t(lang, 'deleteRecord')}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete()}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t(lang, 'deleteRecord')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      {t(lang, 'cancel')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
