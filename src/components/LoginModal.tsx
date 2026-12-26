import React, { useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from './ToastContainer';

export function LoginModal() {
  const { loginModalOpen, closeLoginModal, loginGoogle, loginEmail, registerEmail } = useAuth();
  const { t } = useI18n();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!loginModalOpen) return null;

  const handleClose = () => {
    closeLoginModal();
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginGoogle();
    } catch (error) {
      const msg = error instanceof Error ? error.message : t.modals.login.error;
      setErrorMsg(msg);
      showToast(`${t.modals.login.error}: ${msg}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'register' && password.length < 6) {
      setErrorMsg(t.modals.login.passwordMin);
      return;
    }

    if (mode === 'register' && !lgpdAccepted) {
      setErrorMsg('É necessário concordar com a Política de Privacidade (LGPD - Lei 13.709/2018) para criar uma conta.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginEmail(email.trim(), password);
      } else {
        await registerEmail(email.trim(), password);
        showToast(t.modals.login.registerSuccess, 'success');
      }
      setEmail('');
      setPassword('');
    } catch (error) {
      const msg = error instanceof Error ? error.message : t.modals.login.error;
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3 id="login-modal-title" className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            {mode === 'login' ? <LogIn className="w-5 h-5 shrink-0" /> : <UserPlus className="w-5 h-5 shrink-0" />}
            <span>{mode === 'login' ? t.modals.login.title : t.modals.login.registerTitle}</span>
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#4285F4] hover:bg-[#3367d6] text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <svg className="w-5 h-5 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.545-5.17 3.545-8.97z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.545v3.14C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.535 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.545C.565 8.58 0 10.74 0 12s.565 3.42 1.545 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0 7.565 0 3.515 2.7 1.545 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>{t.modals.login.google}</span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
            <span className="text-xs text-slate-400 font-medium">{t.modals.login.or}</span>
            <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.modals.login.email}
              className="w-full px-4 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a] focus:ring-2 focus:ring-[#1a5f7a]/15"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.modals.login.password}
              className="w-full px-4 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a] focus:ring-2 focus:ring-[#1a5f7a]/15"
            />
            {mode === 'register' && (
              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  className="mt-0.5 accent-[#1a5f7a] w-4 h-4 shrink-0"
                />
                <span>
                  Li e concordo com o tratamento dos meus dados pessoais nos termos da{' '}
                  <strong>Política de Privacidade e LGPD (Lei nº 13.709/2018)</strong>.
                </span>
              </label>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {mode === 'login' ? t.modals.login.submit : t.modals.login.registerSubmit}
            </button>
          </form>

          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => {
                setMode((prev) => (prev === 'login' ? 'register' : 'login'));
                setErrorMsg(null);
              }}
              className="min-h-[38px] px-2 text-sm font-medium text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
            >
              {mode === 'login' ? t.modals.login.register : t.modals.login.backToLogin}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
