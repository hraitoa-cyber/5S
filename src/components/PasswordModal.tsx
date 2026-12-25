import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Lang } from '../shared/types';
import { api, ApiError } from '../lib/api';
import { t } from '../lib/i18n';

interface PasswordModalProps {
  lang: Lang;
  onClose: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export function PasswordModal({ lang, onClose, onToast }: PasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.trim().length < 6) {
      setError(t(lang, 'newPassLabel'));
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError(t(lang, 'passwordMismatch'));
      return;
    }
    setSaving(true);
    try {
      await api.changePassword(currentPassword.trim(), newPassword.trim());
      onToast(t(lang, 'passwordUpdated'), 'success');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error updating password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">{t(lang, 'changePassTitle')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t(lang, 'currentPassLabel')}
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t(lang, 'newPassLabel')}
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t(lang, 'confirmPasswordLabel')}
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[42px] rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 min-h-[42px] rounded-xl accent-bg text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {t(lang, 'savePassword')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
