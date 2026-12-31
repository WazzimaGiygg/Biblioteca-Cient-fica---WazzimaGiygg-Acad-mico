import { useState, useEffect, useCallback } from 'react';
import { I18nProvider } from './i18n/I18nContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ExtensionProvider, useExtensions } from './context/ExtensionContext';
import { ToastProvider, useToast } from './components/ToastContainer';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Footer, type DeviceMode } from './components/Footer';
import { LibraryPage } from './components/LibraryPage';
import { ArticleReaderPage } from './components/ArticleReaderPage';
import { ArticleEditorPage } from './components/ArticleEditorPage';
import { PrivacyPage } from './components/PrivacyPage';
import { ScholarMetricsPage } from './components/ScholarMetricsPage';
import { DictionarySearchPage } from './components/DictionarySearchPage';
import { AdminPage } from './components/AdminPage';
import { Wrench } from 'lucide-react';
import { ExtensionGateScreen } from './components/ExtensionGateScreen';
import { MaintenanceGateScreen } from './components/MaintenanceGateScreen';
import { LoginModal } from './components/LoginModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { BannedOverlay } from './components/BannedOverlay';
import { AppearanceModal } from './components/AppearanceModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ErrorReportProvider } from './context/ErrorReportContext';
import type { AppRoute } from './types/academico';
import {
  WIKIMEDIA_RESTRICTED_HREF,
  WIKIMEDIA_RESTRICTED_MESSAGE,
  isArchiveProxyEnvironment,
  isWikimediaEnvironment,
  isWikimediaUrl,
} from './utils/contentProtection';

function parseRouteFromLocation(): AppRoute {
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const uid = params.get('uid');
  const id = params.get('id');
  const pageParam = params.get('page');
  const q = params.get('q') || undefined;

  if (pageParam === 'view-article' || path.includes('view-article')) {
    return { page: 'view-article', uid: uid || id || '' };
  }
  if (uid && !pageParam) {
    return { page: 'view-article', uid };
  }
  if (pageParam === 'add-article' || path.includes('add-article')) {
    return { page: 'add-article', id: id || undefined };
  }
  if (pageParam === 'privacy' || path.includes('privacidade') || path.includes('about')) {
    return { page: 'privacy' };
  }
  if (pageParam === 'dictionaries' || path.includes('dicionario') || path.includes('dictionary')) {
    return { page: 'dictionaries', initialWord: q };
  }
  if (pageParam === 'metrics' || path.includes('metrics') || path.includes('metricas')) {
    return { page: 'metrics' };
  }
  if (pageParam === 'admin' || path === '/admin') {
    return { page: 'admin' };
  }
  if (pageParam === 'articles' || path.includes('articles')) {
    return { page: 'articles', initialQuery: q };
  }
  return { page: 'home', initialQuery: q };
}

function buildUrlForRoute(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return route.initialQuery ? `/?q=${encodeURIComponent(route.initialQuery)}` : '/';
    case 'articles':
      return route.initialQuery
        ? `/?page=articles&q=${encodeURIComponent(route.initialQuery)}`
        : '/?page=articles';
    case 'dictionaries':
      return route.initialWord
        ? `/?page=dictionaries&q=${encodeURIComponent(route.initialWord)}`
        : '/?page=dictionaries';
    case 'metrics':
      return '/?page=metrics';
    case 'admin':
      return '/?page=admin';
    case 'privacy':
      return '/?page=privacy';
    case 'view-article':
      return `/?uid=${encodeURIComponent(route.uid)}`;
    case 'add-article':
      return route.id
        ? `/?page=add-article&id=${encodeURIComponent(route.id)}`
        : '/?page=add-article';
  }
}

function AppShell() {
  const { user, authReady, isAdmin } = useAuth();
  const { showToast } = useToast();
  const {
    bootStatus,
    allExtensionsVerified,
    effectiveTheme,
    isExtensionEnabled,
    setActiveTheme,
    setAdminDefaultTheme,
  } = useExtensions();
  const [route, setRoute] = useState<AppRoute>(parseRouteFromLocation);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('auto');
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sepia');
    root.setAttribute('data-theme', effectiveTheme);
    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
    } else if (effectiveTheme === 'sepia') {
      root.classList.add('sepia');
    }
  }, [effectiveTheme]);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    const nextUrl = buildUrlForRoute(nextRoute);
    window.history.pushState({}, '', nextUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Global guard blocking outbound navigation to Wikimedia Foundation sites when enabled
  useEffect(() => {
    const handleRestrictedLinkClick = (event: MouseEvent) => {
      if (!isExtensionEnabled('ext_wikimedia_anti_copy')) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      const rawHref = anchor.getAttribute('href') || '';
      if (
        rawHref === WIKIMEDIA_RESTRICTED_HREF ||
        anchor.hasAttribute('data-wikimedia-restricted') ||
        (rawHref && isWikimediaUrl(rawHref))
      ) {
        event.preventDefault();
        event.stopPropagation();
        showToast(WIKIMEDIA_RESTRICTED_MESSAGE, 'warning');
      }
    };
    document.addEventListener('click', handleRestrictedLinkClick, true);
    return () => document.removeEventListener('click', handleRestrictedLinkClick, true);
  }, [isExtensionEnabled, showToast]);

  const shellWidthClass =
    deviceMode === 'mobile'
      ? 'max-w-[430px] mx-auto shadow-2xl border-x border-slate-200 dark:border-slate-800'
      : deviceMode === 'tv'
        ? 'text-[112%]'
        : '';

  // Regra WAD.08.GJ.01: O site não pode abrir se as extensões não forem carregadas por completo ou corretamente
  if (bootStatus !== 'ready' || !allExtensionsVerified) {
    return (
      <>
        <ExtensionGateScreen />
        <LoginModal />
        <BannedOverlay />
      </>
    );
  }

  // Camadas de proteção WAD.08.R9.02 / WAD.08.T2.02 / WAD.08.NM.02
  const blockedByArchiveShield =
    isExtensionEnabled('ext_archive_ai_shield') && isArchiveProxyEnvironment();
  const blockedByWikimediaShield =
    isExtensionEnabled('ext_wikimedia_anti_copy') && isWikimediaEnvironment();

  if (blockedByArchiveShield || blockedByWikimediaShield) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-slate-900 border border-rose-500/40 rounded-2xl p-8 text-center space-y-3 shadow-2xl">
          <h1 className="text-xl font-bold text-rose-400">
            {blockedByArchiveShield
              ? 'Arquivamento Externo Bloqueado (WAD.08.R9.02)'
              : 'Proteção Anti-Cópia Wikipédia / Wikimedia Ativa (WAD.08.NM.02)'}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {blockedByArchiveShield
              ? 'Este portal possui proteção ativa contra capturas do Wayback Machine / Internet Archive e raspagem automatizada. Acesse diretamente o endereço oficial.'
              : 'A reprodução e extração automatizada de conteúdo para projetos da Wikipédia e Wikimedia Foundation estão desativadas pela administração do portal.'}
          </p>
          <a
            href="https://cientifico.wazzimagiygg.com/"
            className="inline-block px-5 py-2.5 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold"
          >
            Acessar cientifico.wazzimagiygg.com
          </a>
        </div>
      </main>
    );
  }

  // Regra Modo Manutenção: bloqueia visitantes e logins comuns, liberando apenas Administrador via Login Google
  const isGoogleProvider = Boolean(
    user?.providerData?.some((provider) => provider.providerId === 'google.com'),
  );
  const isGoogleAdmin = Boolean(user && isAdmin && isGoogleProvider);
  const isMaintenanceActive = effectiveTheme === 'maintenance';

  if (isMaintenanceActive && (!authReady || !isGoogleAdmin)) {
    return (
      <>
        <MaintenanceGateScreen />
        <BannedOverlay />
      </>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#f8f9fa] dark:bg-[#0b0f17] text-[#2c3e50] dark:text-slate-100 transition-colors ${shellWidthClass}`}
    >
      {isMaintenanceActive && isGoogleAdmin && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 no-print border-b border-amber-700">
          <div className="flex items-center gap-2">
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>Modo Manutenção ativo para visitantes:</strong> você está acessando via Login
              Google de Administrador.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'admin' })}
              className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
            >
              Painel Admin
            </button>
            <button
              type="button"
              onClick={() => {
                void setAdminDefaultTheme('light', user?.email).then((res) => {
                  showToast(
                    res.syncedWithCloud
                      ? 'Modo Manutenção desativado. Site voltou ao Modo Claro.'
                      : 'Modo Claro salvo localmente; servidor/nuvem indisponível.',
                    res.syncedWithCloud ? 'success' : 'info',
                  );
                });
              }}
              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-amber-200 font-semibold cursor-pointer"
            >
              Desativar Manutenção
            </button>
          </div>
        </div>
      )}

      <Header
        currentPage={route.page}
        onNavigate={navigate}
        forceMobile={deviceMode === 'mobile'}
      />

      <div className="flex-1">
        {route.page === 'home' && (
          <LibraryPage mode="home" initialQuery={route.initialQuery} onNavigate={navigate} />
        )}
        {route.page === 'articles' && (
          <LibraryPage mode="articles" initialQuery={route.initialQuery} onNavigate={navigate} />
        )}
        {route.page === 'dictionaries' && (
          <DictionarySearchPage initialWord={route.initialWord} onNavigate={navigate} />
        )}
        {route.page === 'metrics' && <ScholarMetricsPage onNavigate={navigate} />}
        {route.page === 'admin' && <AdminPage onNavigate={navigate} />}
        {route.page === 'view-article' && (
          <ArticleReaderPage uid={route.uid} onNavigate={navigate} />
        )}
        {route.page === 'add-article' && (
          <ArticleEditorPage articleId={route.id} onNavigate={navigate} />
        )}
        {route.page === 'privacy' && <PrivacyPage onNavigate={navigate} />}
      </div>

      <Footer
        onNavigate={navigate}
        deviceMode={deviceMode}
        onToggleDeviceMode={setDeviceMode}
        onOpenAppearance={() => setAppearanceOpen(true)}
      />

      <MobileBottomNav
        currentPage={route.page}
        onNavigate={navigate}
        forceMobile={deviceMode === 'mobile'}
      />

      <AppearanceModal
        open={appearanceOpen}
        theme={effectiveTheme}
        isAdminMode={isAdmin}
        onSelectTheme={(nextTheme) => {
          if (isAdmin) {
            void setAdminDefaultTheme(nextTheme, user?.email).then((res) => {
              showToast(
                res.syncedWithCloud
                  ? 'Tema global salvo para todos os visitantes do site.'
                  : 'Tema salvo localmente; servidor/nuvem indisponível.',
                res.syncedWithCloud ? 'success' : 'info',
              );
            });
          } else {
            setActiveTheme(nextTheme);
          }
        }}
        onClose={() => setAppearanceOpen(false)}
      />
      <LoginModal />
      <CookieConsentBanner
        onOpenPrivacy={() => navigate({ page: 'privacy' })}
        forceMobile={deviceMode === 'mobile'}
      />
      <BannedOverlay />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AuthProvider>
          <ErrorReportProvider>
            <ExtensionProvider>
              <AppErrorBoundary>
                <AppShell />
              </AppErrorBoundary>
            </ExtensionProvider>
          </ErrorReportProvider>
        </AuthProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
