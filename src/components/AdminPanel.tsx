import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, Palette, Plus, ScrollText, Users } from 'lucide-react';
import {
  THEME_PRESETS,
  type AreaZone,
  type AuditLogEntry,
  type Department,
  type Lang,
  type PublicUser,
  type SystemSettings,
  type ThemePresetId,
} from '../shared/types';
import { api, ApiError } from '../lib/api';
import { t } from '../lib/i18n';

interface AdminPanelProps {
  lang: Lang;
  settings: SystemSettings;
  departments: Department[];
  onSettingsUpdated: (s: SystemSettings) => void;
  onDepartmentsRefresh: () => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

type AdminTab = 'users' | 'depts' | 'brand' | 'logs';

export function AdminPanel({
  lang,
  settings,
  departments,
  onSettingsUpdated,
  onDepartmentsRefresh,
  onToast,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  // New Auditor form
  const [newEmpCode, setNewEmpCode] = useState('');
  const [newNameTh, setNewNameTh] = useState('');
  const [newNameJa, setNewNameJa] = useState('');
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // New Department form
  const [deptCode, setDeptCode] = useState('');
  const [deptNameTh, setDeptNameTh] = useState('');
  const [deptNameJa, setDeptNameJa] = useState('');
  const [deptZone, setDeptZone] = useState<AreaZone>('A');

  // Settings form
  const [draftSettings, setDraftSettings] = useState<SystemSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  async function loadUsers() {
    try {
      const res = await api.adminGetUsers();
      setUsers(res.users);
    } catch {
      onToast('Failed to load users', 'error');
    }
  }

  async function loadLogs() {
    try {
      const res = await api.adminGetLogs();
      setLogs(res.logs);
    } catch {
      onToast('Failed to load audit logs', 'error');
    }
  }

  useEffect(() => {
    if (tab === 'users') void loadUsers();
    if (tab === 'logs') void loadLogs();
  }, [tab]);

  async function handleToggleUser(u: PublicUser) {
    try {
      await api.adminUpdateUser(u.id, { active: !u.active });
      await loadUsers();
      onToast(`${u.displayNameTh}: ${!u.active ? t(lang, 'activeLabel') : t(lang, 'disabledLabel')}`, 'success');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  }

  async function handleAddAuditor(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.adminCreateUser({
        empCode: newEmpCode.trim(),
        displayNameTh: newNameTh.trim(),
        displayNameJa: newNameJa.trim() || newNameTh.trim(),
      });
      setNewEmpCode('');
      setNewNameTh('');
      setNewNameJa('');
      await loadUsers();
      onToast(t(lang, 'addAuditor'), 'success');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to create auditor', 'error');
    }
  }

  async function handleResetPassword(userId: string) {
    if (resetPasswordVal.trim().length < 4) return;
    try {
      await api.adminUpdateUser(userId, { newPassword: resetPasswordVal.trim() });
      setResetUserId(null);
      setResetPasswordVal('');
      onToast(t(lang, 'passwordUpdated'), 'success');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Reset failed', 'error');
    }
  }

  async function handleAddDept(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createDepartment({
        code: deptCode.trim().toUpperCase(),
        nameTh: deptNameTh.trim(),
        nameJa: deptNameJa.trim() || deptNameTh.trim(),
        zone: deptZone,
      });
      setDeptCode('');
      setDeptNameTh('');
      setDeptNameJa('');
      await onDepartmentsRefresh();
      onToast(t(lang, 'addDept'), 'success');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to add department', 'error');
    }
  }

  async function handleToggleDept(dept: Department) {
    try {
      await api.updateDepartment(dept.id, { active: !dept.active });
      await onDepartmentsRefresh();
    } catch {
      onToast('Failed to update department', 'error');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.updateSettings(draftSettings);
      onSettingsUpdated(res.settings);
      onToast(t(lang, 'settingsSaved'), 'success');
    } catch {
      onToast('Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'users', label: t(lang, 'adminTabUsers'), icon: Users },
    { id: 'depts', label: t(lang, 'adminTabDepts'), icon: Building2 },
    { id: 'brand', label: t(lang, 'adminTabBrand'), icon: Palette },
    { id: 'logs', label: t(lang, 'adminTabLogs'), icon: ScrollText },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          {t(lang, 'adminTitle')}
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 overflow-x-auto max-w-full">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Users */}
      {tab === 'users' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddAuditor}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'empCodeLabel')}
              </label>
              <input
                type="text"
                value={newEmpCode}
                onChange={(e) => setNewEmpCode(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'nameThLabel')}
              </label>
              <input
                type="text"
                value={newNameTh}
                onChange={(e) => setNewNameTh(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'nameJaLabel')}
              </label>
              <input
                type="text"
                value={newNameJa}
                onChange={(e) => setNewNameJa(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-lg accent-bg text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'addAuditor')}</span>
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                    <th className="py-3 pl-5 pr-3 text-left">{t(lang, 'nameThLabel')}</th>
                    <th className="py-3 px-3 text-left">{t(lang, 'nameJaLabel')}</th>
                    <th className="py-3 px-3 text-left">ID</th>
                    <th className="py-3 px-3 text-right">Audits</th>
                    <th className="py-3 px-3 text-left">{t(lang, 'status')}</th>
                    <th className="py-3 pl-3 pr-5 text-right">{t(lang, 'resetPassword')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-900">{u.displayNameTh}</td>
                      <td className="py-3 px-3 text-slate-600">{u.displayNameJa}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500">{u.empCodeMasked}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                        {u.auditCount}
                      </td>
                      <td className="py-3 px-3">
                        {u.role === 'admin' ? (
                          <span className="text-xs font-semibold accent-text">ADMIN</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleUser(u)}
                            className={`text-xs font-semibold cursor-pointer hover:underline ${
                              u.active ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {u.active ? t(lang, 'activeLabel') : t(lang, 'disabledLabel')}
                          </button>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        {resetUserId === u.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="text"
                              value={resetPasswordVal}
                              onChange={(e) => setResetPasswordVal(e.target.value)}
                              placeholder={t(lang, 'newTempPassword')}
                              className="w-36 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => handleResetPassword(u.id)}
                              className="px-2.5 py-1 rounded-lg accent-bg text-white text-xs font-semibold cursor-pointer"
                            >
                              OK
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetUserId(null);
                                setResetPasswordVal('');
                              }}
                              className="px-2 py-1 text-xs text-slate-500 cursor-pointer"
                            >
                              {t(lang, 'cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setResetUserId(u.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>{t(lang, 'resetPassword')}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Departments */}
      {tab === 'depts' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddDept}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'deptCodeLabel')}
              </label>
              <input
                type="text"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                required
                placeholder="L11"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'deptNameThLabel')}
              </label>
              <input
                type="text"
                value={deptNameTh}
                onChange={(e) => setDeptNameTh(e.target.value)}
                required
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'deptNameJaLabel')}
              </label>
              <input
                type="text"
                value={deptNameJa}
                onChange={(e) => setDeptNameJa(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(lang, 'zoneLabel')}
              </label>
              <select
                value={deptZone}
                onChange={(e) => setDeptZone(e.target.value as AreaZone)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="A">Zone A</option>
                <option value="B">Zone B</option>
                <option value="C">Zone C</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-lg accent-bg text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'addDept')}</span>
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                    <th className="py-3 pl-5 pr-3 text-left">{t(lang, 'deptCodeLabel')}</th>
                    <th className="py-3 px-3 text-left">{t(lang, 'deptNameThLabel')}</th>
                    <th className="py-3 px-3 text-left">{t(lang, 'deptNameJaLabel')}</th>
                    <th className="py-3 px-3 text-left">{t(lang, 'zoneLabel')}</th>
                    <th className="py-3 pl-3 pr-5 text-right">{t(lang, 'status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 font-mono font-semibold text-slate-700">
                        {d.code}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{d.nameTh}</td>
                      <td className="py-3 px-3 text-slate-600">{d.nameJa}</td>
                      <td className="py-3 px-3 font-mono text-slate-700">{d.zone}</td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleDept(d)}
                          className={`text-xs font-semibold cursor-pointer hover:underline ${
                            d.active ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {d.active ? t(lang, 'activeLabel') : t(lang, 'disabledLabel')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Branding & Thresholds */}
      {tab === 'brand' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 max-w-2xl"
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t(lang, 'brandTitleTh')}
              </label>
              <input
                type="text"
                value={draftSettings.systemTitleTh}
                onChange={(e) =>
                  setDraftSettings((s) => ({ ...s, systemTitleTh: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t(lang, 'brandTitleJa')}
              </label>
              <input
                type="text"
                value={draftSettings.systemTitleJa}
                onChange={(e) =>
                  setDraftSettings((s) => ({ ...s, systemTitleJa: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t(lang, 'companyNameLabel')}
              </label>
              <input
                type="text"
                value={draftSettings.companyName}
                onChange={(e) =>
                  setDraftSettings((s) => ({ ...s, companyName: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t(lang, 'activeYearLabel')}
              </label>
              <input
                type="number"
                min={2020}
                max={2040}
                value={draftSettings.activeYear}
                onChange={(e) =>
                  setDraftSettings((s) => ({ ...s, activeYear: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">
              {t(lang, 'themeColorLabel')}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(Object.keys(THEME_PRESETS) as ThemePresetId[]).map((presetId) => {
                const preset = THEME_PRESETS[presetId];
                const active = draftSettings.themePreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() =>
                      setDraftSettings((s) => ({ ...s, themePreset: presetId }))
                    }
                    className={`min-h-[46px] px-3 rounded-xl border flex items-center gap-2.5 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-md shrink-0"
                      style={{ backgroundColor: preset.accent }}
                    />
                    <span className="truncate">
                      {lang === 'th' ? preset.labelTh : preset.labelJa}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">
              {t(lang, 'gradeThresholdTitle')}
            </span>
            <div className="grid grid-cols-4 gap-3">
              {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                <div key={letter}>
                  <label className="block text-xs font-mono font-semibold text-slate-500 mb-1">
                    {t(lang, 'grade')} {letter} ≥
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    value={draftSettings.gradeThresholds[letter]}
                    onChange={(e) =>
                      setDraftSettings((s) => ({
                        ...s,
                        gradeThresholds: {
                          ...s.gradeThresholds,
                          [letter]: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={draftSettings.requirePhotoOnLowScore}
              onChange={(e) =>
                setDraftSettings((s) => ({ ...s, requirePhotoOnLowScore: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            <span>{t(lang, 'requirePhotoLabel')}</span>
          </label>

          <button
            type="submit"
            disabled={savingSettings}
            className="min-h-[46px] px-6 rounded-xl accent-bg text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {t(lang, 'saveSettings')}
          </button>
        </form>
      )}

      {/* Tab 4: Audit Logs */}
      {tab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                  <th className="py-3 pl-5 pr-3 text-left">{t(lang, 'auditLogTime')}</th>
                  <th className="py-3 px-3 text-left">{t(lang, 'auditLogActor')}</th>
                  <th className="py-3 px-3 text-left">{t(lang, 'auditLogAction')}</th>
                  <th className="py-3 pl-3 pr-5 text-left">{t(lang, 'auditLogDetail')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-5 pr-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                      {entry.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                      {entry.actorName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-slate-600">{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
