import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  FIVE_S_CRITERIA,
  GRADE_META,
  type InspectionRecord,
  type InspectionStatus,
  type Lang,
  type PhotoKind,
  type PublicUser,
  type SystemSettings,
} from '../shared/types';
import { ANNUAL_SUMMARY_2568, ANNUAL_SUMMARY_2569 } from '../data/annualSummaries';
import { computeAnnualOverview } from '../lib/annualAnalytics';
import { api, getPhotoUrl } from '../lib/api';
import { formatThaiJapaneseYear, t } from '../lib/i18n';
import { AnnualComparisonView, AnnualYearTableView } from './AnnualScoresView';

type HistoryTab = 'compare' | 'y2568' | 'y2569' | 'records';

interface HistoryViewProps {
  lang: Lang;
  user: PublicUser;
  inspections: InspectionRecord[];
  initialTab?: HistoryTab;
  onSelectRecord: (rec: InspectionRecord) => void;
  onEditRecord: (rec: InspectionRecord) => void;
}

export function HistoryView({
  lang,
  user,
  inspections,
  initialTab = 'compare',
  onSelectRecord,
  onEditRecord,
}: HistoryViewProps) {
  const [activeTab, setActiveTab] = useState<HistoryTab>(initialTab);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InspectionStatus>('all');
  const [yearFilter, setYearFilter] = useState<'all' | number>('all');

  const overview2568 = useMemo(() => computeAnnualOverview(ANNUAL_SUMMARY_2568.rows), []);
  const overview2569 = useMemo(() => computeAnnualOverview(ANNUAL_SUMMARY_2569.rows), []);

  const availableYears = useMemo(() => {
    const years = new Set<number>([2025, 2026]);
    for (const rec of inspections) years.add(rec.year);
    return Array.from(years).sort((a, b) => b - a);
  }, [inspections]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inspections.filter((rec) => {
      if (yearFilter !== 'all' && rec.year !== yearFilter) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.departmentCode.toLowerCase().includes(q) ||
        rec.departmentNameTh.toLowerCase().includes(q) ||
        rec.departmentNameJa.toLowerCase().includes(q) ||
        rec.auditorNameTh.toLowerCase().includes(q) ||
        rec.auditorNameJa.toLowerCase().includes(q) ||
        rec.inspectionDate.includes(q)
      );
    });
  }, [inspections, query, statusFilter, yearFilter]);

  const statusText = (status: InspectionStatus) =>
    status === 'approved'
      ? t(lang, 'statusApproved')
      : status === 'returned'
        ? t(lang, 'statusReturned')
        : t(lang, 'statusPending');

  const statusColor = (status: InspectionStatus) =>
    status === 'approved'
      ? 'text-emerald-700'
      : status === 'returned'
        ? 'text-red-700'
        : 'text-amber-700';

  const plantDiff = Math.round((overview2569.avgPct - overview2568.avgPct) * 10) / 10;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          {t(lang, 'historyTitle')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t(lang, 'historySubtitle')}</p>
      </div>

      {/* Primary View Tabs inside History & Approval */}
      <div
        role="tablist"
        aria-label={t(lang, 'historyTitle')}
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-200/70 w-full sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'compare'}
          onClick={() => setActiveTab('compare')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'compare'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>{t(lang, 'historyTabCompare')}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'y2568'}
          onClick={() => setActiveTab('y2568')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'y2568'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>{t(lang, 'annualYearLabel2568')}</span>
          <span className="font-mono text-[11px] text-slate-500">
            {overview2568.avgPct.toFixed(1)}%
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'y2569'}
          onClick={() => setActiveTab('y2569')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'y2569'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>{t(lang, 'annualYearLabel2569')}</span>
          <span className="font-mono text-[11px] text-blue-700">
            {overview2569.avgPct.toFixed(1)}%
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'records'}
          onClick={() => setActiveTab('records')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'records'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>{t(lang, 'historyTabRecords')}</span>
          <span className="font-mono text-[11px] text-slate-500">({inspections.length})</span>
        </button>
      </div>

      {/* Tab 1: Year-over-Year Comparison Charts & Table */}
      {activeTab === 'compare' && <AnnualComparisonView lang={lang} />}

      {/* Tab 2: Year 2568 (2025) Full Summary Table */}
      {activeTab === 'y2568' && (
        <AnnualYearTableView
          lang={lang}
          dataset={ANNUAL_SUMMARY_2568}
          otherYearDataset={ANNUAL_SUMMARY_2569}
        />
      )}

      {/* Tab 3: Year 2569 (2026) Full Summary Table */}
      {activeTab === 'y2569' && (
        <AnnualYearTableView
          lang={lang}
          dataset={ANNUAL_SUMMARY_2569}
          otherYearDataset={ANNUAL_SUMMARY_2568}
        />
      )}

      {/* Tab 4: Live Inspection Records & 2-Tier Approval */}
      {activeTab === 'records' && (
        <div className="space-y-5">
          {/* Quick Year Summary Strip */}
          <div className="grid sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('y2568')}
              className="text-left bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-4 cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500">
                {t(lang, 'annualYearLabel2568')}
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {overview2568.avgPct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-500">
                  {ANNUAL_SUMMARY_2568.rows.length} {t(lang, 'deptUnit')}
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('y2569')}
              className="text-left bg-white rounded-xl border border-slate-200 hover:border-blue-300 p-4 cursor-pointer"
            >
              <div className="text-xs font-medium text-blue-700">
                {t(lang, 'annualYearLabel2569')}
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-xl font-bold text-blue-900 tabular-nums">
                  {overview2569.avgPct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-500">
                  {ANNUAL_SUMMARY_2569.rows.length} {t(lang, 'deptUnit')}
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare')}
              className="text-left bg-white rounded-xl border border-slate-200 hover:border-emerald-300 p-4 cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500">
                {t(lang, 'historyTabCompare')}
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span
                  className={`font-mono text-xl font-bold tabular-nums ${
                    plantDiff >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {plantDiff > 0 ? `+${plantDiff.toFixed(1)}` : plantDiff.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-500 truncate max-w-[160px]">
                  {t(lang, 'annualCompareAvgDiff')}
                </span>
              </div>
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(lang, 'searchPlaceholder')}
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>

            <select
              value={yearFilter === 'all' ? 'all' : String(yearFilter)}
              onChange={(e) =>
                setYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label={t(lang, 'yearLabel')}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono font-medium text-slate-800"
            >
              <option value="all">{t(lang, 'historyYearAll')}</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {formatThaiJapaneseYear(y, lang)}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 self-start">
              {(['all', 'pending', 'approved', 'returned'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                    statusFilter === s
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s === 'all' ? t(lang, 'filterAll') : statusText(s)}
                </button>
              ))}
            </div>
          </div>

          {/* List */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 pl-5 pr-3 text-left">{t(lang, 'inspectionDate')}</th>
                  <th className="py-3 px-3 text-left">{t(lang, 'department')}</th>
                  <th className="py-3 px-3 text-left hidden md:table-cell">{t(lang, 'auditorAutoField')}</th>
                  <th className="py-3 px-3 text-right">{t(lang, 'score')}</th>
                  <th className="py-3 px-3 text-left">{t(lang, 'status')}</th>
                  <th className="py-3 pl-3 pr-5 text-right">{t(lang, 'viewDetail')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rec) => {
                  const photoCount = rec.items.reduce((sum, it) => sum + it.photos.length, 0);
                  const canEdit =
                    user.role === 'admin' ||
                    (rec.auditorId === user.id && rec.status !== 'approved');
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {rec.inspectionDate}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-medium text-slate-900">
                          {lang === 'th' ? rec.departmentNameTh : rec.departmentNameJa}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono">{t(lang, 'zoneLabel')} {rec.zone}</span>
                          {photoCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Camera className="w-3 h-3" />
                                {photoCount}
                              </span>
                            </>
                          )}
                          {rec.isDemo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700">{t(lang, 'demoDataBadge')}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 hidden md:table-cell">
                        {lang === 'th' ? rec.auditorNameTh : rec.auditorNameJa}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {rec.totalScore}
                        </span>
                        <span className="font-mono text-xs text-slate-400"> / 50</span>
                        <span
                          className={`ml-2 font-mono font-bold ${GRADE_META[rec.grade].textClass}`}
                        >
                          {rec.grade}
                        </span>
                      </td>
                      <td className={`py-3.5 px-3 text-xs font-semibold whitespace-nowrap ${statusColor(rec.status)}`}>
                        {statusText(rec.status)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditRecord(rec)}
                              title={t(lang, 'edit')}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              {t(lang, 'edit')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            className="px-3 py-1.5 rounded-lg accent-soft-bg accent-text text-xs font-semibold hover:opacity-90 cursor-pointer"
                          >
                            {t(lang, 'viewDetail')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
          </div>
        </div>
      )}
    </div>
  );
}

interface DetailModalProps {
  lang: Lang;
  user: PublicUser;
  settings: SystemSettings;
  record: InspectionRecord;
  onClose: () => void;
  onEdit: (rec: InspectionRecord) => void;
  onUpdated: (rec: InspectionRecord) => void;
  onDeleted: (id: string) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export function InspectionDetailModal({
  lang,
  user,
  settings,
  record,
  onClose,
  onEdit,
  onUpdated,
  onDeleted,
  onToast,
}: DetailModalProps) {
  const [reviewComment, setReviewComment] = useState(record.reviewComment ?? '');
  const [busy, setBusy] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canEdit =
    user.role === 'admin' || (record.auditorId === user.id && record.status !== 'approved');

  const kindLabel = (k: PhotoKind) =>
    k === 'before'
      ? t(lang, 'photoKindBefore')
      : k === 'after'
        ? t(lang, 'photoKindAfter')
        : t(lang, 'photoKindEvidence');

  async function handleReview(decision: 'approved' | 'returned') {
    setBusy(true);
    try {
      const res = await api.reviewInspection(record.id, decision, reviewComment);
      onUpdated(res.inspection);
      onToast(
        decision === 'approved' ? t(lang, 'statusApproved') : t(lang, 'statusReturned'),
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
      await api.deleteInspection(record.id);
      onDeleted(record.id);
      onClose();
    } catch {
      onToast('Failed to delete record', 'error');
    } finally {
      setBusy(false);
    }
  }

  const gradeInfo = GRADE_META[record.grade];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
      <div className="w-full max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden print-break-inside-avoid">
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-mono">
              {record.departmentCode} · {record.inspectionDate} · {t(lang, 'zoneLabel')} {record.zone}
            </div>
            <h2 className="text-lg font-semibold text-slate-900 truncate">
              {lang === 'th' ? record.departmentNameTh : record.departmentNameJa}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t(lang, 'printReport')}</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(record);
                }}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t(lang, 'edit')}</span>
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

        {/* Printable Body */}
        <div className="p-6 space-y-6">
          {/* Print header */}
          <div className="hidden print-only border-b border-slate-300 pb-4 mb-4">
            <h1 className="text-xl font-bold">{lang === 'th' ? settings.systemTitleTh : settings.systemTitleJa}</h1>
            <p className="text-sm text-slate-600">{settings.companyName}</p>
          </div>

          {/* Summary Row */}
          <div className="grid sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200">
            <div className="sm:col-span-2 grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">{t(lang, 'department')}</div>
                <div className="font-medium text-slate-900">
                  {lang === 'th' ? record.departmentNameTh : record.departmentNameJa}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t(lang, 'inspectionDate')}</div>
                <div className="font-mono text-slate-900">{record.inspectionDate}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t(lang, 'auditorAutoField')}</div>
                <div className="font-medium text-slate-900">
                  {lang === 'th' ? record.auditorNameTh : record.auditorNameJa}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t(lang, 'status')}</div>
                <div
                  className={`font-semibold ${
                    record.status === 'approved'
                      ? 'text-emerald-700'
                      : record.status === 'returned'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {record.status === 'approved'
                    ? t(lang, 'statusApproved')
                    : record.status === 'returned'
                      ? t(lang, 'statusReturned')
                      : t(lang, 'statusPending')}
                </div>
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                  {record.totalScore}
                </span>
                <span className="font-mono text-base text-slate-400">/ 50</span>
              </div>
              <div className={`font-mono text-sm font-bold ${gradeInfo.textClass}`}>
                {t(lang, 'grade')} {gradeInfo.letter} · {lang === 'th' ? gradeInfo.labelTh : gradeInfo.labelJa}
              </div>
            </div>
          </div>

          {/* 5 Criteria Details & Photos */}
          <div className="space-y-4">
            {FIVE_S_CRITERIA.map((criterion, idx) => {
              const item = record.items.find((it) => it.criterionId === criterion.id);
              return (
                <div
                  key={criterion.id}
                  className="p-4 rounded-xl border border-slate-200 space-y-3 print-break-inside-avoid"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono">
                        {idx + 1}. {criterion.code} · {lang === 'th' ? criterion.pillarTh : criterion.pillarJa}
                      </div>
                      <div className="font-semibold text-sm text-slate-900 mt-0.5">
                        {lang === 'th' ? criterion.titleTh : criterion.titleJa}
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-slate-900 shrink-0 tabular-nums">
                      {item?.score ?? '—'} <span className="text-xs font-normal text-slate-400">/ 10</span>
                    </div>
                  </div>
                  {item?.remark && (
                    <p className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2">
                      {item.remark}
                    </p>
                  )}
                  {item && item.photos.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {item.photos.map((photo) => {
                        const url = getPhotoUrl(photo.filename);
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 cursor-pointer"
                          >
                            <img
                              src={url}
                              alt={kindLabel(photo.kind)}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/65 text-white text-[10px] py-0.5 text-center">
                              {kindLabel(photo.kind)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Notes & Signature */}
          {(record.overallNote || record.correctiveAction || record.signatureDataUrl) && (
            <div className="grid sm:grid-cols-2 gap-4 pt-2 print-break-inside-avoid">
              <div className="space-y-3 text-sm">
                {record.overallNote && (
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, 'overallNoteLabel')}
                    </div>
                    <p className="mt-1 text-slate-800">{record.overallNote}</p>
                  </div>
                )}
                {record.correctiveAction && (
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, 'correctiveActionLabel')}
                    </div>
                    <p className="mt-1 text-slate-800">
                      {record.correctiveAction}
                      {record.dueDate && (
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          ({t(lang, 'dueDateLabel')}: {record.dueDate})
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>

              {record.signatureDataUrl && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1.5">
                    {t(lang, 'signatureLabel')}
                  </div>
                  <div className="border border-slate-200 rounded-xl p-2 bg-white inline-block">
                    <img
                      src={record.signatureDataUrl}
                      alt="Auditor signature"
                      className="h-16 w-auto object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Approval Info */}
          {record.approvedByName && (
            <div className="text-xs text-slate-600 pt-3 border-t border-slate-100">
              <span className="font-medium">{t(lang, 'certifiedBy')}:</span> {record.approvedByName}
              {record.approvedAt && (
                <span className="ml-2 font-mono text-slate-400">
                  ({record.approvedAt.slice(0, 16).replace('T', ' ')})
                </span>
              )}
              {record.reviewComment && (
                <p className="mt-1 text-slate-700">{record.reviewComment}</p>
              )}
            </div>
          )}

          {/* Admin 2-Tier Review Controls */}
          {user.role === 'admin' && (
            <div className="pt-4 border-t border-slate-200 space-y-3 no-print">
              <label className="block text-sm font-medium text-slate-700">
                {t(lang, 'reviewCommentLabel')}
              </label>
              <input
                type="text"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={t(lang, 'reviewCommentPlaceholder')}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview('approved')}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t(lang, 'approve')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview('returned')}
                    className="min-h-[42px] px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{t(lang, 'returnForFix')}</span>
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
                    <span className="text-xs text-red-700">{t(lang, 'confirmDelete')}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDelete}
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

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/92 flex items-center justify-center p-4 no-print"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full evidence"
            referrerPolicy="no-referrer"
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
