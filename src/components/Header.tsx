import { useState, useRef, useEffect } from 'react';
import { Bell, BellOff, Globe, LogIn, LogOut, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { getInitials, getTimeAgo } from '../utils/formatters';
import type { AppRoute, Locale } from '../types/academico';

interface HeaderProps {
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
}

export function Header({ currentPage, onNavigate }: HeaderProps) {
  const {
    user,
    isAdmin,
    isBanned,
    notifications,
    unreadCount,
    openLoginModal,
    logout,
    markAsRead,
    markAllAsRead,
  } = useAuth();
  const { locale, setLocale, t } = useI18n();

  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const displayName = user?.displayName || (user?.email ? user.email.split('@')[0] : t.nav.visitor);

  return (
    <header className="sticky top-0 z-50 bg-gradient-to-r from-[#1a1a2e] to-[#16213e] text-white shadow-md no-print">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Brand Zone */}
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="flex items-center gap-3 text-left cursor-pointer shrink-0 group"
        >
          <img
            src="/Favicom.png"
            alt="WazzimaGiygg Logo"
            className="h-9 w-9 rounded-lg object-cover bg-white/10"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight whitespace-nowrap group-hover:text-[#61a5c2] transition-colors">
              {t.header.title}
            </span>
            <span className="block text-[11px] text-slate-300 font-normal whitespace-nowrap">
              {t.header.subtitle}
            </span>
          </div>
        </button>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              currentPage === 'home'
                ? 'text-white border-b-2 border-[#61a5c2]'
                : 'hover:text-white'
            }`}
          >
            {t.header.home}
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'articles' })}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              currentPage === 'articles'
                ? 'text-white border-b-2 border-[#61a5c2]'
                : 'hover:text-white'
            }`}
          >
            {t.header.articles}
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'metrics' })}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              currentPage === 'metrics'
                ? 'text-white border-b-2 border-[#61a5c2]'
                : 'hover:text-white'
            }`}
          >
            Métricas
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'privacy' })}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
              currentPage === 'privacy'
                ? 'text-white border-b-2 border-[#61a5c2]'
                : 'hover:text-white'
            }`}
          >
            {t.header.privacy}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'admin' })}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                currentPage === 'admin'
                  ? 'text-amber-300 border-b-2 border-amber-300 font-bold'
                  : 'text-amber-200 hover:text-white'
              }`}
            >
              Painel Admin
            </button>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Language Selector */}
          <div className="flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-full px-2.5 py-1">
            <Globe className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label="Seletor de idioma"
              className="bg-transparent text-xs text-white focus:outline-none cursor-pointer pr-1"
            >
              <option value="pt-BR" className="bg-[#1a1a2e] text-white">
                Português
              </option>
              <option value="en-US" className="bg-[#1a1a2e] text-white">
                English
              </option>
              <option value="es-ES" className="bg-[#1a1a2e] text-white">
                Español
              </option>
            </select>
          </div>

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={t.notifications.title}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#e94560] text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center border-2 border-[#1a1a2e] tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] max-h-96 overflow-y-auto bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 sticky top-0 bg-white dark:bg-slate-900">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">{t.notifications.title}</h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllAsRead()}
                      className="text-[11px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                    >
                      {t.notifications.markAllRead}
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="py-8 px-4 text-center text-slate-400">
                    <BellOff className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-xs">{t.notifications.empty}</p>
                  </div>
                ) : (
                  <div>
                    {notifications.slice(0, 10).map((notif) => (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => void markAsRead(notif.id)}
                        className={`w-full text-left px-4 py-3 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer ${
                          notif.lida ? '' : 'bg-sky-50/70 dark:bg-sky-950/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {notif.titulo || t.notifications.new}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {getTimeAgo(notif.timestamp, locale)}
                          </span>
                        </div>
                        {notif.mensagem && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{notif.mensagem}</p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User Info & Auth Button */}
          {user && !isBanned ? (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#e94560] to-[#ff6b6b] flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(displayName)
                )}
              </div>
              <div className="hidden sm:block leading-tight max-w-[140px]">
                <div className="text-xs font-semibold truncate">{displayName}</div>
                {user.email && (
                  <div className="text-[10px] text-slate-300 truncate">{user.email}</div>
                )}
              </div>
              {isAdmin && (
                <span className="hidden sm:inline-block text-[10px] font-bold text-rose-200 uppercase tracking-wider">
                  {t.admin.adminBadge}
                </span>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.nav.logout}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300">
                <UserIcon className="w-4 h-4" />
                <span>{t.nav.visitor}</span>
              </div>
              <button
                type="button"
                onClick={openLoginModal}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t.nav.login}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Navigation Sub-row */}
      <div className="flex md:hidden items-center justify-center gap-6 px-4 pb-2.5 text-xs font-medium text-slate-300 border-t border-white/10 pt-2">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className={`whitespace-nowrap cursor-pointer ${
            currentPage === 'home' ? 'text-white font-bold underline underline-offset-4' : ''
          }`}
        >
          {t.header.home}
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'articles' })}
          className={`whitespace-nowrap cursor-pointer ${
            currentPage === 'articles' ? 'text-white font-bold underline underline-offset-4' : ''
          }`}
        >
          {t.header.articles}
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'metrics' })}
          className={`whitespace-nowrap cursor-pointer ${
            currentPage === 'metrics' ? 'text-white font-bold underline underline-offset-4' : ''
          }`}
        >
          Métricas
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'privacy' })}
          className={`whitespace-nowrap cursor-pointer ${
            currentPage === 'privacy' ? 'text-white font-bold underline underline-offset-4' : ''
          }`}
        >
          {t.header.privacy}
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate({ page: 'admin' })}
            className={`whitespace-nowrap cursor-pointer ${
              currentPage === 'admin'
                ? 'text-amber-300 font-bold underline underline-offset-4'
                : 'text-amber-200'
            }`}
          >
            Admin
          </button>
        )}
      </div>
    </header>
  );
}
