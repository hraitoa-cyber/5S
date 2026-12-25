import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { Lang, PublicBootstrapInfo, PublicUser } from '../shared/types';
import { api, ApiError, setAuthToken } from '../lib/api';
import { t } from '../lib/i18n';

const FACTORY_HERO_IMG = '/src/assets/images/factory_5s_aisle_1798094935769.jpg';

interface LoginScreenProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  bootstrap: PublicBootstrapInfo;
  onAuthenticated: (user: PublicUser, token: string) => void;
  onBootstrapRefresh: () => void;
}

export function LoginScreen({
  lang,
  onChangeLang,
  bootstrap,
  onAuthenticated,
  onBootstrapRefresh,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'auditor' | 'admin'>(
    bootstrap.adminSetupRequired ? 'admin' : 'auditor'
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [lockSeconds, setLockSeconds] = useState<number>(0);

  const sortedAuditors = useMemo(() => {
    return [...bootstrap.auditorNames].sort((a, b) =>
      lang === 'th'
        ? a.displayNameTh.localeCompare(b.displayNameTh, 'th')
        : a.displayNameJa.localeCompare(b.displayNameJa, 'ja')
    );
  }, [bootstrap.auditorNames, lang]);

  React.useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const isSetupFlow = mode === 'admin' && bootstrap.adminSetupRequired;
  const title = lang === 'th' ? bootstrap.systemTitleTh : bootstrap.systemTitleJa;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetupFlow) {
      if (password.trim().length < 8) {
        setError(t(lang, 'passwordMinLength'));
        return;
      }
      if (password.trim() !== confirmPassword.trim()) {
        setError(t(lang, 'passwordMismatch'));
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.setupAdmin(password.trim());
        setAuthToken(res.token);
        onBootstrapRefresh();
        onAuthenticated(res.user, res.token);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t(lang, 'invalidCredentials'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const loginUser = mode === 'admin' ? 'ANUCHA00' : username.trim();
    if (!loginUser || !password.trim()) {
      setError(t(lang, 'invalidCredentials'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login(loginUser, password.trim());
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.data?.locked) {
          const secs = Number(err.data.remainingSec || 300);
          setLockSeconds(secs);
          setError(t(lang, 'lockoutMessage'));
        } else if (typeof err.data?.remainingAttempts === 'number') {
          setError(
            `${t(lang, 'invalidCredentials')} (${t(lang, 'remainingAttempts')} ${err.data.remainingAttempts} ${t(lang, 'times')})`
          );
        } else {
          setError(err.message || t(lang, 'invalidCredentials'));
        }
      } else {
        setError(t(lang, 'invalidCredentials'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-white">
      {/* Left visual showcase (desktop) */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-slate-900 items-stretch">
        {!imgFailed ? (
          <img
            src={FACTORY_HERO_IMG}
            alt="5S Manufacturing Floor"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20 flex flex-col justify-between p-10 text-white">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm border border-white/25 font-mono text-sm font-bold tracking-tight">
              5S
            </span>
            <span className="text-lg font-semibold tracking-tight">{bootstrap.companyName}</span>
          </div>
          <div className="max-w-lg space-y-4">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight" style={{ textWrap: 'balance' }}>
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-200">{t(lang, 'appTagline')}</p>
            <div className="pt-4 border-t border-white/20 flex items-center gap-6 text-xs text-slate-200 font-medium">
              <span>整理 · Seiri</span>
              <span>整頓 · Seiton</span>
              <span>清掃 · Seiso</span>
              <span>清潔 · Seiketsu</span>
              <span>躾 · Shitsuke</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right login panel */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 bg-[#f5f6f8] lg:bg-white">
        {/* Top language switch row */}
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg accent-bg text-white font-mono text-sm font-bold">
              5S
            </span>
            <span className="font-semibold text-slate-900 text-base truncate">{title}</span>
          </div>
          <div className="hidden lg:block text-sm text-slate-500">{bootstrap.companyName}</div>
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 lg:bg-slate-100">
            <button
              type="button"
              onClick={() => onChangeLang('th')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                lang === 'th' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ไทย
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('ja')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                lang === 'ja' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              日本語
            </button>
          </div>
        </div>

        {/* Center form */}
        <div className="w-full max-w-md mx-auto my-8 lg:my-0">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-slate-900 tracking-tight" style={{ textWrap: 'balance' }}>
              {isSetupFlow ? t(lang, 'setupAdminTitle') : t(lang, 'loginTitle')}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isSetupFlow ? t(lang, 'setupAdminSubtitle') : t(lang, 'loginSubtitle')}
            </p>
          </div>

          {/* Role segmented tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/60 lg:bg-slate-100 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('auditor');
                setError(null);
                setPassword('');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer ${
                mode === 'auditor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'loginTabAuditor')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError(null);
                setPassword('');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer ${
                mode === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'loginTabAdmin')}</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {mode === 'auditor' ? (
              <div>
                <label htmlFor="auditor-select" className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'usernameLabel')}
                </label>
                <select
                  id="auditor-select"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:border-slate-500"
                >
                  <option value="">{t(lang, 'selectAuditorPlaceholder')}</option>
                  {sortedAuditors.map((aud) => (
                    <option key={aud.id} value={aud.username}>
                      {lang === 'th' ? aud.displayNameTh : `${aud.displayNameJa} (${aud.displayNameTh})`}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="admin-id" className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'adminIdLabel')}
                </label>
                <input
                  id="admin-id"
                  type="text"
                  value="ANUCHA00"
                  readOnly
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-mono text-sm font-medium"
                />
              </div>
            )}

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                {isSetupFlow
                  ? t(lang, 'newPasswordLabel')
                  : mode === 'admin'
                    ? t(lang, 'adminPasswordLabel')
                    : t(lang, 'passwordLabel')}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isSetupFlow ? 'new-password' : 'current-password'}
                  required
                  placeholder={mode === 'auditor' ? '••••••••' : ''}
                  className="w-full min-h-[48px] pl-3.5 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono focus:border-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetupFlow && (
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t(lang, 'confirmPasswordLabel')}
                </label>
                <input
                  id="confirm-password"
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono focus:border-slate-500"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2"
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {error}
                  {lockSeconds > 0 && (
                    <span className="ml-1.5 font-mono font-semibold">
                      ({Math.floor(lockSeconds / 60)}:{String(lockSeconds % 60).padStart(2, '0')})
                    </span>
                  )}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || lockSeconds > 0}
              className="w-full min-h-[48px] rounded-xl accent-bg text-white text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
            >
              {submitting
                ? t(lang, 'loggingIn')
                : isSetupFlow
                  ? t(lang, 'setupAdminButton')
                  : t(lang, 'loginButton')}
            </button>
          </form>

          {bootstrap.adminSetupRequired && mode === 'auditor' && (
            <div className="mt-5 text-xs text-slate-600 text-center">
              <button
                type="button"
                onClick={() => setMode('admin')}
                className="accent-text font-medium hover:underline cursor-pointer"
              >
                {t(lang, 'setupAdminTitle')} (ANUCHA00)
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500 text-center lg:text-left">
          {t(lang, 'loginFooterNote')}
        </p>
      </div>
    </div>
  );
}
