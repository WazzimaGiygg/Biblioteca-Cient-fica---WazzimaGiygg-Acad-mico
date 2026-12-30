import { Home, BookOpen, BookA, BarChart3, Shield, Sliders } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { AppRoute } from '../types/academico';

interface MobileBottomNavProps {
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
  forceMobile?: boolean;
}

export function MobileBottomNav({
  currentPage,
  onNavigate,
  forceMobile = false,
}: MobileBottomNavProps) {
  const { isAdmin, canViewModerationPanel } = useAuth();
  const { t } = useI18n();

  const items: Array<{
    id: AppRoute['page'];
    label: string;
    icon: typeof Home;
    route: AppRoute;
    isAdminTab?: boolean;
  }> = [
    { id: 'home', label: t.header.home, icon: Home, route: { page: 'home' } },
    { id: 'articles', label: t.header.articles, icon: BookOpen, route: { page: 'articles' } },
    { id: 'dictionaries', label: 'Dicionários', icon: BookA, route: { page: 'dictionaries' } },
    { id: 'metrics', label: 'Métricas', icon: BarChart3, route: { page: 'metrics' } },
    { id: 'privacy', label: 'Privacidade', icon: Shield, route: { page: 'privacy' } },
  ];

  if (canViewModerationPanel) {
    items.push({
      id: 'admin',
      label: isAdmin ? 'Admin' : 'Moderação',
      icon: Sliders,
      route: { page: 'admin' },
      isAdminTab: true,
    });
  }

  return (
    <nav
      aria-label="Navegação mobile principal"
      className={`fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_18px_rgba(15,23,42,0.08)] no-print pb-[env(safe-area-inset-bottom)] ${
        forceMobile ? 'block max-w-[430px] mx-auto border-x' : 'md:hidden'
      }`}
    >
      <div
        className={`grid ${items.length >= 6 ? 'grid-cols-6' : 'grid-cols-5'} h-14 items-center`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            currentPage === item.id ||
            (item.id === 'articles' && currentPage === 'view-article');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.route)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                active
                  ? item.isAdminTab
                    ? 'text-amber-600 dark:text-amber-400 font-bold'
                    : 'text-[#1a5f7a] dark:text-[#61a5c2] font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.4 : 2} />
              <span className="text-[10px] leading-none tracking-tight whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
