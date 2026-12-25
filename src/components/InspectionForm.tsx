import React, { useMemo, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Info, Trash2, X } from 'lucide-react';
import {
  computeGrade,
  FIVE_S_CRITERIA,
  GRADE_META,
  SCORE_LEVELS,
  type AreaZone,
  type Department,
  type InspectionPhoto,
  type InspectionRecord,
  type Lang,
  type PhotoKind,
  type PublicUser,
  type SystemSettings,
} from '../shared/types';
import { api, getPhotoUrl } from '../lib/api';
import { t } from '../lib/i18n';
import { compressImageFile } from '../lib/imageUtils';
import { SignaturePad } from './SignaturePad';

interface InspectionFormProps {
  lang: Lang;
  user: PublicUser;
  departments: Department[];
  settings: SystemSettings;
  editingRecord: InspectionRecord | null;
  prefill?: { departmentId: string; zone: AreaZone; date: string } | null;
  onSaved: (record: InspectionRecord) => void;
  onCancel: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

interface DraftItem {
  criterionId: number;
  score: 2 | 4 | 6 | 8 | 10 | null;
  remark: string;
  photos: InspectionPhoto[];
}

export function InspectionForm({
  lang,
  user,
  departments,
  settings,
  editingRecord,
  prefill,
  onSaved,
  onCancel,
  onToast,
}: InspectionFormProps) {
  const activeDepts = useMemo(() => departments.filter((d) => d.active), [departments]);
  const initialZone: AreaZone = editingRecord?.zone ?? prefill?.zone ?? 'A';
  const initialDeptId = editingRecord?.departmentId ?? prefill?.departmentId ?? '';
  const initialDate =
    editingRecord?.inspectionDate ??
    prefill?.date ??
    `${settings.activeYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(
      new Date().getDate()
    ).padStart(2, '0')}`;

  const [zone, setZone] = useState<AreaZone>(initialZone);
  const [departmentId, setDepartmentId] = useState(initialDeptId);
  const [inspectionDate, setInspectionDate] = useState(initialDate);
  const [items, setItems] = useState<DraftItem[]>(() =>
    FIVE_S_CRITERIA.map((c) => {
      const existing = editingRecord?.items.find((it) => it.criterionId === c.id);
      return {
        criterionId: c.id,
        score: existing?.score ?? null,
        remark: existing?.remark ?? '',
        photos: existing?.photos ? [...existing.photos] : [],
      };
    })
  );
  const [overallNote, setOverallNote] = useState(editingRecord?.overallNote ?? '');
  const [correctiveAction, setCorrectiveAction] = useState(editingRecord?.correctiveAction ?? '');
  const [dueDate, setDueDate] = useState(editingRecord?.dueDate ?? '');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(
    editingRecord?.signatureDataUrl ?? null
  );
  const [photoKindByItem, setPhotoKindByItem] = useState<Record<number, PhotoKind>>({});
  const [uploadingItem, setUploadingItem] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const cameraRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const galleryRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const filteredDepts = useMemo(
    () => activeDepts.filter((d) => d.zone === zone),
    [activeDepts, zone]
  );

  const selectedDept = activeDepts.find((d) => d.id === departmentId) ?? null;

  const scoredCount = items.filter((it) => it.score !== null).length;
  const totalScore = items.reduce((sum, it) => sum + (it.score ?? 0), 0);
  const grade = scoredCount === 5 ? computeGrade(totalScore, settings.gradeThresholds) : null;
  const gradeInfo = grade ? GRADE_META[grade] : null;

  function setItemScore(criterionId: number, score: 2 | 4 | 6 | 8 | 10) {
    setItems((prev) =>
      prev.map((it) => (it.criterionId === criterionId ? { ...it, score } : it))
    );
  }

  function setItemRemark(criterionId: number, remark: string) {
    setItems((prev) =>
      prev.map((it) => (it.criterionId === criterionId ? { ...it, remark } : it))
    );
  }

  function removePhoto(criterionId: number, photoId: string) {
    setItems((prev) =>
      prev.map((it) =>
        it.criterionId === criterionId
          ? { ...it, photos: it.photos.filter((p) => p.id !== photoId) }
          : it
      )
    );
  }

  async function handleFilesSelected(criterionId: number, files: FileList | null) {
    if (!files || files.length === 0) return;
    const currentItem = items.find((i) => i.criterionId === criterionId);
    const remaining = 6 - (currentItem?.photos.length ?? 0);
    if (remaining <= 0) return;

    const toProcess = Array.from(files).slice(0, remaining);
    const kind: PhotoKind = photoKindByItem[criterionId] ?? 'evidence';
    setUploadingItem(criterionId);

    try {
      const uploaded: InspectionPhoto[] = [];
      for (const file of toProcess) {
        const compressed = await compressImageFile(file, 1280, 0.78);
        const res = await api.uploadPhoto(compressed, kind, '');
        uploaded.push(res.photo);
      }
      setItems((prev) =>
        prev.map((it) =>
          it.criterionId === criterionId
            ? { ...it, photos: [...it.photos, ...uploaded] }
            : it
        )
      );
    } catch {
      onToast(t(lang, 'photoUploadError'), 'error');
    } finally {
      setUploadingItem(null);
      if (cameraRefs.current[criterionId]) cameraRefs.current[criterionId]!.value = '';
      if (galleryRefs.current[criterionId]) galleryRefs.current[criterionId]!.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!departmentId || scoredCount < 5) {
      onToast(t(lang, 'missingFields'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payloadItems = items.map((it) => ({
        criterionId: it.criterionId,
        score: it.score as 2 | 4 | 6 | 8 | 10,
        remark: it.remark,
        photos: it.photos,
      }));

      const res = editingRecord
        ? await api.updateInspection(editingRecord.id, {
            items: payloadItems,
            overallNote,
            correctiveAction,
            dueDate: dueDate || null,
            signatureDataUrl,
          })
        : await api.createInspection({
            departmentId,
            inspectionDate,
            items: payloadItems,
            overallNote,
            correctiveAction,
            dueDate: dueDate || null,
            signatureDataUrl,
          });

      onToast(t(lang, 'saveSuccess'), 'success');
      onSaved(res.inspection);
    } catch {
      onToast(t(lang, 'missingFields'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const kindLabel = (k: PhotoKind) =>
    k === 'before'
      ? t(lang, 'photoKindBefore')
      : k === 'after'
        ? t(lang, 'photoKindAfter')
        : t(lang, 'photoKindEvidence');

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {editingRecord ? t(lang, 'editInspectTitle') : t(lang, 'inspectTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t(lang, 'inspectSubtitle')}</p>
        </div>
        {editingRecord && (
          <button
            type="button"
            onClick={onCancel}
            className="self-start sm:self-auto px-3.5 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
          >
            {t(lang, 'cancel')}
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Area & Auditor Info */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">{t(lang, 'sectionAreaInfo')}</h2>

            <div className="grid sm:grid-cols-2 gap-4">
              {/* Zone Selector */}
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'selectZone')}
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
                  {(['A', 'B', 'C'] as AreaZone[]).map((z) => (
                    <button
                      key={z}
                      type="button"
                      disabled={Boolean(editingRecord)}
                      onClick={() => {
                        setZone(z);
                        const match = activeDepts.find((d) => d.zone === z && d.id === departmentId);
                        if (!match) setDepartmentId('');
                      }}
                      className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                        zone === z
                          ? 'bg-white accent-text shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t(lang, 'zoneLabel')} {z}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date */}
              <div>
                <label
                  htmlFor="inspection-date"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  {t(lang, 'inspectionDate')}
                </label>
                <input
                  id="inspection-date"
                  type="date"
                  value={inspectionDate}
                  disabled={Boolean(editingRecord)}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {/* Department Selector */}
              <div>
                <label
                  htmlFor="dept-select"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  {t(lang, 'selectDepartment')}
                </label>
                <select
                  id="dept-select"
                  value={departmentId}
                  disabled={Boolean(editingRecord)}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm disabled:bg-slate-50"
                >
                  <option value="">{t(lang, 'selectDeptPlaceholder')}</option>
                  {filteredDepts.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {lang === 'th' ? dept.nameTh : dept.nameJa}
                    </option>
                  ))}
                </select>
              </div>

              {/* Auto-bound Auditor */}
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'auditorAutoField')}
                </span>
                <div className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center text-sm text-slate-800 font-medium truncate">
                  {editingRecord
                    ? lang === 'th'
                      ? editingRecord.auditorNameTh
                      : editingRecord.auditorNameJa
                    : lang === 'th'
                      ? user.displayNameTh
                      : user.displayNameJa}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Five Criteria Scoring + Per-Item Photo Upload */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-base font-semibold text-slate-900">
                {t(lang, 'sectionCriteria')}
              </h2>
              <span className="text-xs text-slate-500">{t(lang, 'scoreRequiredNote')}</span>
            </div>

            {FIVE_S_CRITERIA.map((criterion, idx) => {
              const draft = items.find((i) => i.criterionId === criterion.id)!;
              const currentKind = photoKindByItem[criterion.id] ?? 'evidence';
              const showPhotoHint =
                settings.requirePhotoOnLowScore &&
                draft.score !== null &&
                draft.score <= 6 &&
                draft.photos.length === 0;

              return (
                <div
                  key={criterion.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-700">
                          {idx + 1}. {criterion.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'th' ? criterion.pillarTh : criterion.pillarJa}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 leading-snug">
                        {lang === 'th' ? criterion.titleTh : criterion.titleJa}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {lang === 'th' ? criterion.detailTh : criterion.detailJa}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {draft.score ?? '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">/ 10</div>
                    </div>
                  </div>

                  {/* Touch-friendly Score Buttons */}
                  <div className="grid grid-cols-5 gap-2">
                    {SCORE_LEVELS.map((lvl) => {
                      const active = draft.score === lvl.value;
                      return (
                        <button
                          key={lvl.value}
                          type="button"
                          onClick={() => setItemScore(criterion.id, lvl.value)}
                          className={`min-h-[56px] px-1 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'accent-bg accent-border text-white shadow-xs'
                              : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="font-mono text-lg font-bold leading-none tabular-nums">
                            {lvl.value}
                          </span>
                          <span
                            className={`text-[10px] sm:text-[11px] font-medium leading-tight text-center ${
                              active ? 'text-white/95' : 'text-slate-600'
                            }`}
                          >
                            {lvl.labelEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Photo Evidence Controls */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Kind selector */}
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100">
                        {(['evidence', 'before', 'after'] as PhotoKind[]).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            onClick={() =>
                              setPhotoKindByItem((prev) => ({ ...prev, [criterion.id]: kind }))
                            }
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                              currentKind === kind
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {kindLabel(kind)}
                          </button>
                        ))}
                      </div>

                      {/* Camera + Gallery Buttons */}
                      <div className="flex items-center gap-2">
                        <input
                          ref={(el) => {
                            cameraRefs.current[criterion.id] = el;
                          }}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handleFilesSelected(criterion.id, e.target.files)}
                        />
                        <input
                          ref={(el) => {
                            galleryRefs.current[criterion.id] = el;
                          }}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => handleFilesSelected(criterion.id, e.target.files)}
                        />
                        <button
                          type="button"
                          disabled={uploadingItem === criterion.id || draft.photos.length >= 6}
                          onClick={() => cameraRefs.current[criterion.id]?.click()}
                          className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-4 h-4" />
                          <span>{t(lang, 'takePhoto')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={uploadingItem === criterion.id || draft.photos.length >= 6}
                          onClick={() => galleryRefs.current[criterion.id]?.click()}
                          className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>{t(lang, 'pickGallery')}</span>
                        </button>
                      </div>
                    </div>

                    {uploadingItem === criterion.id && (
                      <p className="text-xs accent-text font-medium">{t(lang, 'uploadingPhoto')}</p>
                    )}

                    {showPhotoHint && (
                      <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        <Info className="w-4 h-4 shrink-0" />
                        <span>{t(lang, 'photoRequiredHint')}</span>
                      </div>
                    )}

                    {draft.photos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {draft.photos.map((photo) => {
                          const url = getPhotoUrl(photo.filename);
                          return (
                            <div
                              key={photo.id}
                              className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                            >
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(url)}
                                className="w-full h-full block cursor-pointer"
                              >
                                <img
                                  src={url}
                                  alt={kindLabel(photo.kind)}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1 text-[11px] font-medium text-white">
                                {kindLabel(photo.kind)}
                              </div>
                              <button
                                type="button"
                                onClick={() => removePhoto(criterion.id, photo.id)}
                                aria-label="Remove photo"
                                className="absolute top-1.5 right-1.5 h-7 w-7 rounded-lg bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <input
                      type="text"
                      value={draft.remark}
                      onChange={(e) => setItemRemark(criterion.id, e.target.value)}
                      placeholder={t(lang, 'itemRemarkPlaceholder')}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-sm text-slate-800 placeholder:text-slate-400"
                    />
                  </div>
                </div>
              );
            })}
          </section>

          {/* 3. Summary Notes, Corrective Action & Signature */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">{t(lang, 'sectionSummary')}</h2>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t(lang, 'overallNoteLabel')}
              </label>
              <textarea
                rows={3}
                value={overallNote}
                onChange={(e) => setOverallNote(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 resize-none"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'correctiveActionLabel')}
                </label>
                <input
                  type="text"
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'dueDateLabel')}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <SignaturePad
              lang={lang}
              value={signatureDataUrl}
              onChange={setSignatureDataUrl}
            />
          </section>
        </div>

        {/* Sticky Live Score Summary Column */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-600">
                {t(lang, 'totalScoreLabel')}
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {scoredCount} / 5
              </span>
            </div>

            <div className="flex items-end justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-5xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totalScore}
                </span>
                <span className="font-mono text-lg text-slate-400">/ 50</span>
              </div>
              {gradeInfo && (
                <div className="text-right">
                  <div className={`font-mono text-2xl font-bold ${gradeInfo.textClass}`}>
                    {gradeInfo.letter}
                  </div>
                  <div className={`text-xs font-medium ${gradeInfo.textClass}`}>
                    {lang === 'th' ? gradeInfo.labelTh : gradeInfo.labelJa}
                  </div>
                </div>
              )}
            </div>

            {/* Selected dept summary */}
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">{t(lang, 'department')}</span>
                <span className="font-medium text-slate-900 text-right truncate">
                  {selectedDept
                    ? lang === 'th'
                      ? selectedDept.nameTh
                      : selectedDept.nameJa
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">{t(lang, 'inspectionDate')}</span>
                <span className="font-mono text-slate-800">{inspectionDate}</span>
              </div>
            </div>

            {/* Mini breakdown */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {FIVE_S_CRITERIA.map((c) => {
                const val = items.find((it) => it.criterionId === c.id)?.score ?? null;
                const photoCount = items.find((it) => it.criterionId === c.id)?.photos.length ?? 0;
                return (
                  <div key={c.id} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-600 truncate">
                      {c.code} · {lang === 'th' ? c.pillarTh : c.pillarJa}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      {photoCount > 0 && (
                        <span className="text-slate-400">
                          {photoCount} {t(lang, 'photosAttached')}
                        </span>
                      )}
                      <span className={val !== null ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                        {val !== null ? `${val}` : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={submitting || !departmentId || scoredCount < 5}
              className="w-full min-h-[48px] rounded-xl accent-bg text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
            >
              <Check className="w-4 h-4" />
              <span>
                {editingRecord ? t(lang, 'updateInspection') : t(lang, 'submitInspection')}
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Evidence preview"
            referrerPolicy="no-referrer"
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </form>
  );
}
