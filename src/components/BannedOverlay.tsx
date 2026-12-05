import { Ban, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';

export function BannedOverlay() {
  const { isBanned, banReason, logout } = useAuth();
  const { t } = useI18n();

  if (!isBanned) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-5">
      <div className="bg-zinc-900 border-2 border-rose-500 rounded-2xl p-8 sm:p-10 max-w-md w-full text-center text-white shadow-2xl">
        <div className="w-16 h-16 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto mb-5">
          <Ban className="w-9 h-9" />
        </div>
        <h2 className="text-2xl font-bold text-rose-500 mb-3">{t.banned.title}</h2>
        <p className="text-sm text-zinc-300 leading-relaxed mb-5">{t.banned.message}</p>
        <div className="bg-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-300 mb-6">
          <span className="font-semibold text-white">{t.banned.reason}</span>{' '}
          {banReason || t.banned.defaultReason}
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          {t.banned.logout}
        </button>
      </div>
    </div>
  );
}
