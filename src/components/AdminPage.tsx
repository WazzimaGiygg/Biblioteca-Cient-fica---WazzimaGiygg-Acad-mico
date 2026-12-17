import { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Puzzle,
  Bot,
  Sliders,
  History,
  ArrowLeft,
  RefreshCw,
  Trash2,
  Archive,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Power,
  DownloadCloud,
  GraduationCap,
  Plus,
  RotateCcw,
  Sparkles,
  LogIn,
  Link2,
  Save,
  Palette,
  HardDrive,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import {
  APP_UPDATE_CYCLE,
  EXTENSION_REGISTRY,
  WAD08_CHANGELOG,
  type DuplicateBotReport,
  type DuplicateCluster,
  type ExtensionCategory,
  type ExtensionId,
} from '../types/extensions';
import type { AppRoute, Article, DataSourceMode } from '../types/academico';
import { ALL_THEME_OPTIONS, type AppearanceTheme } from '../types/theme';
import {
  cleanupAllDuplicateClusters,
  cleanupDuplicateArticle,
  cleanupDuplicateCluster,
  scanFirestoreForDuplicates,
} from '../services/duplicateBotService';
import { fetchAllArticles } from '../services/academicoService';
import {
  getImportedScholarArticles,
  upsertImportedScholarArticlesWithReport,
} from '../utils/scholarStorage';
import { DatabaseImporterModal } from './DatabaseImporterModal';
import { GoogleScholarModal } from './GoogleScholarModal';
import { RobotsTxtModal } from './RobotsTxtModal';
import {
  DEFAULT_EXTERNAL_REDIRECT_PREFIX,
  formatExternalUrl,
  normalizeRedirectPrefix,
} from '../utils/linkUtils';
import { useToast } from './ToastContainer';
import { FirebaseFileExplorer } from './FirebaseFileExplorer';

interface AdminPageProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab = 'extensions' | 'database' | 'bots' | 'settings' | 'changelog';

const CATEGORY_LABELS: Record<ExtensionCategory, string> = {
  'search-engine': 'Buscadores de Repositórios',
  importer: 'Importação & Tempo Real',
  verification: 'Robôs de Auditoria',
  citation: 'Citações & Referências',
  security: 'Segurança Obrigatória',
  ui: 'Aparência & Interface',
};

export function AdminPage({ onNavigate }: AdminPageProps) {
  const { user, isAdmin, openLoginModal } = useAuth();
  const {
    settings,
    syncedWithCloud,
    diagnostics,
    isExtensionEnabled,
    toggleExtension,
    updateSettings,
    reloadExtensions,
    resetAllSettings,
    effectiveTheme,
    setAdminDefaultTheme,
  } = useExtensions();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('extensions');
  const [articles, setArticles] = useState<Article[]>([]);
  const [loadingArticles, setLoadingArticles] = useState(false);

  // Duplicate bots state (WAD.08.HM.01)
  const [scanningBots, setScanningBots] = useState(false);
  const [cleaningId, setCleaningId] = useState<string | null>(null);
  const [botReport, setBotReport] = useState<DuplicateBotReport | null>(null);

  // Centralized Importer & Tools modals (WAD.08.H0.01)
  const [importerOpen, setImporterOpen] = useState(false);
  const [scholarModalOpen, setScholarModalOpen] = useState(false);
  const [robotsModalOpen, setRobotsModalOpen] = useState(false);
  const [redirectPrefixInput, setRedirectPrefixInput] = useState(
    settings.externalRedirectPrefix || DEFAULT_EXTERNAL_REDIRECT_PREFIX,
  );

  useEffect(() => {
    setRedirectPrefixInput(settings.externalRedirectPrefix || DEFAULT_EXTERNAL_REDIRECT_PREFIX);
  }, [settings.externalRedirectPrefix]);

  const loadArticles = useCallback(async () => {
    setLoadingArticles(true);
    try {
      const list = await fetchAllArticles();
      setArticles(list);
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingArticles(false);
    }
  }, []);

  const handleRunDuplicateBots = useCallback(async () => {
    setScanningBots(true);
    try {
      const report = await scanFirestoreForDuplicates();
      setBotReport(report);
      if (report.totalRedundantDocs > 0) {
        showToast(
          `Robôs detectaram ${report.totalRedundantDocs} artigo(s) repetido(s) em ${report.clusters.length} grupo(s).`,
          'warning',
        );
      } else {
        showToast(
          `Varredura concluída (${report.totalArticlesScanned} artigos): nenhuma duplicata no banco.`,
          'success',
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao executar robôs de verificação.',
        'error',
      );
    } finally {
      setScanningBots(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isAdmin) {
      void loadArticles();
      if (settings.autoRunDuplicateBotsOnLoad && isExtensionEnabled('ext_duplicate_bots')) {
        void handleRunDuplicateBots();
      }
    }
  }, [isAdmin, loadArticles, settings.autoRunDuplicateBotsOnLoad, isExtensionEnabled, handleRunDuplicateBots]);

  if (!user || !isAdmin) {
    return (
      <main className="max-w-3xl mx-auto px-3 sm:px-6 py-8 sm:py-14">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-8 text-center">
          <ShieldCheck className="w-12 h-12 text-[#1a5f7a] dark:text-[#61a5c2] mx-auto mb-3" />
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Página do Administrador ({APP_UPDATE_CYCLE})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
            {!user
              ? 'Faça login com uma conta administradora autorizada para gerenciar extensões, robôs anti-duplicatas e configurações globais.'
              : 'Sua conta atual não possui privilégios de administrador no sistema.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!user && (
              <button
                type="button"
                onClick={openLoginModal}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Entrar como Administrador</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao Início</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const handleToggleExt = async (id: ExtensionId, nextVal: boolean) => {
    const res = await toggleExtension(id, nextVal, user.email);
    showToast(
      res.syncedWithCloud
        ? 'Extensão atualizada e sincronizada no Firestore.'
        : 'Extensão atualizada nesta estação (cache local).',
      'success',
    );
  };

  const handleSaveRedirectPrefix = async () => {
    const normalized = normalizeRedirectPrefix(redirectPrefixInput);
    if (!normalized) {
      showToast(
        'Informe um URL válido começando com https:// ou http:// (ex: https://wazzimagiygg.com/rv/?uid=).',
        'error',
      );
      return;
    }
    const res = await updateSettings({ externalRedirectPrefix: normalized }, user?.email);
    setRedirectPrefixInput(normalized);
    showToast(
      res.syncedWithCloud
        ? 'URL de endereçamento externo atualizado e salvo no Firestore.'
        : 'URL de endereçamento externo atualizado localmente.',
      'success',
    );
  };

  const handleResetRedirectPrefix = async () => {
    setRedirectPrefixInput(DEFAULT_EXTERNAL_REDIRECT_PREFIX);
    await updateSettings({ externalRedirectPrefix: DEFAULT_EXTERNAL_REDIRECT_PREFIX }, user?.email);
    showToast('URL padrão de endereçamento externo restaurado.', 'info');
  };

  const handleCleanupOne = async (articleId: string, action: 'delete' | 'archive') => {
    setCleaningId(articleId);
    try {
      await cleanupDuplicateArticle(articleId, action);
      showToast(
        action === 'delete'
          ? 'Documento duplicado removido do Firestore.'
          : 'Documento duplicado arquivado como rascunho.',
        'success',
      );
      await handleRunDuplicateBots();
      await loadArticles();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha na higienização.', 'error');
    } finally {
      setCleaningId(null);
    }
  };

  const handleCleanupCluster = async (
    cluster: DuplicateCluster,
    action: 'delete' | 'archive',
  ) => {
    setCleaningId(cluster.clusterId);
    try {
      const count = await cleanupDuplicateCluster(cluster, action);
      showToast(`${count} duplicata(s) tratada(s) neste grupo.`, 'success');
      await handleRunDuplicateBots();
      await loadArticles();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao limpar grupo.', 'error');
    } finally {
      setCleaningId(null);
    }
  };

  const handleCleanupAll = async (action: 'delete' | 'archive') => {
    if (!botReport || botReport.clusters.length === 0) return;
    setCleaningId('all-clusters');
    try {
      const count = await cleanupAllDuplicateClusters(botReport, action);
      showToast(
        `${count} registro(s) duplicado(s) ${action === 'delete' ? 'removido(s)' : 'arquivado(s)'} do banco.`,
        'success',
      );
      await handleRunDuplicateBots();
      await loadArticles();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro na limpeza em lote.', 'error');
    } finally {
      setCleaningId(null);
    }
  };

  const enabledCount = EXTENSION_REGISTRY.filter((e) => isExtensionEnabled(e.id)).length;
  const searchExtensions = EXTENSION_REGISTRY.filter((e) => e.category === 'search-engine');
  const systemExtensions = EXTENSION_REGISTRY.filter((e) => e.category !== 'search-engine');

  return (
    <main className="max-w-[1400px] mx-auto px-3 sm:px-8 py-5 sm:py-8">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-7 mb-5 sm:mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline mb-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar à Biblioteca Científica</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Painel & Configurações do Administrador
              </h1>
              <span className="px-2.5 py-0.5 rounded-md bg-[#1a5f7a] text-white text-xs font-mono font-bold">
                {APP_UPDATE_CYCLE}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Central unificada de extensões modulares, regra de boot obrigatório, robôs anti-duplicatas no Firestore, importadores e ciclo {APP_UPDATE_CYCLE}.
            </p>
          </div>

          <div className="w-full lg:w-auto flex lg:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setImporterOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-[#1a5f7a] text-[#1a5f7a] dark:text-[#61a5c2] text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer whitespace-nowrap shrink-0"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              <span>Importar para BD</span>
            </button>
            <button
              type="button"
              onClick={() => setScholarModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Google Acadêmico (Link/BibTeX)</span>
            </button>
            <button
              type="button"
              onClick={() => setRobotsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
              <span>Buscador robots.txt</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'add-article' })}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Artigo</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5 pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Extensões Ativas</span>
            <span className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {enabledCount} / {EXTENSION_REGISTRY.length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Artigos no Firestore</span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {loadingArticles ? '...' : articles.length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Duplicatas Detectadas (Bots)</span>
            <span
              className={`text-lg font-bold tabular-nums ${
                (botReport?.totalRedundantDocs || 0) > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {botReport ? botReport.totalRedundantDocs : 'Aguardando'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Sincronização de Config</span>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-0.5 block">
              {syncedWithCloud ? 'Firestore + Cache Local' : 'Cache Local Ativo'}
            </span>
          </div>
        </div>

        {/* Admin Sub-Tabs */}
        <div className="flex sm:flex-wrap items-center gap-2 mt-4 sm:mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {(
            [
              { id: 'extensions', label: 'Extensões & Regra de Boot', icon: Puzzle },
              { id: 'database', label: 'Gerenciador Firebase (Arquivos)', icon: HardDrive },
              {
                id: 'bots',
                label: `Robôs Anti-Duplicatas (${botReport?.totalRedundantDocs ?? 0})`,
                icon: Bot,
              },
              { id: 'settings', label: 'Configurações Gerais & Tempo Real', icon: Sliders },
              { id: 'changelog', label: `Ciclo de Updates ${APP_UPDATE_CYCLE}`, icon: History },
            ] as { id: AdminTab; label: string; icon: typeof Puzzle }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1a5f7a] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: EXTENSIONS & BOOT GATE (WAD.08.PY.01 & WAD.08.GJ.01) */}
      {activeTab === 'extensions' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Boot Gate Status Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                  <span>Regra WAD.08.GJ.01 — Bloqueio de Abertura Sem Extensões</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Garante que o portal não exiba conteúdo caso o manifesto de extensões obrigatórias falhe ao carregar.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void reloadExtensions(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Recarregar Extensões</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await updateSettings({ simulateBootFailure: true }, user.email);
                    await reloadExtensions(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Testar Bloqueio de Boot</span>
                </button>
              </div>
            </div>
          </div>

          {/* Search Engine Extensions */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] mb-4">
              {CATEGORY_LABELS['search-engine']} ({searchExtensions.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchExtensions.map((ext) => {
                const enabled = isExtensionEnabled(ext.id);
                return (
                  <div
                    key={ext.id}
                    className={`p-4 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                      enabled
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/15'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {ext.name}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          v{ext.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        {ext.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleExt(ext.id, !enabled)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        enabled
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{enabled ? 'Ativa' : 'Inativa'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Core & Feature Extensions */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] mb-4">
              Módulos de Sistema, Tempo Real, Robôs & Segurança ({systemExtensions.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {systemExtensions.map((ext) => {
                const enabled = isExtensionEnabled(ext.id);
                const diag = diagnostics.find((d) => d.id === ext.id);
                const isLinkGuard = ext.id === 'ext_link_guard';
                const isThemeSwitcher = ext.id === 'ext_theme_switcher';
                return (
                  <div
                    key={ext.id}
                    className={`p-4 rounded-xl border space-y-3 ${
                      isLinkGuard || isThemeSwitcher ? 'md:col-span-2' : ''
                    } ${
                      enabled
                        ? 'border-slate-200 dark:border-slate-800'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {ext.name}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {CATEGORY_LABELS[ext.category]}
                          </span>
                          {ext.required && (
                            <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                              Obrigatória
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {ext.description}
                        </p>
                        {diag && (
                          <p className="text-[11px] text-slate-400 mt-1 font-mono break-words">
                            Status: {diag.statusText}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={ext.required}
                        onClick={() => void handleToggleExt(ext.id, !enabled)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                          ext.required
                            ? 'bg-[#1a5f7a]/15 text-[#1a5f7a] dark:text-[#61a5c2] cursor-not-allowed'
                            : enabled
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                              : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer'
                        }`}
                      >
                        {ext.required ? <Lock className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                        <span>{ext.required ? 'Protegida' : enabled ? 'Ativa' : 'Inativa'}</span>
                      </button>
                    </div>

                    {isLinkGuard && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                            <Link2 className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                            <span>URL de Endereçamento Externo:</span>
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {enabled
                              ? 'Ativo: todos os links externos usam o prefixo abaixo.'
                              : 'Desativado: links externos abrem diretamente sem redirecionamento.'}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="url"
                            value={redirectPrefixInput}
                            onChange={(e) => setRedirectPrefixInput(e.target.value)}
                            disabled={!enabled}
                            placeholder={DEFAULT_EXTERNAL_REDIRECT_PREFIX}
                            className="flex-1 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs font-mono text-slate-900 dark:text-white disabled:opacity-50 focus:outline-none focus:border-[#1a5f7a]"
                          />
                          <button
                            type="button"
                            disabled={!enabled}
                            onClick={() => void handleSaveRedirectPrefix()}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Salvar URL</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetRedirectPrefix()}
                            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar Padrão</span>
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono break-all">
                          Pré-visualização: {formatExternalUrl('https://scielo.org/')}
                        </div>
                      </div>
                    )}

                    {isThemeSwitcher && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                            <Palette className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                            <span>Temas Disponíveis ({ALL_THEME_OPTIONS.length}):</span>
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {enabled
                              ? 'O tema escolhido aqui fica salvo globalmente para todos ao entrar no site.'
                              : 'Extensão desativada: o site permanece no Modo Claro padrão.'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                          {ALL_THEME_OPTIONS.map((themeOpt) => {
                            const activeGlobal = settings.defaultTheme || effectiveTheme;
                            const isSelected = activeGlobal === themeOpt.id;
                            return (
                              <button
                                key={themeOpt.id}
                                type="button"
                                disabled={!enabled}
                                onClick={async () => {
                                  const res = await setAdminDefaultTheme(themeOpt.id, user.email);
                                  showToast(
                                    res.syncedWithCloud
                                      ? `Tema padrão global alterado para: ${themeOpt.label}`
                                      : `Tema salvo localmente (${themeOpt.label}); servidor/nuvem indisponível no momento.`,
                                    res.syncedWithCloud ? 'success' : 'info',
                                  );
                                }}
                                className={`p-2 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                  isSelected
                                    ? 'border-[#1a5f7a] ring-2 ring-[#1a5f7a]/25 bg-sky-50/50 dark:bg-sky-950/30'
                                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 mb-1">
                                  <span
                                    className="w-3 h-3 rounded-xs border border-black/20 shrink-0"
                                    style={{ backgroundColor: themeOpt.swatchHeader }}
                                  />
                                  <span
                                    className="w-3 h-3 rounded-xs border border-black/20 shrink-0"
                                    style={{ backgroundColor: themeOpt.swatchBg }}
                                  />
                                  <span
                                    className="w-3 h-3 rounded-xs border border-black/20 shrink-0"
                                    style={{ backgroundColor: themeOpt.swatchAccent }}
                                  />
                                </div>
                                <div className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {themeOpt.label}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {ext.id === 'ext_archive_ai_shield' && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span>
                          {enabled
                            ? 'Ativo: bloqueia Wayback Machine (ia_archiver/archive.org) e chatbots (GPTBot, ClaudeBot, PerplexityBot, CCBot). Gemini e DeepSeek continuam autorizados.'
                            : 'Desativado: arquivadores externos e crawlers de IA não estão bloqueados.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRobotsModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                        >
                          Verificar robots.txt
                        </button>
                      </div>
                    )}

                    {ext.id === 'ext_wikimedia_anti_copy' && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                        {enabled
                          ? 'Ativo: bloqueia Pywikibot/MediaWiki/Citoid/Wikimedia no servidor, ativa TDM-Reservation e impede cópia direta do texto dos artigos para a Wikipédia.'
                          : 'Desativado: cópia direta de texto e rastreadores Wikimedia estão liberados.'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FIREBASE OS FILE EXPLORER */}
      {activeTab === 'database' && (
        <FirebaseFileExplorer onDatabaseMutated={loadArticles} />
      )}

      {/* TAB 3: DUPLICATE BOTS IN FIRESTORE (WAD.08.HM.01) */}
      {activeTab === 'bots' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                <span>Robôs de Verificação de Artigos Repetidos no Banco de Dados</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Executa dois robôs em sequência sobre o Firestore: Bot 1 (colisão exata por DOI, OpenAlex ID, PMID, UID, URL e Título) e Bot 2 (similaridade semântica ≥ 85%).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={scanningBots}
                onClick={() => void handleRunDuplicateBots()}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningBots ? 'animate-spin' : ''}`} />
                <span>{scanningBots ? 'Varrendo BD...' : 'Executar Robôs Agora'}</span>
              </button>

              {botReport && botReport.totalRedundantDocs > 0 && (
                <button
                  type="button"
                  disabled={cleaningId === 'all-clusters'}
                  onClick={() => void handleCleanupAll('delete')}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover Todas as Duplicatas ({botReport.totalRedundantDocs})</span>
                </button>
              )}
            </div>
          </div>

          {botReport ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 block">Documentos Varidos</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {botReport.totalArticlesScanned}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 block">Bot 1 (Chave Exata)</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {botReport.exactBotMatches} duplicado(s)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 block">Bot 2 (Semântico)</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {botReport.semanticBotMatches} duplicado(s)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 block">Última Varredura</span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1 block">
                    {new Date(botReport.scannedAt).toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>

              {botReport.clusters.length === 0 ? (
                <div className="py-10 text-center text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-2" />
                  <p className="text-sm font-bold">Banco de dados íntegro e livre de duplicatas!</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Nenhum artigo repetido foi encontrado entre os {botReport.totalArticlesScanned} registros avaliados.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {botReport.clusters.map((cluster) => (
                    <div
                      key={cluster.clusterId}
                      className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/10 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-bold">
                            Conflito: {cluster.reason}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            Similaridade: {cluster.similarityPercent}%
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            disabled={cleaningId === cluster.clusterId}
                            onClick={() => void handleCleanupCluster(cluster, 'archive')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>Arquivar Extras</span>
                          </button>
                          <button
                            type="button"
                            disabled={cleaningId === cluster.clusterId}
                            onClick={() => void handleCleanupCluster(cluster, 'delete')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir Extras</span>
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        {cluster.items.map((entry) => (
                          <div
                            key={entry.article.id}
                            className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {entry.article.title}
                                </span>
                                {entry.isRecommendedPrimary ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                                    Principal Recomendado (Score {entry.completenessScore})
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                                    Redundante (Score {entry.completenessScore})
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>ID: {entry.article.id}</span>
                                {entry.article.doi && <span>DOI: {entry.article.doi}</span>}
                                <span>Visualizações: {entry.article.views || 0}</span>
                                <span>Status: {entry.article.status}</span>
                              </div>
                            </div>

                            {!entry.isRecommendedPrimary && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={cleaningId === entry.article.id}
                                  onClick={() => void handleCleanupOne(entry.article.id, 'archive')}
                                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  Arquivar
                                </button>
                                <button
                                  type="button"
                                  disabled={cleaningId === entry.article.id}
                                  onClick={() => void handleCleanupOne(entry.article.id, 'delete')}
                                  className="px-2.5 py-1 rounded bg-rose-700 text-white hover:bg-rose-800 cursor-pointer"
                                >
                                  Excluir
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500">
              Clique em &ldquo;Executar Robôs Agora&rdquo; para auditar duplicatas no banco de dados.
            </p>
          )}
        </div>
      )}

      {/* TAB 3: ALL ADMIN CONFIGURATIONS CENTRALIZED (WAD.08.H0.01) */}
      {activeTab === 'settings' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Configurações Gerais do Sistema (WAD.08.H0.01)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Todas as regras de busca unificada em tempo real, boot de extensões, segurança e importação ficam concentradas aqui.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await resetAllSettings(user.email);
                showToast('Configurações restauradas ao padrão WAD.08.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Padrão {APP_UPDATE_CYCLE}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-bold text-sm text-slate-900 dark:text-white block">
                  Exibição em Tempo Real na Busca Unificada (WAD.08.1AY.01)
                </span>
                <span className="text-slate-500 dark:text-slate-400 mt-1 block">
                  Transmite e exibe artigos na lista assim que cada buscador ativo responde, sem esperar os demais.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.realtimeStreamingUnified}
                onChange={(e) =>
                  void updateSettings({ realtimeStreamingUnified: e.target.checked }, user.email)
                }
                className="mt-1 accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
            </label>

            <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-bold text-sm text-slate-900 dark:text-white block">
                  Sincronia em Tempo Real com o Firestore
                </span>
                <span className="text-slate-500 dark:text-slate-400 mt-1 block">
                  Atualiza automaticamente a vitrine quando novos artigos são importados ou publicados no BD.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.realtimeFirestoreSync}
                onChange={(e) =>
                  void updateSettings({ realtimeFirestoreSync: e.target.checked }, user.email)
                }
                className="mt-1 accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
            </label>

            <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-bold text-sm text-slate-900 dark:text-white block">
                  Bloqueio Estrito de Boot Sem Extensões (WAD.08.GJ.01)
                </span>
                <span className="text-slate-500 dark:text-slate-400 mt-1 block">
                  Impede que o site abra caso qualquer extensão obrigatória falhe no carregamento.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.strictBootGate}
                onChange={(e) =>
                  void updateSettings({ strictBootGate: e.target.checked }, user.email)
                }
                className="mt-1 accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
            </label>

            <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-bold text-sm text-slate-900 dark:text-white block">
                  Auto-executar Robôs Anti-Duplicatas ao Abrir Admin
                </span>
                <span className="text-slate-500 dark:text-slate-400 mt-1 block">
                  Audita automaticamente o Firestore assim que o administrador acessa este painel.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoRunDuplicateBotsOnLoad}
                onChange={(e) =>
                  void updateSettings({ autoRunDuplicateBotsOnLoad: e.target.checked }, user.email)
                }
                className="mt-1 accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
            </label>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <label className="font-bold text-sm text-slate-900 dark:text-white block">
                Fonte Padrão da Pesquisa Inicial
              </label>
              <select
                value={settings.defaultDataSource}
                onChange={(e) =>
                  void updateSettings(
                    { defaultDataSource: e.target.value as DataSourceMode },
                    user.email,
                  )
                }
                className="w-full px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs font-medium"
              >
                <option value="unified">Pesquisa Unificada (Todos os Buscadores)</option>
                <option value="local">Acervo WazzimaGiygg</option>
                <option value="scholar">Google Acadêmico</option>
                <option value="scielo">SciELO</option>
                <option value="global">OpenAlex (250M+)</option>
                <option value="arxiv">arXiv Pre-prints</option>
                <option value="zenodo">Zenodo / CERN</option>
                <option value="plos">PLOS Open Science</option>
                <option value="hal">HAL Science Ouverte</option>
              </select>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <label className="font-bold text-sm text-slate-900 dark:text-white block">
                Limite de Artigos por Buscador na Pesquisa Unificada ({settings.unifiedMaxPerRepo})
              </label>
              <input
                type="range"
                min={2}
                max={10}
                value={settings.unifiedMaxPerRepo}
                onChange={(e) =>
                  void updateSettings(
                    { unifiedMaxPerRepo: Number(e.target.value) },
                    user.email,
                  )
                }
                className="w-full accent-[#1a5f7a]"
              />
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 md:col-span-2">
              <label
                htmlFor="admin-global-default-theme"
                className="font-bold text-sm text-slate-900 dark:text-white block"
              >
                Tema Padrão ao Entrar no Site (Global)
              </label>
              <p className="text-slate-500 dark:text-slate-400">
                Define o tema carregado automaticamente para todos os usuários e visitantes assim que acessam o portal.
              </p>
              <select
                id="admin-global-default-theme"
                value={settings.defaultTheme || 'light'}
                disabled={!isExtensionEnabled('ext_theme_switcher')}
                onChange={async (e) => {
                  const chosen = e.target.value as AppearanceTheme;
                  const meta = ALL_THEME_OPTIONS.find((opt) => opt.id === chosen);
                  const res = await setAdminDefaultTheme(chosen, user.email);
                  showToast(
                    res.syncedWithCloud
                      ? `Tema padrão global atualizado para ${meta?.label || chosen}.`
                      : `Tema salvo localmente (${meta?.label || chosen}).`,
                    res.syncedWithCloud ? 'success' : 'info',
                  );
                }}
                className="w-full sm:max-w-md px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs font-medium disabled:opacity-50"
              >
                {ALL_THEME_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.subtitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-sm text-slate-800 dark:text-slate-200 block">
                  Extensão de Endereçamento Externo (RV Guard)
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Altere o URL de redirecionamento aplicado aos links externos ou desative a necessidade do prefixo.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleToggleExt('ext_link_guard', !isExtensionEnabled('ext_link_guard'))
                }
                className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  isExtensionEnabled('ext_link_guard')
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>
                  {isExtensionEnabled('ext_link_guard')
                    ? 'Endereçamento Ativo'
                    : 'Desativado (Links Diretos)'}
                </span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={redirectPrefixInput}
                onChange={(e) => setRedirectPrefixInput(e.target.value)}
                disabled={!isExtensionEnabled('ext_link_guard')}
                placeholder={DEFAULT_EXTERNAL_REDIRECT_PREFIX}
                className="flex-1 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs font-mono text-slate-900 dark:text-white disabled:opacity-50 focus:outline-none focus:border-[#1a5f7a]"
              />
              <button
                type="button"
                disabled={!isExtensionEnabled('ext_link_guard')}
                onClick={() => void handleSaveRedirectPrefix()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar URL</span>
              </button>
              <button
                type="button"
                onClick={() => void handleResetRedirectPrefix()}
                className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 font-semibold cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Padrão</span>
              </button>
            </div>

            <div className="text-[11px] font-mono text-[#1a5f7a] dark:text-[#61a5c2] break-all">
              Exemplo em tempo real: {formatExternalUrl('https://scielo.org/')}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WAD.08 UPDATE CYCLE CHANGELOG (WAD.08.6S.01) */}
      {activeTab === 'changelog' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                <span>Ciclo de Updates — Versão {APP_UPDATE_CYCLE}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Registro oficial dos pacotes entregues nesta versão.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              Build Ativo: {APP_UPDATE_CYCLE}
            </span>
          </div>

          <div className="-mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-bold">ID Update</th>
                  <th className="py-2.5 pr-4 font-bold">Módulo</th>
                  <th className="py-2.5 pr-4 font-bold">Descrição</th>
                  <th className="py-2.5 font-bold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {WAD08_CHANGELOG.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-3 pr-4 font-mono font-bold text-[#1a5f7a] dark:text-[#61a5c2] whitespace-nowrap">
                      {entry.id}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                      {entry.title}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                      {entry.description}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-bold uppercase text-[10px]">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{entry.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Centralized Importer Modals launched from Admin Page */}
      <DatabaseImporterModal
        open={importerOpen}
        existingArticles={articles}
        onImported={async () => {
          await loadArticles();
          if (activeTab === 'bots') await handleRunDuplicateBots();
        }}
        onClose={() => setImporterOpen(false)}
      />

      <GoogleScholarModal
        open={scholarModalOpen}
        existingArticles={articles}
        onImportedLocal={(updated) => {
          const { articles: next } = upsertImportedScholarArticlesWithReport(
            updated,
            articles,
          );
          if (next.length >= getImportedScholarArticles().length) {
            showToast('Vitrine local atualizada.', 'info');
          }
        }}
        onImportedFirestore={async () => {
          await loadArticles();
          if (activeTab === 'bots') await handleRunDuplicateBots();
        }}
        onClose={() => setScholarModalOpen(false)}
      />

      <RobotsTxtModal
        open={robotsModalOpen}
        onClose={() => setRobotsModalOpen(false)}
      />
    </main>
  );
}
