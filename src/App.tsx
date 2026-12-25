import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Columns2,
  Grid3x3,
  KeyRound,
  LogOut,
  PlusCircle,
  Settings,
} from 'lucide-react';
import {
  THEME_PRESETS,
  type AreaZone,
  type Department,
  type InspectionRecord,
  type KaizenCase,
  type Lang,
  type PublicBootstrapInfo,
  type PublicUser,
  type SystemSettings,
} from './shared/types';
import { api, getAuthToken, setAuthToken } from './lib/api';
import { t } from './lib/i18n';
import { AdminPanel } from './components/AdminPanel';
import { DashboardView } from './components/DashboardView';
import { HistoryView, InspectionDetailModal } from './components/HistoryAndDetailView';
import { InspectionForm } from './components/InspectionForm';
import { KaizenView } from './components/KaizenView';
import { LoginScreen } from './components/LoginScreen';
import { MonthlyMatrixView } from './components/MonthlyMatrixView';
import { PasswordModal } from './components/PasswordModal';

type ViewId = 'dashboard' | 'inspect' | 'kaizen' | 'history' | 'matrix' | 'admin';

export default function App() {
  const [lang, setLang] = useState<Lang>('th');
  const [bootstrap, setBootstrap] = useState<PublicBootstrapInfo | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);

  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [kaizenCases, setKaizenCases] = useState<KaizenCase[]>([]);

  const [view, setView] = useState<ViewId>('dashboard');
  const [historyInitialTab, setHistoryInitialTab] = useState<'compare' | 'y2568' | 'y2569' | 'records'>('compare');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    Math.min(12, Math.max(1, new Date().getMonth() + 1))
  );
  const [zoneFilter, setZoneFilter] = useState<'ALL' | AreaZone>('ALL');

  const [editingRecord, setEditingRecord] = useState<InspectionRecord | null>(null);
  const [prefill, setPrefill] = useState<{ departmentId: string; zone: AreaZone; date: string } | null>(null);
  const [detailRecord, setDetailRecord] = useState<InspectionRecord | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, kind: 'success' | 'error' = 'success') => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Apply dynamic theme preset variables to :root
  useEffect(() => {
    const presetId = settings?.themePreset ?? bootstrap?.themePreset ?? 'steel';
    const preset = THEME_PRESETS[presetId] ?? THEME_PRESETS.steel;
    const root = document.documentElement;
    root.style.setProperty('--accent', preset.accent);
    root.style.setProperty('--accent-hover', preset.hover);
    root.style.setProperty('--accent-soft', preset.soft);
    root.style.setProperty('--accent-ring', preset.ring);
  }, [settings?.themePreset, bootstrap?.themePreset]);

  // Update HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const loadBootstrap = useCallback(async () => {
    try {
      const info = await api.bootstrap();
      setBootstrap(info);
      setSelectedYear(info.activeYear);
      setBootError(null);
    } catch {
      setBootError('Unable to connect to the server');
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const refreshData = useCallback(async () => {
    try {
      const [sRes, dRes, iRes, kRes] = await Promise.all([
        api.getSettings(),
        api.getDepartments(),
        api.getInspections(),
        api.getKaizenCases(),
      ]);
      setSettings(sRes.settings);
      setDepartments(dRes.departments);
      setInspections(iRes.inspections);
      setKaizenCases(kRes.cases);
    } catch {
      // Ignored if logged out mid-flight
    }
  }, []);

  const refreshDepartments = useCallback(async () => {
    const dRes = await api.getDepartments();
    setDepartments(dRes.departments);
  }, []);

  // Load workspace data + subscribe to real-time SSE after login
  useEffect(() => {
    if (!user) return;
    void refreshData();

    const token = getAuthToken();
    if (!token) return;
    const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);

    const handleSync = () => {
      void refreshData();
    };
    es.addEventListener('inspections_changed', handleSync);
    es.addEventListener('kaizen_changed', handleSync);
    es.addEventListener('departments_changed', handleSync);
    es.addEventListener('settings_changed', handleSync);
    es.addEventListener('users_changed', () => void loadBootstrap());

    return () => {
      es.close();
    };
  }, [user, refreshData, loadBootstrap]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Ignore error on logout
    }
    setAuthToken(null);
    setUser(null);
    setDetailRecord(null);
    setEditingRecord(null);
    setView('dashboard');
    void loadBootstrap();
  }

  async function handleLoadDemo() {
    setDemoBusy(true);
    try {
      await api.adminLoadDemoData();
      await refreshData();
      showToast(t(lang, 'loadDemoData'), 'success');
    } catch {
      showToast('Failed to load demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleClearDemo() {
    setDemoBusy(true);
    try {
      await api.adminClearDemoData();
      await refreshData();
      showToast(t(lang, 'clearDemoData'), 'success');
    } catch {
      showToast('Failed to clear demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  }

  // Initial loading / error state
  if (!bootstrap) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f6f8] p-6">
        <div className="text-sm text-slate-600">
          {bootError ? (
            <div className="text-center space-y-3">
              <p className="text-red-600">{bootError}</p>
              <button
                type="button"
                onClick={() => void loadBootstrap()}
                className="px-4 py-2 rounded-lg accent-bg text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <span>Loading...</span>
          )}
        </div>
      </div>
    );
  }

  // Auth gate
  if (!user || !settings) {
    if (user && !settings) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f5f6f8] text-sm text-slate-600">
          Loading...
        </div>
      );
    }
    return (
      <LoginScreen
        lang={lang}
        onChangeLang={setLang}
        bootstrap={bootstrap}
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setView('dashboard');
        }}
        onBootstrapRefresh={() => void loadBootstrap()}
      />
    );
  }

  const systemTitle = lang === 'th' ? settings.systemTitleTh : settings.systemTitleJa;
  const navItems: Array<{
    id: ViewId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t(lang, 'navDashboard'), icon: BarChart3 },
    { id: 'inspect', label: t(lang, 'navInspect'), icon: PlusCircle },
    { id: 'kaizen', label: t(lang, 'navKaizen'), icon: Columns2 },
    { id: 'history', label: t(lang, 'navHistory'), icon: ClipboardList },
    { id: 'matrix', label: t(lang, 'navMatrix'), icon: Grid3x3 },
    ...(user.role === 'admin'
      ? [{ id: 'admin' as ViewId, label: t(lang, 'navAdmin'), icon: Settings }]
      : []),
  ];

  const mobileNavItems =
    user.role === 'admin'
      ? navItems.filter((n) => n.id !== 'matrix').slice(0, 5)
      : navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-slate-200 z-30 no-print">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <span className="h-9 w-9 rounded-lg accent-bg text-white font-mono text-sm font-bold flex items-center justify-center shrink-0">
            5S
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">{systemTitle}</div>
            <div className="text-[11px] text-slate-500 truncate">{settings.companyName}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'inspect') {
                    setEditingRecord(null);
                    setPrefill(null);
                  }
                  if (item.id === 'history') {
                    setHistoryInitialTab('compare');
                  }
                  setView(item.id);
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'accent-soft-bg accent-text font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {user.role === 'admin' ? t(lang, 'roleAdmin') : t(lang, 'roleAuditor')}
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {lang === 'th' ? user.displayNameTh : user.displayNameJa}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t(lang, 'navPassword')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title={t(lang, 'logout')}
              className="h-9 w-9 rounded-lg border border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (compact single-line contract) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden h-8 w-8 rounded-lg accent-bg text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
              5S
            </span>
            <span className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
              {navItems.find((n) => n.id === view)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Bilingual switch */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100">
              <button
                type="button"
                onClick={() => setLang('th')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  lang === 'th' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ไทย
              </button>
              <button
                type="button"
                onClick={() => setLang('ja')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  lang === 'ja' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                日本語
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t(lang, 'logout')}
              className="lg:hidden h-9 w-9 rounded-lg border border-slate-200 text-slate-600 inline-flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
          {view === 'dashboard' && (
            <DashboardView
              lang={lang}
              user={user}
              settings={settings}
              departments={departments}
              inspections={inspections}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              zoneFilter={zoneFilter}
              onChangeYear={setSelectedYear}
              onChangeMonth={setSelectedMonth}
              onChangeZone={setZoneFilter}
              onStartInspection={() => {
                setEditingRecord(null);
                setPrefill(null);
                setView('inspect');
              }}
              onSelectRecord={(rec) => setDetailRecord(rec)}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
              demoBusy={demoBusy}
            />
          )}

          {view === 'inspect' && (
            <InspectionForm
              lang={lang}
              user={user}
              departments={departments}
              settings={settings}
              editingRecord={editingRecord}
              prefill={prefill}
              onSaved={async (saved) => {
                setEditingRecord(null);
                setPrefill(null);
                await refreshData();
                setSelectedYear(saved.year);
                setSelectedMonth(saved.month);
                setHistoryInitialTab('records');
                setView('history');
              }}
              onCancel={() => {
                setEditingRecord(null);
                setPrefill(null);
                setHistoryInitialTab('records');
                setView('history');
              }}
              onToast={showToast}
            />
          )}

          {view === 'kaizen' && (
            <KaizenView
              lang={lang}
              user={user}
              settings={settings}
              departments={departments}
              cases={kaizenCases}
              selectedYear={selectedYear}
              onChangeYear={setSelectedYear}
              onRefresh={refreshData}
              onToast={showToast}
            />
          )}

          {view === 'history' && (
            <HistoryView
              key={historyInitialTab}
              lang={lang}
              user={user}
              inspections={inspections}
              initialTab={historyInitialTab}
              onSelectRecord={(rec) => setDetailRecord(rec)}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setPrefill(null);
                setView('inspect');
              }}
            />
          )}

          {view === 'matrix' && (
            <MonthlyMatrixView
              lang={lang}
              settings={settings}
              departments={departments}
              inspections={inspections}
              selectedYear={selectedYear}
              onChangeYear={setSelectedYear}
              onSelectRecord={(rec) => setDetailRecord(rec)}
              onQuickInspect={(dept, year, month) => {
                const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(
                  Math.min(28, new Date().getDate())
                ).padStart(2, '0')}`;
                setEditingRecord(null);
                setPrefill({ departmentId: dept.id, zone: dept.zone, date: dateStr });
                setView('inspect');
              }}
            />
          )}

          {view === 'admin' && user.role === 'admin' && (
            <AdminPanel
              lang={lang}
              settings={settings}
              departments={departments}
              onSettingsUpdated={(s) => {
                setSettings(s);
                setSelectedYear(s.activeYear);
                void loadBootstrap();
              }}
              onDepartmentsRefresh={refreshDepartments}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe no-print"
        style={{ height: '62px' }}
      >
        <div
          className="grid h-full"
          style={{ gridTemplateColumns: `repeat(${mobileNavItems.length}, minmax(0, 1fr))` }}
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'inspect') {
                    setEditingRecord(null);
                    setPrefill(null);
                  }
                  if (item.id === 'history') {
                    setHistoryInitialTab('compare');
                  }
                  setView(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 cursor-pointer ${
                  active ? 'accent-text' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium truncate max-w-full leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Inspection Detail / Approval / Print Modal */}
      {detailRecord && (
        <InspectionDetailModal
          lang={lang}
          user={user}
          settings={settings}
          record={detailRecord}
          onClose={() => setDetailRecord(null)}
          onEdit={(rec) => {
            setEditingRecord(rec);
            setPrefill(null);
            setView('inspect');
          }}
          onUpdated={(updated) => {
            setDetailRecord(updated);
            void refreshData();
          }}
          onDeleted={() => {
            setDetailRecord(null);
            void refreshData();
          }}
          onToast={showToast}
        />
      )}

      {/* Password Change Modal */}
      {showPasswordModal && (
        <PasswordModal
          lang={lang}
          onClose={() => setShowPasswordModal(false)}
          onToast={showToast}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border no-print ${
            toast.kind === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
