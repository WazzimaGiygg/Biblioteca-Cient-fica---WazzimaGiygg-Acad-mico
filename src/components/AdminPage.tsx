import { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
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
  Save,
  HardDrive,
  Users,
  MessageSquareHeart,
  Bug,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import {
  APP_UPDATE_CYCLE,
  EXTENSION_REGISTRY,
  WAD08_CHANGELOG,
  type DuplicateBotReport,
  type DuplicateCluster,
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
import { UserManagementPanel } from './UserManagementPanel';
import { UntrustedArticlesPanel } from './UntrustedArticlesPanel';
import { RepoErrorLogsPanel } from './RepoErrorLogsPanel';
import { fetchAdminRepoErrorLogs } from '../services/repoErrorLogService';
import { SatisfactionSurveysPanel } from './SatisfactionSurveysPanel';
import { fetchModerationSatisfactionSurveys } from '../services/satisfactionSurveyService';
import { UserErrorReportsPanel } from './UserErrorReportsPanel';
import { fetchAdminErrorReports } from '../services/userErrorReportService';
import { ReportedResultsPanel } from './ReportedResultsPanel';

interface AdminPageProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab =
  | 'extensions'
  | 'database'
  | 'users'
  | 'bots'
  | 'error-logs'
  | 'reported-results'
  | 'error-reports'
  | 'surveys'
  | 'untrusted'
  | 'settings'
  | 'changelog';

export function AdminPage({ onNavigate }: AdminPageProps) {
  const { user, isAdmin, isBureaucrat, canViewModerationPanel, openLoginModal } = useAuth();
  const {
    settings,
    syncedWithCloud,
    isExtensionEnabled,
    toggleExtension,
    updateSettings,
    reloadExtensions,
    resetAllSettings,
    setAdminDefaultTheme,
    untrustedArticles,
  } = useExtensions();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>(isAdmin ? 'extensions' : 'surveys');
  const [explorerSegments, setExplorerSegments] = useState<string[]>([]);
  const [explorerOpenDocId, setExplorerOpenDocId] = useState<string | undefined>(undefined);
  const [explorerNonce, setExplorerNonce] = useState(0);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loadingArticles, setLoadingArticles] = useState(false);

  // Duplicate bots state (WAD.08.HM.01)
  const [scanningBots, setScanningBots] = useState(false);
  const [cleaningId, setCleaningId] = useState<string | null>(null);
  const [botReport, setBotReport] = useState<DuplicateBotReport | null>(null);
  const [errorLogsCount, setErrorLogsCount] = useState<number>(0);
  const [userReportsCount, setUserReportsCount] = useState<number>(0);
  const [surveysCount, setSurveysCount] = useState<number>(0);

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
    if (canViewModerationPanel) {
      void fetchModerationSatisfactionSurveys({ limit: 1 })
        .then((res) => setSurveysCount(res.summary.total))
        .catch(() => {
          // Non-blocking badge fetch
        });
    }
    if (isAdmin || isBureaucrat) {
      void fetchAdminErrorReports({ limit: 5000 })
        .then((res) => setUserReportsCount(res.summary.total))
        .catch(() => {
          // Non-blocking badge fetch
        });
    }
    if (isAdmin) {
      void loadArticles();
      void fetchAdminRepoErrorLogs({ limit: 1 })
        .then((res) => setErrorLogsCount(res.summary.total))
        .catch(() => {
          // Non-blocking badge fetch
        });
      if (settings.autoRunDuplicateBotsOnLoad && isExtensionEnabled('ext_duplicate_bots')) {
        void handleRunDuplicateBots();
      }
    } else if (isBureaucrat) {
      setActiveTab('reported-results');
    } else if (canViewModerationPanel) {
      setActiveTab('surveys');
    }
  }, [
    isAdmin,
    isBureaucrat,
    canViewModerationPanel,
    loadArticles,
    settings.autoRunDuplicateBotsOnLoad,
    isExtensionEnabled,
    handleRunDuplicateBots,
  ]);

  if (!user || !canViewModerationPanel) {
    return (
      <main className="max-w-3xl mx-auto px-3 sm:px-6 py-8 sm:py-14">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-8 text-center">
          <ShieldCheck className="w-12 h-12 text-[#1a5f7a] dark:text-[#61a5c2] mx-auto mb-3" />
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Painel de Administração &amp; Moderação ({APP_UPDATE_CYCLE})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
            {!user
              ? 'Faça login com uma conta de administração, moderação ou burocrata autorizada para acessar este painel.'
              : 'Sua conta atual não possui privilégios de administração, moderação ou burocrata no sistema.'}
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

  const customApps = settings.customExtensionApps || [];
  const enabledCount =
    EXTENSION_REGISTRY.filter((e) => isExtensionEnabled(e.id)).length +
    customApps.filter((a) => a.enabled).length;
  const totalExtensionsCount = EXTENSION_REGISTRY.length + customApps.length;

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
                {isAdmin
                  ? 'Painel & Configurações do Administrador'
                  : isBureaucrat
                    ? 'Painel dos Burocratas'
                    : 'Painel da Moderação'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-md bg-[#1a5f7a] text-white text-xs font-mono font-bold">
                {APP_UPDATE_CYCLE}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isAdmin
                ? `Central unificada de extensões modulares, regra de boot obrigatório, robôs anti-duplicatas, pesquisas de satisfação e ciclo ${APP_UPDATE_CYCLE}.`
                : 'Acompanhamento restrito das pesquisas de satisfação pós-busca enviadas pelos usuários.'}
            </p>
          </div>

          {isAdmin && (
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
          )}
        </div>

        {/* Summary KPIs */}
        {isAdmin && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5 pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Extensões Ativas</span>
            <span className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {enabledCount} / {totalExtensionsCount}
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
        )}

        {/* Admin / Moderation Sub-Tabs */}
        <div className="flex sm:flex-wrap items-center gap-2 mt-4 sm:mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {(
            [
              ...(isAdmin
                ? [
                    { id: 'extensions', label: 'Extensões & Regra de Boot', icon: Puzzle },
                    { id: 'database', label: 'Gerenciador Firebase (Arquivos)', icon: HardDrive },
                    { id: 'users', label: 'Gerenciamento de Usuários', icon: Users },
                    {
                      id: 'bots',
                      label: `Robôs Anti-Duplicatas (${botReport?.totalRedundantDocs ?? 0})`,
                      icon: Bot,
                    },
                    {
                      id: 'error-logs',
                      label: `Logs de Erros (${errorLogsCount})`,
                      icon: AlertTriangle,
                    },
                  ]
                : []),
              ...(isAdmin || isBureaucrat
                ? [
                    {
                      id: 'reported-results',
                      label: `Resultados Reportados (${untrustedArticles.length + userReportsCount})`,
                      icon: Eye,
                    },
                    {
                      id: 'error-reports',
                      label: `Reportes de Erros (${userReportsCount})`,
                      icon: Bug,
                    },
                  ]
                : []),
              {
                id: 'surveys',
                label: `Pesquisas de Satisfação (${surveysCount})`,
                icon: MessageSquareHeart,
              },
              ...(isAdmin || isBureaucrat
                ? [
                    {
                      id: 'untrusted',
                      label: `Não Confiáveis (${untrustedArticles.length})`,
                      icon: ShieldAlert,
                    },
                  ]
                : []),
              ...(isAdmin
                ? [
                    { id: 'settings', label: 'Configurações Gerais & Tempo Real', icon: Sliders },
                    { id: 'changelog', label: `Ciclo de Updates ${APP_UPDATE_CYCLE}`, icon: History },
                  ]
                : []),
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
      {isAdmin && activeTab === 'extensions' && (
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

          {/* OS-Style File Explorer anchored in /sistema/extensoes/extensoes */}
          <FirebaseFileExplorer
            key="ext-explorer"
            initialSegments={['sistema', 'extensoes', 'extensoes']}
            titleOverride="Navegador de Arquivos do Sistema — Extensões (Aplicações Editáveis)"
            onDatabaseMutated={loadArticles}
            onOpenRobotsModal={() => setRobotsModalOpen(true)}
            onOpenUserManagement={() => setActiveTab('users')}
          />
        </div>
      )}

      {/* TAB 2: FIREBASE OS FILE EXPLORER */}
      {isAdmin && activeTab === 'database' && (
        <FirebaseFileExplorer
          key={`db-explorer-${explorerNonce}`}
          initialSegments={explorerSegments}
          initialOpenDocId={explorerOpenDocId}
          onDatabaseMutated={loadArticles}
          onOpenRobotsModal={() => setRobotsModalOpen(true)}
          onOpenUserManagement={() => setActiveTab('users')}
        />
      )}

      {/* TAB 2.5: USER MANAGEMENT (/users) & OS SYSTEM FILE EXPLORER */}
      {isAdmin && activeTab === 'users' && (
        <div className="space-y-5 sm:space-y-6">
          <UserManagementPanel
            onOpenUserInExplorer={(uid) => {
              setExplorerSegments(['users']);
              setExplorerOpenDocId(uid);
              setExplorerNonce((n) => n + 1);
              setActiveTab('database');
            }}
          />

          <FirebaseFileExplorer
            key="users-sistema-explorer"
            initialSegments={['sistema']}
            initialOpenDocId="gestao_usuarios.app"
            titleOverride="Navegador de Arquivos do Sistema — Gestão de Usuários (Aplicação Editável)"
            onDatabaseMutated={loadArticles}
            onOpenRobotsModal={() => setRobotsModalOpen(true)}
            onOpenUserManagement={() => setActiveTab('users')}
          />
        </div>
      )}

      {/* TAB 3: DUPLICATE BOTS IN FIRESTORE (WAD.08.HM.01) */}
      {isAdmin && activeTab === 'bots' && (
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
      {isAdmin && activeTab === 'settings' && (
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
                <option value="epmc">Europe PMC / PubMed Central</option>
                <option value="pubmed">PubMed / NCBI</option>
                <option value="doaj">DOAJ Open Access</option>
                <option value="crossref">Crossref DOI</option>
                <option value="arxiv">arXiv Pre-prints</option>
                <option value="zenodo">Zenodo / CERN</option>
                <option value="plos">PLOS Open Science</option>
                <option value="hal">HAL Science Ouverte</option>
                <option value="bdtd">BDTD Brasil (Teses & Dissertações)</option>
                <option value="openaire">OpenAIRE (EU)</option>
                <option value="eric">ERIC (Educação)</option>
                <option value="datacite">DataCite Commons</option>
                <option value="osf">OSF Preprints</option>
                <option value="lareferencia">LA Referencia (América Latina)</option>
                <option value="biorxiv">bioRxiv / medRxiv Pre-prints</option>
                <option value="elife">eLife Sciences</option>
                <option value="clinicaltrials">ClinicalTrials.gov (NIH)</option>
                <option value="nasa">NASA NTRS (Aeroespacial)</option>
                <option value="worldbank">Banco Mundial (Economia)</option>
                <option value="dryad">Dryad (Dados Científicos)</option>
                <option value="pmc">PubMed Central (Texto Integral OA)</option>
                <option value="ncbibooks">NCBI Bookshelf (Livros & Manuais)</option>
                <option value="harvard">Harvard Dataverse</option>
                <option value="gbif">GBIF Literature (Biodiversidade)</option>
                <option value="chembl">ChEMBL / EMBL-EBI (Química)</option>
                <option value="undl">Biblioteca Digital da ONU</option>
                <option value="mitdspace">MIT DSpace (Artigos & Teses)</option>
                <option value="osti">OSTI.gov (Energia, Física & Eng.)</option>
                <option value="usgs">USGS (Geociências & Terra)</option>
                <option value="biostudies">BioStudies / EMBL-EBI</option>
                <option value="medlineplus">MedlinePlus / NLM (Saúde)</option>
                <option value="crossrefbooks">Crossref Livros & Monografias</option>
                <option value="inspirehep">INSPIRE-HEP (Física CERN/DESY)</option>
                <option value="cinii">CiNii Research (Japão / NII)</option>
                <option value="jstage">J-STAGE (Periódicos do Japão)</option>
                <option value="cepal">CEPAL / ONU (América Latina)</option>
                <option value="unesp">UNESP Repositório (Brasil)</option>
                <option value="nber">NBER Working Papers (Economia)</option>
                <option value="caltechdata">CaltechDATA (Caltech)</option>
                <option value="b2share">EUDAT B2SHARE (Dados EU)</option>
                <option value="ufmg">UFMG Repositório (Brasil)</option>
                <option value="ufba">UFBA Repositório (Brasil)</option>
                <option value="ipea">IPEA (Economia & Políticas Públicas)</option>
                <option value="conicet">CONICET Digital (Argentina)</option>
                <option value="borealis">Borealis (Dataverse Canadá)</option>
                <option value="dataversenl">DataverseNL (Holanda)</option>
                <option value="heidata">heiDATA (Heidelberg / Alemanha)</option>
                <option value="tuwien">TU Wien Research Data (Áustria)</option>
                <option value="uporto">UPorto Repositório Aberto (Portugal)</option>
                <option value="cernopendata">CERN Open Data (LHC / Física)</option>
                <option value="ufrj">UFRJ Pantheon (Brasil)</option>
                <option value="ufu">UFU Repositório (Brasil)</option>
                <option value="ufla">UFLA Repositório (Agronomia & Bio)</option>
                <option value="ufes">UFES Repositório (Brasil)</option>
                <option value="uniandes">Uniandes Séneca (Colômbia)</option>
                <option value="pucp">PUCP Repositório (Peru)</option>
                <option value="northwestern">Northwestern Prism (EUA)</option>
                <option value="nyu">NYU UltraViolet (New York Univ.)</option>
                <option value="ulisboa">ULisboa Repositório (Portugal)</option>
                <option value="upv">UPV RiuNet (Espanha)</option>
                <option value="iscte">ISCTE-IUL Repositório (Portugal)</option>
                <option value="ufscar">UFSCar Repositório (Brasil)</option>
                <option value="ufjf">UFJF Repositório (Brasil)</option>
                <option value="udelar">UdelaR Colibrí (Uruguai)</option>
                <option value="csuc">CORA / CSUC (Catalunha)</option>
                <option value="qdr">QDR Syracuse (Ciências Sociais)</option>
                <option value="tugraz">TU Graz Repository (Áustria)</option>
                <option value="fau">FAU OPEN (Alemanha)</option>
                <option value="ufam">UFAM TEDE (Amazonas / Brasil)</option>
                <option value="ufms">UFMS Repositório (Brasil)</option>
                <option value="ufpa">UFPA Repositório (Brasil / Amazônia)</option>
                <option value="furg">FURG Repositório (Oceanografia / Brasil)</option>
                <option value="darus">DaRUS (Stuttgart / Alemanha)</option>
                <option value="dataverseno">DataverseNO (Noruega)</option>
                <option value="unimi">UniMi Dataverse (Milão / Itália)</option>
                <option value="ufv">UFV Locus (Brasil)</option>
                <option value="rcaap">RCAAP Comum (Portugal)</option>
                <option value="uac">UAc Repositório (Açores / Portugal)</option>
                <option value="utad">UTAD Repositório (Portugal)</option>
                <option value="osu">Ohio State Knowledge Bank (EUA)</option>
                <option value="uva">UVA LibraData (EUA)</option>
                <option value="aussda">AUSSDA (Áustria)</option>
                <option value="fzjuelich">Jülich DATA (Alemanha)</option>
                <option value="crossda">CROSSDA (Croácia)</option>
                <option value="pku">PKU Open Data (Pequim / China)</option>
                <option value="ifmg">IFMG Repositório (Brasil)</option>
                <option value="ipl">IPL Repositório (Lisboa / Portugal)</option>
                <option value="ipb">IPB Biblioteca Digital (Portugal)</option>
                <option value="okr">Open Knowledge Repository (Banco Mundial)</option>
                <option value="uottawa">uO Research (Ottawa / Canadá)</option>
                <option value="auckland">ResearchSpace Auckland (Nova Zelândia)</option>
                <option value="ub">Dipòsit UB (Barcelona / Espanha)</option>
                <option value="us">idUS Sevilla (Espanha)</option>
                <option value="asu">ASU Dataverse (Arizona / EUA)</option>
                <option value="fiu">FIU Dataverse (Florida / EUA)</option>
                <option value="penn">Penn ScholarlyCommons (EUA)</option>
                <option value="vt">VTechWorks (Virginia Tech / EUA)</option>
                <option value="udel">UD Dataverse (Delaware / EUA)</option>
                <option value="nus">ScholarBank@NUS (Singapura)</option>
                <option value="upza">UPSpace (Pretória / África do Sul)</option>
                <option value="dut">OpenScholar DUT (África do Sul)</option>
                <option value="uibadan">UI Repository (Ibadan / Nigéria)</option>
                <option value="ifba">IFBA Repositório (Brasil)</option>
                <option value="ufca">UFCA Repositório (Brasil)</option>
                <option value="ismt">ISMT Repositório (Coimbra / Portugal)</option>
                <option value="yale">Yale Dataverse (EUA)</option>
                <option value="dartmouth">Dartmouth Dataverse (EUA)</option>
                <option value="uoregon">Scholars&apos; Bank (Oregon / EUA)</option>
                <option value="unbca">UNB Dataverse (Canadá)</option>
                <option value="gupea">GUPEA (Gotemburgo / Suécia)</option>
                <option value="ucp">UCP Repositório (Portugal)</option>
                <option value="ualg">Sapientia UAlg (Algarve / Portugal)</option>
                <option value="utppa">RIDDA2 UTP (Panamá)</option>
                <option value="unipampa">UNIPAMPA Repositório (Brasil)</option>
                <option value="unila">UNILA DSpace (Brasil / LATAM)</option>
                <option value="adelaide">Adelaide Digital Library (Austrália)</option>
                <option value="umass">ScholarWorks@UMass (EUA)</option>
                <option value="wisc">MINDS@UW (Wisconsin / EUA)</option>
                <option value="ucd">UCD Research Repository (Dublin / Irlanda)</option>
                <option value="ucc">CORA Cork (Irlanda)</option>
                <option value="manitoba">MSpace Manitoba (Canadá)</option>
                <option value="uwc">UWC ETD (África do Sul)</option>
                <option value="uma">DigitUMa (Madeira / Portugal)</option>
                <option value="ipcb">IPCB Repositório (Portugal)</option>
                <option value="ifb">IFB Repositório (Brasília / Brasil)</option>
                <option value="umn">Digital Conservancy (Minnesota / EUA)</option>
                <option value="iuindy">IU Indianapolis ScholarWorks (EUA)</option>
                <option value="comillas">Comillas Repositório (Madri / Espanha)</option>
                <option value="udspace">UDSpace (Delaware / EUA)</option>
                <option value="temple">Temple ScholarShare (EUA)</option>
                <option value="tudortmund">Eldorado TU Dortmund (Alemanha)</option>
                <option value="gmu">Mason Dataverse (George Mason / EUA)</option>
                <option value="ipbeja">IPBeja Repositório (Portugal)</option>
                <option value="ufersa">UFERSA Repositório (Brasil)</option>
                <option value="uepg">RI UEPG (Paraná / Brasil)</option>
                <option value="ifsc">IFSC Repositório (Brasil)</option>
                <option value="ifce">IFCE Repositório (Ceará / Brasil)</option>
                <option value="dansarch">DANS Archaeology (Holanda)</option>
                <option value="dansssh">DANS Social Sciences (Holanda)</option>
                <option value="danslife">DANS Life Sciences (Holanda)</option>
                <option value="dansphys">DANS Physical &amp; Tech (Holanda)</option>
                <option value="mainz">Gutenberg Open Science (Mainz / Alemanha)</option>
                <option value="giessen">JLUpub Giessen (Alemanha)</option>
                <option value="ipv">IPV Repositório (Viseu / Portugal)</option>
                <option value="pucpdatos">PUCP Datos (Lima / Peru)</option>
                <option value="ifap">IFAP Repositório (Amapá / Brasil)</option>
                <option value="ifms">IFMS Repositório (MS / Brasil)</option>
                <option value="unibas">edoc.unibas.ch (Basel / Suíça)</option>
                <option value="upc">UPCommons UPC (Barcelona / Espanha)</option>
                <option value="ucalgary">PRISM UCalgary (Canadá)</option>
                <option value="wits">WIReDSpace Wits (África do Sul)</option>
                <option value="dalhousie">DalSpace Dalhousie (Canadá)</option>
                <option value="javeriana">Javeriana Repositório (Colômbia)</option>
                <option value="upf">e-Repositori UPF (Barcelona / Espanha)</option>
                <option value="uv">RODERIC Valencia (Espanha)</option>
                <option value="aut">Tuwhera AUT (Nova Zelândia)</option>
                <option value="mak">MakIR Makerere (Uganda)</option>
                <option value="repod">RepOD ICM (Polônia)</option>
                <option value="fiocruz">Arca Dados Fiocruz (Brasil)</option>
                <option value="udea">Biblioteca Digital UdeA (Colômbia)</option>
                <option value="usil">Repositorio USIL (Peru)</option>
                <option value="udl">Repositori UdL (Lleida / Espanha)</option>
                <option value="upna">Academica-e UPNA (Navarra / Espanha)</option>
                <option value="ual">Repositorio UAL (Almería / Espanha)</option>
                <option value="ujaen">RUJA Jaén (Espanha)</option>
                <option value="ifro">IFRO Repositório (Rondônia / Brasil)</option>
                <option value="ubu">RIUBU Burgos (Espanha)</option>
                <option value="ifpe">IFPE Repositório (Pernambuco / Brasil)</option>
                <option value="ucla">UCLA Dataverse (EUA)</option>
                <option value="redu">REDU Unicamp (Brasil)</option>
                <option value="icarda">CGIAR MEL Data (Global)</option>
                <option value="jagiellonian">RUJ Jagiellonian (Cracóvia / Polônia)</option>
                <option value="uce">UCE DSpace (Quito / Equador)</option>
                <option value="bu">OpenBU Boston Univ. (EUA)</option>
                <option value="ucuenca">UCuenca DSpace (Equador)</option>
                <option value="espol">ESPOL DSpace (Guayaquil / Equador)</option>
                <option value="bilkent">Bilkent Repository (Ancara / Turquia)</option>
                <option value="konstanz">KOPS Konstanz (Alemanha)</option>
                <option value="quqa">QSpace Qatar Univ. (Catar)</option>
                <option value="huberlin">edoc HU-Berlin (Alemanha)</option>
                <option value="elte">ELTE EDIT (Budapeste / Hungria)</option>
                <option value="hannover">Hannover Repo (Alemanha)</option>
                <option value="upatras">Nemertes Patras (Grécia)</option>
                <option value="arizona">UA Repository (Arizona / EUA)</option>
                <option value="upc_pe">UPC Repositório (Peru)</option>
                <option value="itu">POLEN ITU (Istambul / Turquia)</option>
                <option value="unc_ar">RDU UNC (Córdoba / Argentina)</option>
                <option value="ku_us">KU ScholarWorks (Kansas / EUA)</option>
                <option value="aub">ScholarWorks AUB (Beirute / Líbano)</option>
                <option value="unr_ar">RepHip UNR (Rosário / Argentina)</option>
                <option value="ukzn">ResearchSpace UKZN (África do Sul)</option>
                <option value="hacettepe">Hacettepe Open Access (Turquia)</option>
                <option value="knust">KNUSTSpace (Gana)</option>
                <option value="unsaac">UNSAAC Repositório (Cusco / Peru)</option>
                <option value="upch">UPCH Cayetano Heredia (Peru)</option>
                <option value="strathke">SU+ Strathmore (Quênia)</option>
                <option value="ifrr">IFRR Repositório (Roraima / Brasil)</option>
                <option value="ntu_dr">DR-NTU (Singapura)</option>
                <option value="kyoto">Kyoto KURENAI (Japão)</option>
                <option value="ankara">Ankara Open Access (Turquia)</option>
                <option value="espe">ESPE Repositório (Equador)</option>
                <option value="sun_za">SUNScholar (África do Sul)</option>
                <option value="unne">UNNE Repositório (Argentina)</option>
                <option value="uu_nl">Utrecht Theses (Países Baixos)</option>
                <option value="ua_es">RUA Alicante (Espanha)</option>
                <option value="uib_es">UIB Repositório (Espanha)</option>
                <option value="uva_es">UVaDOC Valladolid (Espanha)</option>
                <option value="amu_pl">AMUR Poznań (Polônia)</option>
                <option value="uni_pe">UNI Repositório (Peru)</option>
                <option value="ntu_tw">NTU Scholars (Taiwan)</option>
                <option value="mcmaster">MacSphere (McMaster / Canadá)</option>
                <option value="uw_edu">UW ResearchWorks (Washington / EUA)</option>
                <option value="lincoln_nz">Lincoln Archive (Nova Zelândia)</option>
                <option value="istanbul_tr">Istanbul Open Access (Turquia)</option>
                <option value="marmara_tr">Marmara Open Access (Turquia)</option>
                <option value="ul_ie">UL Limerick (Irlanda)</option>
                <option value="selcuk_tr">Selçuk Open Access (Turquia)</option>
                <option value="nuig_ie">Galway Repository (Irlanda)</option>
                <option value="ucc_gh">UCCSpace (Gana)</option>
                <option value="tut_za">TUT Vital (África do Sul)</option>
                <option value="cut_za">CUT Repository (África do Sul)</option>
                <option value="uam_mx">Zaloamati UAM (México)</option>
                <option value="uvic_ca">UVicSpace (Victoria / Canadá)</option>
                <option value="uis_co">Noesis UIS (Colômbia)</option>
                <option value="udistrital">RIUD Distrital (Colômbia)</option>
                <option value="utn_ar">RIA UTN (Argentina)</option>
                <option value="pucp_tesis">PUCP Tesis (Peru)</option>
                <option value="usm_cl">USM Repositório (Chile)</option>
                <option value="buap_mx">BUAP Repositório (México)</option>
                <option value="reunir">Re-UNIR (Espanha)</option>
                <option value="tec_cr">TEC Repositório (Costa Rica)</option>
                <option value="puce_ec">PUCE Repositório (Equador)</option>
                <option value="utp_co">UTP Pereira (Colômbia)</option>
                <option value="tspace_ca">TSpace Toronto (Canadá)</option>
                <option value="qspace_ca">QSpace Queen’s (Canadá)</option>
                <option value="erepo_uef">eRepo UEF (Finlândia)</option>
                <option value="york_ca">YorkSpace (Canadá)</option>
                <option value="cput_za">CPUT ETD (África do Sul)</option>
                <option value="unza_zm">UNZA Repository (Zâmbia)</option>
                <option value="udp_cl">UDP Repositório (Chile)</option>
                <option value="unilibre">Unilibre Repositório (Colômbia)</option>
                <option value="uniminuto">UNIMINUTO (Colômbia)</option>
                <option value="unalm_pe">UNALM La Molina (Peru)</option>
                <option value="ucsm_pe">UCSM Santa María (Peru)</option>
                <option value="uoc">O2 UOC (Espanha)</option>
                <option value="uni_stuttgart">ELIB Stuttgart (Alemanha)</option>
                <option value="unipi_gr">Dione Piraeus (Grécia)</option>
                <option value="uned_cr">UNED Costa Rica</option>
                <option value="goettingen_dv">GRO.data Göttingen (Alemanha)</option>
                <option value="unab_co">UNAB Bucaramanga (Colômbia)</option>
                <option value="unad_co">UNAD Colômbia</option>
                <option value="aueb_gr">PYXIDA AUEB (Grécia)</option>
                <option value="uncp_pe">UNCP Huancayo (Peru)</option>
                <option value="bonn_dv">bonndata Bonn (Alemanha)</option>
                <option value="lasalle_co">Ciencia Unisalle (Colômbia)</option>
                <option value="unco_ar">RDI UNComa (Argentina)</option>
                <option value="icesi">Icesi Repositório (Colômbia)</option>
                <option value="vut_cz">VUT Brno (Rep. Tcheca)</option>
                <option value="cefetmg">CEFET-MG (Brasil)</option>
                <option value="nottingham">Nottingham Repository (Reino Unido)</option>
                <option value="uandes_cl">UAndes Repositório (Chile)</option>
                <option value="pucrs">TEDE PUCRS (Brasil)</option>
                <option value="ucr_cr">Kérwá UCR (Costa Rica)</option>
                <option value="rodbuk">RODBUK Cracóvia (Polônia)</option>
                <option value="uba_ar">UBA FFyL (Argentina)</option>
                <option value="eciencia_dv">e-CienciaDatos (Espanha)</option>
                <option value="esan">ESAN Repositório (Peru)</option>
                <option value="sciencespo">Sciences Po Data (França)</option>
                <option value="cuhk_dv">CUHK Research Data (Hong Kong)</option>
                <option value="cip_dv">CIP Dataverse (Peru / CGIAR)</option>
                <option value="ifal_br">IFAL Repositório (Brasil)</option>
                <option value="ufcspa_br">UFCSPA Repositório (Brasil)</option>
                <option value="cifor_dv">CIFOR Data (Indonésia / Global)</option>
                <option value="umk_pl">UMK Repozytorium (Polônia)</option>
                <option value="brin_dv">BRIN Dataverse (Indonésia)</option>
                <option value="enap_br">ENAP Repositório (Brasil)</option>
                <option value="nycu_dv">NYCU Dataverse (Taiwan)</option>
                <option value="lida_dv">LiDA Dataverse (Lituânia)</option>
                <option value="ulpgc_es">AccedaCRIS ULPGC (Espanha)</option>
                <option value="uw_warsaw">UW Repozytorium (Varsóvia / Polônia)</option>
                <option value="odissei_dv">ODISSEI Portal (Holanda)</option>
                <option value="vsb_cz">VSB-TUO Ostrava (Rep. Tcheca)</option>
                <option value="up_cz">UPCE Pardubice (Rep. Tcheca)</option>
                <option value="tul_cz">TUL Liberec (Rep. Tcheca)</option>
                <option value="iyte_tr">IYTE Izmir Tech (Turquia)</option>
                <option value="uludag_tr">Bursa Uludağ (Turquia)</option>
                <option value="mackenzie_br">Mackenzie Adelpha (Brasil)</option>
                <option value="bau_tr">Bahçeşehir Univ. (Turquia)</option>
                <option value="balikesir_tr">Balıkesir Univ. (Turquia)</option>
                <option value="ur_pl">UR Rzeszów (Polônia)</option>
                <option value="kul_pl">KUL Lublin (Polônia)</option>
                <option value="p_lodz">Łódź Univ. of Tech. (Polônia)</option>
                <option value="nie_dv">NIE Data Repository (Singapura)</option>
                <option value="unesc_br">UNESC Repositório (Brasil)</option>
                <option value="ipp_pt">RECIPP Porto (Portugal)</option>
                <option value="beykoz_tr">Beykoz Univ. (Turquia)</option>
                <option value="kuleuven_be">Lirias KU Leuven (Bélgica)</option>
                <option value="uu_repo_nl">Utrecht Univ. Repo (Países Baixos)</option>
                <option value="gtu_tr">GTU Gebze Tech (Turquia)</option>
                <option value="dicle_tr">Dicle Univ. (Turquia)</option>
                <option value="omu_tr">OMU Samsun (Turquia)</option>
                <option value="comu_tr">COMU Çanakkale (Turquia)</option>
                <option value="pau_tr">PAU Pamukkale (Turquia)</option>
                <option value="izu_tr">IZU Istanbul (Turquia)</option>
                <option value="ihu_tr">IHU Ibn Haldun (Turquia)</option>
                <option value="ipsantarem_pt">IPSantarém Repositório (Portugal)</option>
                <option value="cut_cy">Ktisis CUT (Chipre)</option>
                <option value="unlu_ar">RI UNLu Luján (Argentina)</option>
                <option value="btu_tr">Bursa Tech Univ. (Turquia)</option>
                <option value="bartin_tr">Bartın Univ. (Turquia)</option>
                <option value="uskudar_tr">Üsküdar Univ. (Turquia)</option>
                <option value="usak_tr">Uşak Univ. (Turquia)</option>
                <option value="sinop_tr">Sinop Univ. (Turquia)</option>
                <option value="erzurum_tr">Erzurum Tech Univ. (Turquia)</option>
                <option value="ohu_tr">Ömer Halisdemir Univ. (Turquia)</option>
                <option value="adnan_tr">Aydın Adnan Menderes (Turquia)</option>
                <option value="cankiri_tr">Çankırı Karatekin (Turquia)</option>
                <option value="utk_us">TRACE Tennessee (EUA)</option>
                <option value="unimelb_au">Minerva Access Melbourne (Austrália)</option>
                <option value="ucs_br">UCS Repositório (Brasil)</option>
                <option value="ibict_br">RIDI IBICT (Brasil)</option>
                <option value="ifrj_br">IFRJ Repositório (Brasil)</option>
                <option value="uniube_br">Uniube Repositório (Brasil)</option>
                <option value="adattar_hu">Adattár Debrecen (Hungria)</option>
                <option value="emu_ee">EMU DSpace (Estônia)</option>
                <option value="najah_ps">An-Najah Repo (Palestina)</option>
                <option value="bracu_bd">BRAC Univ. Repo (Bangladesh)</option>
                <option value="nsu_bd">North South Univ. (Bangladesh)</option>
                <option value="univen_za">UniVen DSpace (África do Sul)</option>
                <option value="jpl_dv">NASA JPL Open Repository (EUA)</option>
                <option value="whoi_dv">MBLWHOI Library Dataverse (EUA)</option>
                <option value="csda_dv">CSDA Dataverse (Rep. Tcheca)</option>
                <option value="adp_dv">ADP Dataverse (Eslovênia)</option>
                <option value="lv_dv">DataverseLV (Letônia)</option>
                <option value="cidacs_dv">CIDACS Dataverse (Brasil)</option>
                <option value="ofd_dv">Open Forest Data (Polônia)</option>
                <option value="issda_dv">ISSDA Dataverse (Irlanda)</option>
                <option value="datadoi_dv">DATADOI (Estônia)</option>
                <option value="ua_dv">DataverseUA (Ucrânia)</option>
                <option value="hkust_dv">DataSpace@HKUST (Hong Kong)</option>
                <option value="iit_dv">IIT Dataverse (Itália)</option>
                <option value="vtti_dv">VTTI Dataverse (EUA)</option>
                <option value="rsu_dv">RSU Dataverse (Letônia)</option>
                <option value="uwyo_dv">Wyoming Data Repository (EUA)</option>
                <option value="ipgp_dv">IPGP Research Collection (França)</option>
                <option value="bsc_dv">BSC Dataverse (Espanha)</option>
                <option value="rda_unr_dv">RDA-UNR Dataverse (Argentina)</option>
                <option value="dare_uol_dv">DARE Oldenburg (Alemanha)</option>
                <option value="soildata_dv">SoilData MapBiomas (Brasil)</option>
                <option value="datice_dv">DATICE (Islândia)</option>
                <option value="datapb_dv">DataPB UFPB (Brasil)</option>
                <option value="polen_fccn_dv">POLEN DataHub FCCN (Portugal)</option>
                <option value="resiliencia_cl_dv">Datos para Resiliencia (Chile)</option>
                <option value="lore_list_dv">LORE LIST (Luxemburgo)</option>
                <option value="uw_dane_dv">Dane Badawcze UW (Polônia)</option>
                <option value="datasets_up_dv">DatasetsUP (Peru)</option>
                <option value="polyu_dv">PolyU Data (Hong Kong)</option>
                <option value="dados_ipb_dv">DADOS IPB (Portugal)</option>
                <option value="fgv_dv">FGV Dataverse (Brasil)</option>
                <option value="deic_dv">DeiC Dataverse (Dinamarca)</option>
                <option value="ifdc_dv">IFDC Dataverse (EUA)</option>
                <option value="mincultura_dv">MinCultura Artes (Colômbia)</option>
                <option value="usach_dv">USACH Datos (Chile)</option>
                <option value="uff_br">RI UFF (Brasil)</option>
                <option value="uneb_br">Saber Aberto UNEB (Brasil)</option>
                <option value="stj_br">BDJur STJ (Brasil)</option>
                <option value="uniceub_br">RI UniCEUB (Brasil)</option>
                <option value="unifran_br">RI UNIFRAN (Brasil)</option>
                <option value="unit_br">OpenRIT UNIT (Brasil)</option>
                <option value="idp_br">RI IDP (Brasil)</option>
                <option value="mpeg_br">RI Museu Goeldi MPEG (Brasil)</option>
                <option value="unicap_br">TEDE UNICAP (Brasil)</option>
                <option value="stf_br">Biblioteca Digital STF (Brasil)</option>
                <option value="uvv_br">RI UVV (Brasil)</option>
                <option value="uern_br">RI UERN (Brasil)</option>
                <option value="embrapa_redape_dv">Redape Embrapa (Brasil)</option>
                <option value="ifpr_br">RI IFPR (Brasil)</option>
                <option value="mpf_br">BD MPF (Brasil)</option>
                <option value="sgb_br">RIGeo SGB/CPRM (Brasil)</option>
                <option value="uepb_br">RI UEPB (Brasil)</option>
                <option value="unifoa_br">RI UniFOA (Brasil)</option>
                <option value="uergs_br">RI UERGS (Brasil)</option>
                <option value="cetem_br">Mineralis CETEM (Brasil)</option>
                <option value="ibict_repo_br">RI IBICT (Brasil)</option>
                <option value="tjmg_br">BD TJMG (Brasil)</option>
                <option value="cefetrj_br">RI CEFET-RJ (Brasil)</option>
                <option value="unespar_br">RI UNESPAR (Brasil)</option>
                <option value="uenp_br">RI UENP (Brasil)</option>
                <option value="unimontes_br">RI Unimontes (Brasil)</option>
                <option value="ucsal_br">RI UCSAL (Brasil)</option>
                <option value="ufopa_br">RI UFOPA (Brasil)</option>
                <option value="unialfa_br">RI UNIALFA (Brasil)</option>
                <option value="cesupa_br">RI CESUPA (Brasil)</option>
                <option value="cetesb_br">RI CETESB (Brasil)</option>
                <option value="unifev_br">RI UNIFEV (Brasil)</option>
                <option value="metodista_br">RI Metodista (Brasil)</option>
                <option value="univasf_br">RI UNIVASF (Brasil)</option>
                <option value="unimar_br">RI UNIMAR (Brasil)</option>
                <option value="iz_sp_br">RI IZ-SP (Brasil)</option>
                <option value="iac_br">RI IAC (Brasil)</option>
                <option value="uemg_br">RI UEMG (Brasil)</option>
                <option value="trt12_br">BD TRT-12 (Brasil)</option>
                <option value="ifes_br">RI IFES (Brasil)</option>
                <option value="uscs_br">RI USCS (Brasil)</option>
                <option value="puccamp_br">RI PUC-Campinas (Brasil)</option>
                <option value="domhelder_br">RI Dom Helder (Brasil)</option>
                <option value="tjpa_br">BD TJPA (Brasil)</option>
                <option value="depositadados_dv">Deposita Dados IBICT (Brasil)</option>
                <option value="unemat_br">RI UNEMAT (Brasil)</option>
                <option value="ufg_rdp_dv">RDP UFG (Brasil)</option>
                <option value="lattesdata_dv">LattesData CNPq (Brasil)</option>
                <option value="ifto_br">RI IFTO (Brasil)</option>
                <option value="iris_paho">IRIS OPAS/OMS (Brasil/Américas)</option>
                <option value="udesc_br">RI UDESC (Brasil)</option>
                <option value="inep_riep_br">RIEP INEP (Brasil)</option>
                <option value="usb_co">BD USB (Colômbia)</option>
                <option value="uniatlantico_co">RI Uniatlántico (Colômbia)</option>
                <option value="ubi_pt">uBibliorum UBI (Portugal)</option>
                <option value="ipleiria_pt">IC-Online IPLeiria (Portugal)</option>
                <option value="up_mz">RI UP Maputo (Moçambique)</option>
                <option value="unbosque_co">RI Univ. El Bosque (Colômbia)</option>
                <option value="unicordoba_co">RI Univ. de Córdoba (Colômbia)</option>
                <option value="ut_co">RI Univ. del Tolima (Colômbia)</option>
                <option value="ucn_co">RI UCN (Colômbia)</option>
                <option value="ucaldas_co">RI Univ. de Caldas (Colômbia)</option>
                <option value="cgu_br">Base de Conhecimento CGU (Brasil)</option>
                <option value="esp_mg_br">RI ESP-MG (Brasil)</option>
                <option value="unfv_pe">RI UNFV (Peru)</option>
                <option value="upeu_pe">RI UPeU (Peru)</option>
                <option value="unap_pe">RI UNAP Puno (Peru)</option>
                <option value="unjbg_pe">RI UNJBG Tacna (Peru)</option>
                <option value="unc_pe">RI UNC Cajamarca (Peru)</option>
                <option value="uss_cl">RI USS (Chile)</option>
                <option value="unsch_pe">RI UNSCH Ayacucho (Peru)</option>
                <option value="rpsico_ar">RPSico UNMdP (Argentina)</option>
                <option value="unamad_pe">RI UNAMAD (Peru)</option>
                <option value="unj_pe">RI UNJ Jaén (Peru)</option>
                <option value="trt3_br">BD TRT-3 (Brasil)</option>
                <option value="camara_br">BD Câmara dos Deputados (Brasil)</option>
                <option value="umng_co">RI UMNG (Colômbia)</option>
                <option value="iteso_mx">REI ITESO (México)</option>
                <option value="utem_cl">RI UTEM (Chile)</option>
                <option value="unica_pe">RI UNICA Ica (Peru)</option>
                <option value="elpoli_co">RI El Poli (Colômbia)</option>
                <option value="udca_co">RI U.D.C.A (Colômbia)</option>
                <option value="usco_co">RI USCO (Colômbia)</option>
                <option value="unamba_pe">RI UNAMBA Apurímac (Peru)</option>
                <option value="udh_pe">RI UDH Huánuco (Peru)</option>
                <option value="unju_ar">RI UNJu Jujuy (Argentina)</option>
                <option value="ufam_br">RIU UFAM (Brasil)</option>
                <option value="uea_br">RI UEA (Brasil)</option>
                <option value="uemasul_br">RI UEMASUL (Brasil)</option>
                <option value="ucp_co">RI UCP Pereira (Colômbia)</option>
                <option value="ces_co">RI CES Medellín (Colômbia)</option>
                <option value="umariana_co">RI Univ. Mariana (Colômbia)</option>
                <option value="ean_co">RI Univ. EAN (Colômbia)</option>
                <option value="uniquindio_co">BD Uniquindío (Colômbia)</option>
                <option value="unibague_co">RI Unibagué (Colômbia)</option>
                <option value="untumbes_pe">RI UNTumbes (Peru)</option>
                <option value="ucundinamarca_co">RI UCundinamarca (Colômbia)</option>
                <option value="uwiener_pe">RI Univ. Wiener (Peru)</option>
                <option value="pmgo_br">DSpace PMGO (Brasil)</option>
                <option value="cmmg_br">RI CMMG (Brasil)</option>
                <option value="ucacue_ec">RI UCACUE (Equador)</option>
                <option value="uah_cl">RI UAH (Chile)</option>
                <option value="uabc_mx">RI UABC (México)</option>
                <option value="up_mx">Scripta UP (México)</option>
                <option value="uarm_pe">RI UARM (Peru)</option>
                <option value="uv_mx">CDigital UV (México)</option>
                <option value="udem_mx">RI UDEM (México)</option>
                <option value="ibero_mx">RI IBERO (México)</option>
                <option value="utn_cr">RI UTN (Costa Rica)</option>
                <option value="uniclaretiana_co">RI Uniclaretiana (Colômbia)</option>
                <option value="ufsj_br">RI UFSJ (Brasil)</option>
                <option value="unifal_br">RI UNIFAL-MG (Brasil)</option>
                <option value="urosario_co">RI Univ. del Rosario (Colômbia)</option>
                <option value="udec_cl">RI UdeC (Chile)</option>
                <option value="unas_pe">RI UNAS (Peru)</option>
                <option value="ujat_mx">RI UJAT (México)</option>
                <option value="uft_cl">RI UFT (Chile)</option>
                <option value="uvm_cl">RI UVM (Chile)</option>
                <option value="unlz_ar">RI UNLZ (Argentina)</option>
                <option value="unah_pe">RI UNAH (Peru)</option>
                <option value="unse_ar">RI UNSE (Argentina)</option>
                <option value="ucentral_cl">RI UCentral (Chile)</option>
                <option value="uji_es">Repositori UJI (Espanha)</option>
                <option value="upct_es">RI UPCT (Espanha)</option>
                <option value="unileon_es">BULERIA ULE (Espanha)</option>
                <option value="uct_pe">RI UCT (Peru)</option>
                <option value="umh_es">RI UMH (Espanha)</option>
                <option value="zamorano_hn">BD Zamorano (Honduras)</option>
                <option value="unae_ec">RI UNAE (Equador)</option>
                <option value="uees_ec">RI UEES (Equador)</option>
                <option value="ort_uy">RAD ORT (Uruguai)</option>
                <option value="ucjc_es">RI UCJC (Espanha)</option>
                <option value="upec_ec">RI UPEC (Equador)</option>
                <option value="unaj_pe">RI UNAJ (Peru)</option>
                <option value="alicia_pe">ALICIA CONCYTEC (Peru — VuFind Nacional)</option>
                <option value="rraae_ec">RRAAE CEDIA (Equador — VuFind Nacional)</option>
                <option value="duzce_tr">Düzce Open Access (Turquia)</option>
                <option value="helsinki_fi">HELDA Helsinki (Finlândia)</option>
                <option value="gatech_us">SMARTech Georgia Tech (EUA)</option>
                <option value="suny_us">SOAR SUNY (EUA)</option>
                <option value="usherbrooke_ca">Savoirs UdeS (Canadá)</option>
                <option value="kastamonu_tr">Kastamonu Open Access (Turquia)</option>
                <option value="sua_tz">SUAIRE (Tanzânia)</option>
                <option value="ege_tr">Ege Open Access (Turquia)</option>
                <option value="baskent_tr">Başkent Open Access (Turquia)</option>
                <option value="karabuk_tr">Karabük Open Access (Turquia)</option>
                <option value="up_br">RI Universidade Positivo (Brasil)</option>
                <option value="cgspace_global">CGSpace CGIAR (Internacional)</option>
                <option value="necmettin_tr">Necmettin Erbakan Open Access (Turquia)</option>
                <option value="une_pe">RI UNE La Cantuta (Peru)</option>
                <option value="ufs_za">KovsieScholar UFS (África do Sul)</option>
                <option value="utadeo_co">Expeditio UTadeo (Colômbia)</option>
                <option value="uan_co">RI UAN (Colômbia)</option>
                <option value="ugc_co">RI UGC (Colômbia)</option>
                <option value="poligran_co">Alejandría PoliGran (Colômbia)</option>
                <option value="kent_tr">İstanbul Kent Open Access (Turquia)</option>
                <option value="unimayor_co">RI Unimayor Cauca (Colômbia)</option>
                <option value="ucn_cl">RI UCN (Chile)</option>
                <option value="ufv_locus_br">LOCUS UFV (Brasil)</option>
                <option value="sibdi_ucr_cr">SIBDI UCR (Costa Rica)</option>
                <option value="uja_es">CREA UJA (Espanha)</option>
                <option value="nu_kz">NUR Nazarbayev Univ. (Cazaquistão)</option>
                <option value="gelisim_tr">İstanbul Gelişim Open Access (Turquia)</option>
                <option value="umecit_pa">RI UMECIT (Panamá)</option>
                <option value="ulacit_cr">RI ULACIT (Costa Rica)</option>
                <option value="lasallista_co">RI Unilasallista (Colômbia)</option>
                <option value="udb_sv">RD UDB (El Salvador)</option>
                <option value="fenerbahce_tr">Fenerbahçe Univ. Open Access (Turquia)</option>
                <option value="unac_co">RI UNAC (Colômbia)</option>
                <option value="uamerica_co">RI UAmérica (Colômbia)</option>
                <option value="missouri_us">MOspace Univ. of Missouri (EUA)</option>
                <option value="acu_au">ACU Research Bank (Austrália)</option>
                <option value="iica_org">RI IICA (Américas)</option>
                <option value="tu_darmstadt_de">TUprints TU Darmstadt (Alemanha)</option>
                <option value="radboud_theses_nl">Radboud Univ. Theses (Países Baixos)</option>
                <option value="cimmyt_org">CIMMYT Repository (Internacional)</option>
                <option value="viu_ca">VIURRSpace (Canadá)</option>
                <option value="ouc_cy">Kypseli OUC (Chipre)</option>
                <option value="lakehead_ca">Knowledge Commons Lakehead (Canadá)</option>
                <option value="uop_gr">Amitos UoP (Grécia)</option>
                <option value="unimeta_co">RI Unimeta (Colômbia)</option>
                <option value="kapadokya_tr">Kapadokya Open Access (Turquia)</option>
                <option value="ticaret_tr">İstanbul Ticaret Open Access (Turquia)</option>
                <option value="uminho_pt_dv">DataRepositorium UMinho (Portugal)</option>
                <option value="epfl_ch">Infoscience EPFL (Suíça)</option>
                <option value="aalto_fi">Aaltodoc Aalto (Finlândia)</option>
                <option value="utb_ec">DSpace UTB (Equador)</option>
                <option value="utc_ec">RI UTC (Equador)</option>
                <option value="upse_ec">RI UPSE (Equador)</option>
                <option value="uclv_cu">DSpace UCLV (Cuba)</option>
                <option value="ueb_ec">DSpace UEB (Equador)</option>
                <option value="unitec_hn">RI UNITEC (Honduras)</option>
                <option value="fuc_co">RI FUCS (Colômbia)</option>
                <option value="hsu_de">OpenHSU (Alemanha)</option>
                <option value="ibict_pesq_br_dv">IBICT Repositório de Pesquisas (Brasil)</option>
                <option value="redcol_co_vf">RedCol Minciencias (Colômbia)</option>
                <option value="arp_hu_dv">ARP Research Data (Hungria)</option>
                <option value="caltech_authors_us_inv">CaltechAUTHORS (EUA)</option>
                <option value="uchicago_us_inv">Knowledge@UChicago (EUA)</option>
                <option value="tudodata_de_dv">TUDOdata TU Dortmund (Alemanha)</option>
                <option value="berkeley_us_dv">UC Berkeley Library Dataverse (EUA)</option>
                <option value="trr170_de_dv">TRR170-DB Planetary Data (Alemanha)</option>
                <option value="uliege_be_dv">ULiège Open Data (Bélgica)</option>
                <option value="muenster_de_inv">DataStore Münster (Alemanha)</option>
                <option value="unive_it_dv">Ca’ Foscari Venezia Datarepository (Itália)</option>
                <option value="cesa_co_dv">CESA Datos Académicos (Colômbia)</option>
                <option value="oasisbr_vf">Oasisbr IBICT (Brasil)</option>
                <option value="rogue_scholar_inv">Rogue Scholar (Internacional)</option>
                <option value="cern_repo_inv">CERN Scientific Repository (Suíça)</option>
                <option value="icimod_himaldoc_inv">HIMALDOC ICIMOD (Internacional)</option>
                <option value="hcommons_works_inv">Knowledge Commons Works (Internacional)</option>
                <option value="unesco_openscience_inv">UNESCO Open Science (Internacional)</option>
                <option value="materialscloud_ch_inv">Materials Cloud Archive (Suíça)</option>
                <option value="taltech_ee_inv">TalTech Data Repository (Estônia)</option>
                <option value="bollandianum_be_inv">Museum Bollandianum (Bélgica)</option>
                <option value="msdlive_us_inv">MSD-LIVE DOE (EUA)</option>
                <option value="bamberg_de_inv">FD-Repo Uni Bamberg (Alemanha)</option>
                <option value="kth_se_inv">KTH Data Repository (Suécia)</option>
                <option value="griffith_au">Griffith Research Repository (Austrália)</option>
                <option value="aperta_tr_inv">Aperta Turkey Open Archive (Turquia)</option>
                <option value="loar_dk">LOAR Royal Danish Library (Dinamarca)</option>
                <option value="iochem_es">ioChem-BD (Espanha)</option>
                <option value="berd_nfdi_de_inv">BERD@NFDI Data Portal (Alemanha)</option>
                <option value="ebp_inp_pl">e-Biblioteka Prawnicza PAN (Polônia)</option>
                <option value="eosc_cz_inv">EOSC CZ Data Repository (Tchéquia)</option>
                <option value="uibk_at_inv">Universität Innsbruck Research Data (Áustria)</option>
                <option value="usm_data_my">OpenData@USM (Malásia)</option>
                <option value="clarin_pl_ds">CLARIN-PL (Polônia)</option>
                <option value="uvci_ci_inv">UVCI Côte d’Ivoire (Costa do Marfim)</option>
                <option value="uist_mk_ds">UIST Digital Repository (Macedônia do Norte)</option>
                <option value="clarin_it_ds">ILC-CNR CLARIN-IT (Itália)</option>
                <option value="hhu_data_de_ds">HHU ResearchData (Alemanha)</option>
                <option value="oedatarep_it_inv">OEDataRep INGV (Itália)</option>
                <option value="freidata_de_inv">FreiData Uni Freiburg (Alemanha)</option>
                <option value="clarin_lt_ds">CLARIN-LT (Lituânia)</option>
                <option value="nurdata_kz_ds">NU Research Data Repository (Cazaquistão)</option>
                <option value="nfdi4plants_de_inv">ARChive NFDI4Plants (Alemanha)</option>
                <option value="udec_cl_dv">UdeC Datos Investigación (Chile)</option>
                <option value="usc_us_dv">USC Dataverse (EUA)</option>
                <option value="javeriana_co_dv">Javeriana Datos Investigación (Colômbia)</option>
                <option value="clarin_dk_ds">CLARIN-DK-UCPH (Dinamarca)</option>
                <option value="udistrital_co_dv">UDistrital Datos Investigación (Colômbia)</option>
                <option value="istex_fr">ISTEX CNRS (França)</option>
                <option value="obis_marine">OBIS Ocean Biodiversity (UNESCO/IOC)</option>
                <option value="nih_reporter_us">NIH RePORTER (EUA)</option>
                <option value="reactome_pw">Reactome Pathway Database</option>
                <option value="europe_pmc_ppr">Europe PMC Preprints (Europa)</option>
                <option value="data_europa_eu">data.europa.eu (União Europeia)</option>
                <option value="openreview_ml">OpenReview (IA / ML)</option>
                <option value="hf_papers_ai">Hugging Face Papers (IA)</option>
                <option value="nsf_awards_us">NSF Awards (EUA)</option>
                <option value="uniprot_lit_eu">UniProt Literature (EMBL-EBI / SIB)</option>
                <option value="rcsb_pdb">RCSB Protein Data Bank</option>
                <option value="gutendex_books">Project Gutenberg (Gutendex)</option>
                <option value="ebi_pride">PRIDE Proteomics Archive (EMBL-EBI)</option>
                <option value="ebi_ols4">EMBL-EBI Ontology Lookup Service (OLS4)</option>
                <option value="ebi_interpro">InterPro Protein Families (EMBL-EBI)</option>
                <option value="europe_pmc_pat">Europe PMC Patents (EPO / USPTO)</option>
                <option value="uniprot_kb">UniProtKB Swiss-Prot / TrEMBL</option>
                <option value="doaj_journals">DOAJ Open Access Journals</option>
                <option value="ror_orgs">ROR Research Organization Registry</option>
                <option value="pubchem_ncbi">PubChem Compounds (NCBI / NIH)</option>
                <option value="checklistbank_col">Catalogue of Life (ChecklistBank)</option>
                <option value="inaturalist_taxa">iNaturalist Biodiversity Taxa</option>
                <option value="worms_marine">WoRMS Marine Species</option>
                <option value="re3data_repos">re3data.org Data Repositories</option>
                <option value="orcid_researchers">ORCID Researcher Registry</option>
                <option value="crossref_journals">Crossref Journals Directory</option>
                <option value="crossref_funders">Crossref Funder Registry</option>
                <option value="osf_registrations">OSF Preregistrations</option>
                <option value="osf_projects">OSF Research Projects</option>
                <option value="gbif_datasets">GBIF Biodiversity Datasets</option>
                <option value="nasa_cmr">NASA Earthdata CMR</option>
                <option value="nasa_images">NASA Image &amp; Video Library</option>
                <option value="europe_pmc_agr">Europe PMC Agricola (USDA / NAL)</option>
                <option value="openfda_drugs">openFDA Drug Labels (FDA / EUA)</option>
                <option value="who_gho">WHO Global Health Observatory (OMS)</option>
                <option value="uniprot_diseases">UniProt Human Diseases</option>
                <option value="europe_pmc_eth">Europe PMC Theses (EThOS)</option>
                <option value="nobel_laureates">Nobel Prize Laureates</option>
                <option value="ebi_biostudies">EMBL-EBI BioStudies</option>
                <option value="ebi_metabolights">EMBL-EBI MetaboLights</option>
                <option value="ebi_rnacentral">EMBL-EBI RNAcentral</option>
                <option value="ebi_biosamples">EMBL-EBI BioSamples</option>
                <option value="uniprot_proteomes">UniProt Proteomes</option>
                <option value="uniprot_taxonomy">UniProt Taxonomy</option>
                <option value="uniprot_keywords">UniProt Keywords Ontology</option>
                <option value="gbif_species">GBIF Species Backbone</option>
                <option value="openlibrary_authors">Open Library Authors</option>
                <option value="openfda_devices">openFDA Device Classification</option>
                <option value="ena_portal_studies">European Nucleotide Archive (ENA)</option>
                <option value="europe_pmc_ctx">Europe PMC CiteXplore</option>
                <option value="europe_pmc_hir">Europe PMC NHS Evidence</option>
                <option value="ebi_biomodels">EMBL-EBI BioModels</option>
                <option value="ebi_atlas">EMBL-EBI Expression Atlas</option>
                <option value="ebi_eva">EMBL-EBI European Variation Archive</option>
                <option value="ebi_intact">EMBL-EBI IntAct</option>
                <option value="uniprot_subcell">UniProt Subcellular Locations</option>
                <option value="uniprot_databases">UniProt Databases</option>
                <option value="gbif_orgs">GBIF Research Organizations</option>
                <option value="openfda_food_recalls">openFDA Food Safety Recalls</option>
                <option value="artic_artworks">Art Institute of Chicago</option>
                <option value="wellcome_works">Wellcome Collection</option>
                <option value="smithsonian_open">Smithsonian Open Access</option>
                <option value="cleveland_art">Cleveland Museum of Art</option>
                <option value="usda_fdc">USDA FoodData Central</option>
                <option value="ebi_omim">OMIM (via EMBL-EBI)</option>
                <option value="ebi_chebi">EMBL-EBI ChEBI</option>
                <option value="ebi_go">EMBL-EBI Gene Ontology (GO)</option>
                <option value="ebi_emdb">EMBL-EBI EMDB (Cryo-EM)</option>
                <option value="ebi_efo">EMBL-EBI EFO Ontology</option>
                <option value="ebi_pdbe">Protein Data Bank in Europe (PDBe)</option>
                <option value="openfda_drug_recalls">openFDA Drug Enforcement</option>
                <option value="openfda_device_510k">openFDA 510(k) Clearances</option>
                <option value="federal_register">U.S. Federal Register</option>
                <option value="ebi_mesh">MeSH Medical Subject Headings</option>
                <option value="ebi_pfam">EMBL-EBI Pfam Protein Families</option>
                <option value="ebi_rfam">EMBL-EBI Rfam RNA Families</option>
                <option value="ebi_metabolomics_wb">Metabolomics Workbench (EMBL-EBI)</option>
                <option value="ebi_ensembl_genomes">Ensembl Genomes (EMBL-EBI)</option>
                <option value="ebi_taxonomy">EMBL-EBI Taxonomy</option>
                <option value="gbif_collections">GBIF GRSciColl Collections</option>
                <option value="gbif_institutions">GBIF GRSciColl Institutions</option>
                <option value="openlibrary_subjects">Open Library Academic Subjects</option>
                <option value="openfda_drug_ndc">openFDA Drug NDC Directory</option>
                <option value="openfda_device_recalls">openFDA Device Enforcement</option>
                <option value="openfda_drug_events">openFDA Drug Adverse Events (FAERS)</option>
                <option value="openfda_animal_events">openFDA Animal &amp; Veterinary Events</option>
                <option value="openfda_device_pma">openFDA Device PMA Approvals</option>
                <option value="openfda_food_event">openFDA Food Adverse Events (CAERS)</option>
                <option value="openfda_device_udi">openFDA Device UDI (GUDID)</option>
                <option value="openfda_cosmetic_event">openFDA Cosmetic Adverse Events</option>
                <option value="nasa_neo">NASA Near-Earth Objects (NeoWs)</option>
                <option value="usgs_earthquakes">USGS Earthquake Catalog</option>
                <option value="worldbank_indicators">World Bank Open Data Indicators</option>
                <option value="ebi_merops">EMBL-EBI MEROPS Peptidases</option>
                <option value="ebi_uniref100">EMBL-EBI UniRef100 Protein Clusters</option>
                <option value="ebi_chembl_assay">EMBL-EBI ChEMBL Bioassays</option>
                <option value="nobel_prizes">Nobel Prize Awards</option>
                <option value="worldbank_countries">World Bank Countries &amp; Economies</option>
                <option value="gbif_occurrences">GBIF Biodiversity Occurrences</option>
                <option value="nasa_donki_cme">NASA DONKI Coronal Mass Ejections</option>
                <option value="nasa_donki_gst">NASA DONKI Geomagnetic Storms</option>
                <option value="openfda_drugsfda">openFDA Drugs@FDA Approvals</option>
                <option value="openfda_device_reg">openFDA Device Registrations</option>
                <option value="ebi_sra_study">EMBL-EBI SRA Sequencing Studies</option>
                <option value="ebi_rhea">EMBL-EBI Rhea Biochemical Reactions</option>
                <option value="ebi_uniref90">EMBL-EBI UniRef90 Protein Clusters</option>
                <option value="ebi_uniref50">EMBL-EBI UniRef50 Protein Clusters</option>
                <option value="ebi_chembl_target">EMBL-EBI ChEMBL Drug Targets</option>
                <option value="nlm_icd10">NLM ICD-10-CM Diagnoses</option>
                <option value="nlm_conditions">NLM Medical Conditions</option>
                <option value="nlm_rxterms">NLM RxTerms Medications</option>
                <option value="nlm_genes">NLM NCBI Genes</option>
                <option value="nlm_hpo">NLM Human Phenotype Ontology (HPO)</option>
                <option value="nlm_loinc">NLM LOINC Clinical Tests</option>
                <option value="nasa_donki_flr">NASA DONKI Solar Flares</option>
                <option value="nasa_donki_sep">NASA DONKI Solar Energetic Particles</option>
                <option value="nasa_donki_ips">NASA DONKI Interplanetary Shocks</option>
                <option value="noaa_swpc_alerts">NOAA SWPC Space Weather Alerts</option>
                <option value="noaa_solar_cycle">NOAA Solar Cycle Indices</option>
                <option value="ebi_alphafold">AlphaFold Protein Structures (EMBL-EBI)</option>
                <option value="openlibrary_books">Open Library Books</option>
                <option value="nasa_exoplanets">NASA Exoplanet Archive</option>
                <option value="nasa_eonet">NASA EONET Natural Events</option>
                <option value="openfda_drug_shortages">openFDA Drug Shortages</option>
                <option value="noaa_kp_index">NOAA Planetary K-index (Kp)</option>
                <option value="rxnav_drugs">NIH RxNav / RxNorm Drugs</option>
                <option value="nlm_icd11">WHO ICD-11 Codes (NLM)</option>
                <option value="nlm_snps">NCBI dbSNP Variants (NLM)</option>
                <option value="nlm_diseases">NLM Genetic Disease Names</option>
                <option value="nlm_icd9dx">NLM ICD-9-CM Diagnoses</option>
                <option value="nlm_icd9sg">NLM ICD-9-CM Procedures</option>
                <option value="nlm_ucum">NLM UCUM Scientific Units</option>
                <option value="datacite_clients">DataCite Repositories & Clients</option>
                <option value="wb_sources">World Bank Data Sources</option>
                <option value="wb_topics">World Bank Research Topics</option>
                <option value="nih_rxclass">NIH RxClass Drug Classifications</option>
                <option value="nlm_cosmic">COSMIC Cancer Mutations (NLM)</option>
                <option value="nlm_refseqs">NCBI RefSeq Transcripts (NLM)</option>
                <option value="nlm_hcpcs">NLM HCPCS Medical Codes</option>
                <option value="nlm_procedures">NLM Clinical Procedures</option>
                <option value="nlm_cyto">NLM Cytogenetic Locations</option>
                <option value="openfda_tobacco_problem">openFDA Tobacco Problem Reports</option>
                <option value="noaa_goes_xray">NOAA GOES Solar X-ray Flux</option>
                <option value="nasa_donki_hss">NASA DONKI High-Speed Streams</option>
                <option value="noaa_goes_protons">NOAA GOES Integral Protons Flux</option>
                <option value="gdc_projects">NCI GDC Cancer Projects</option>
                <option value="cbioportal_studies">cBioPortal Cancer Genomics Studies</option>
                <option value="jpl_cad">NASA JPL Close-Approach Data</option>
                <option value="jpl_fireball">NASA JPL Fireball &amp; Bolide Data</option>
                <option value="jpl_sentry">NASA JPL Sentry Impact Risk</option>
                <option value="ll2_launches">Spaceflight Launch Library 2</option>
                <option value="vam_objects">V&amp;A Museum Collections</option>
                <option value="openfda_dev_recall">openFDA Medical Device Recalls</option>
                <option value="openfda_nsde">openFDA NDC SPL Data Elements</option>
                <option value="openfda_historical">openFDA Historical Documents</option>
                <option value="noaa_goes_flares">NOAA GOES Solar X-ray Flares</option>
                <option value="nasa_donki_wsa">NASA DONKI WSA-Enlil Simulations</option>
                <option value="nasa_donki_notif">NASA DONKI Space Weather Notifications</option>
                <option value="openfda_device_event">openFDA Device Adverse Events (MAUDE)</option>
                <option value="gdc_genes">NCI GDC Cancer Genes</option>
                <option value="cbioportal_cancertypes">cBioPortal Cancer Types</option>
                <option value="nlm_npi_org">NLM NPI Healthcare Organizations</option>
                <option value="nlm_npi_idv">NLM NPI Healthcare Providers</option>
                <option value="wb_regions">World Bank Regions</option>
                <option value="wb_income">World Bank Income Levels</option>
                <option value="noaa_goes_mag">NOAA GOES Magnetometers</option>
                <option value="noaa_goes_electrons">NOAA GOES Integral Electrons Flux</option>
                <option value="noaa_swpc_kp1m">NOAA SWPC Planetary K-index (1-Min)</option>
                <option value="gdc_cases">NCI GDC Cancer Cases</option>
                <option value="gdc_files">NCI GDC Genomic Files</option>
                <option value="cbioportal_gene_panels">cBioPortal Gene Panels</option>
                <option value="datacite_prefixes">DataCite DOI Prefixes</option>
                <option value="crossref_types">Crossref Publication Types</option>
                <option value="gbif_networks">GBIF Biodiversity Networks</option>
                <option value="gbif_nodes">GBIF Country & Regional Nodes</option>
                <option value="obis_institutes">OBIS Marine Research Institutes</option>
                <option value="obis_nodes">OBIS Regional Nodes (UNESCO/IOC)</option>
                <option value="noaa_swpc_dst">NOAA SWPC Kyoto Dst Index</option>
                <option value="noaa_swpc_f107">NOAA SWPC Solar F10.7 cm Flux</option>
                <option value="noaa_swpc_sunspots">NOAA SWPC Sunspot Cycle History</option>
                <option value="spaceflight_news_articles">Spaceflight News Science Articles</option>
                <option value="spaceflight_news_reports">Spaceflight News Mission Reports</option>
                <option value="spaceflight_news_blogs">Spaceflight News Research Blogs</option>
                <option value="reactome_top_pathways">Reactome Human Top Pathways</option>
                <option value="reactome_species">Reactome Model Species</option>
                <option value="ensembl_species">Ensembl Genome Species</option>
                <option value="gdc_annotations">NCI GDC Genomic Annotations</option>
                <option value="cbioportal_genes">cBioPortal Oncology Genes</option>
                <option value="obis_countries">OBIS Marine Biodiversity Countries</option>
                <option value="obis_areas">OBIS Marine Biodiversity Areas</option>
                <option value="noaa_swpc_regions">NOAA SWPC Active Solar Regions</option>
                <option value="noaa_swpc_kp_forecast">NOAA SWPC Planetary K-index Forecast</option>
                <option value="nasa_osd">NASA Open Science Data Repository (OSDR)</option>
                <option value="ibge_pesquisas">IBGE Pesquisas Oficiais (Brasil)</option>
                <option value="ibge_noticias">Agência IBGE de Notícias & Estudos</option>
                <option value="bdmep_stations">INMET Estações Meteorológicas (Brasil)</option>
                <option value="noaa_swpc_scales">NOAA SWPC Space Weather Scales (R/S/G)</option>
                <option value="nasa_donki_rbe">NASA DONKI Radiation Belt Enhancements</option>
                <option value="nasa_donki_mpc">NASA DONKI Magnetopause Crossings</option>
                <option value="noaa_swpc_predicted_sc">NOAA SWPC Predicted Solar Cycle</option>
                <option value="ensembl_compara">Ensembl Compara Species Trees</option>
                <option value="wb_lending">World Bank Lending Types</option>
                <option value="open_meteo_geo">Open-Meteo Scientific Geocoding</option>
                <option value="gbif_installations">GBIF Hosting Installations</option>
                <option value="ibge_metadados">IBGE Agregados & Séries Estatísticas</option>
                <option value="ibge_paises">IBGE Países & Indicadores</option>
                <option value="ibge_estados">IBGE Estados do Brasil (UFs)</option>
                <option value="camara_proposicoes">Câmara dos Deputados — Proposições</option>
                <option value="camara_eventos">Câmara dos Deputados — Eventos & Audiências</option>
                <option value="bcb_sgs_selic">Banco Central (SGS) — Taxa Selic Diária</option>
                <option value="bcb_sgs_ipca">Banco Central (SGS) — Inflação IPCA Mensal</option>
                <option value="bcb_sgs_pib">Banco Central (SGS) — PIB Mensal Estimado</option>
                <option value="bcb_sgs_cambio">Banco Central (SGS) — Câmbio USD/BRL (PTAX)</option>
                <option value="fiocruz_dengue">Fiocruz InfoDengue — Alertas Epidemiológicos</option>
                <option value="ebi_ols_ontologies">EMBL-EBI OLS4 Ontologies Directory</option>
                <option value="usgs_m45_week">USGS Earthquakes M4.5+ (Últimos 7 dias)</option>
                <option value="usgs_significant_month">USGS Significant Earthquakes (30 Dias)</option>
                <option value="usgs_all_day">USGS Earthquakes All Magnitudes (24h)</option>
                <option value="noaa_swpc_solar_prob">NOAA SWPC Solar Flare Probabilities</option>
                <option value="inmet_estacoes_m">INMET Estações Convencionais (Brasil)</option>
                <option value="clinicaltrials_fields">ClinicalTrials.gov Schema & Fields</option>
                <option value="ibge_mesorregioes">IBGE Mesorregiões do Brasil</option>
                <option value="ibge_municipios">IBGE Municípios do Brasil (5.571)</option>
                <option value="camara_orgaos">Câmara dos Deputados — Comissões & Órgãos</option>
                <option value="camara_frentes">Câmara dos Deputados — Frentes Parlamentares</option>
                <option value="bcb_sgs_cdi">Banco Central (SGS) — Taxa CDI Diária</option>
                <option value="bcb_sgs_igpm">Banco Central (SGS) — Índice IGP-M Mensal</option>
                <option value="fiocruz_chikungunya">Fiocruz InfoDengue — Alertas Chikungunya</option>
                <option value="dicionario_aberto">Dicionário Aberto (PT) — Definições & Etimologia</option>
                <option value="dicionario_aberto_prefix">Dicionário Aberto (PT) — Busca por Prefixo</option>
                <option value="dicionario_aberto_infix">Dicionário Aberto (PT) — Busca por Termo Interno</option>
                <option value="dicionario_pt_free">Free Dictionary API (Português — Pronúncia & Sentidos)</option>
                <option value="medlineplus_cid10">MedlinePlus Connect (NLM) — Doenças por CID-10</option>
                <option value="medlineplus_cid10_es">MedlinePlus Connect (ES) — Doenças por CID-10</option>
                <option value="mydisease_info">MyDisease.info — Enciclopédia de Doenças & CID</option>
                <option value="open_targets_diseases">Open Targets Platform — Doenças & Alvos</option>
                <option value="ols4_doid">Human Disease Ontology (DOID / EMBL-EBI)</option>
                <option value="ols4_mondo">Mondo Disease Ontology (Monarch / EMBL-EBI)</option>
                <option value="ols4_ordo">Orphanet Rare Disease Ontology (ORDO / EMBL-EBI)</option>
                <option value="orphadata_cid">Orphadata — Doenças Raras & Referências CID</option>
                <option value="opencitations_index">OpenCitations Index v2 — Citações por DOI</option>
                <option value="dicionario_aberto_suffix">Dicionário Aberto (PT) — Busca por Sufixo</option>
                <option value="freedict_en">Free Dictionary API (Inglês Acadêmico)</option>
                <option value="freedict_es">Free Dictionary API (Espanhol Acadêmico)</option>
                <option value="datamuse_lexicon">Datamuse — Léxico & Termos Relacionados</option>
                <option value="mygene_info">MyGene.info — Anotação Integrada de Genes</option>
                <option value="open_targets_targets">Open Targets Platform — Genes & Alvos</option>
                <option value="open_targets_drugs">Open Targets Platform — Fármacos & Moléculas</option>
                <option value="ols4_ncit">NCI Thesaurus Oncology Ontology (NCIT)</option>
                <option value="ols4_hp">Human Phenotype Ontology (HPO)</option>
                <option value="ols4_so">Sequence Ontology (SO)</option>
                <option value="disease_sh_countries">Disease.sh — Vigilância Global COVID-19 por País</option>
                <option value="brasilapi_isbn">BrasilAPI / CBL — Livros por ISBN</option>
                <option value="openlibrary_isbn">Open Library — Livros por ISBN</option>
                <option value="crossref_isbn">Crossref Works — Livros & Capítulos por ISBN</option>
                <option value="hathitrust_isbn">HathiTrust — Acervo Bibliográfico por ISBN</option>
                <option value="inventaire_isbn">Inventaire — Livros & Edições por ISBN</option>
                <option value="openbd_isbn">OpenBD (ONIX) — Livros por ISBN</option>
                <option value="loc_books_isbn">Library of Congress — Livros por ISBN</option>
                <option value="crossref_issn">Crossref Journals — Periódicos por ISSN</option>
                <option value="crossref_issn_works">Crossref Works — Artigos por ISSN</option>
                <option value="doaj_issn">DOAJ — Periódicos Abertos por ISSN</option>
                <option value="doaj_articles_issn">DOAJ — Artigos por ISSN</option>
                <option value="hathitrust_issn">HathiTrust — Periódicos & Séries por ISSN</option>
                <option value="nlm_catalog_issn">NLM Catalog (NCBI) — Periódicos por ISSN</option>
                <option value="europepmc_issn">Europe PMC — Artigos por ISSN</option>
                <option value="openaire_graph_v2">OpenAIRE Graph v2 — Produtos de Pesquisa</option>
                <option value="joss_papers">JOSS — Artigos de Software Científico</option>
                <option value="scipost_pubs">SciPost — Publicações Diamond OA</option>
                <option value="hal_theses">HAL Science Ouverte — Teses</option>
                <option value="hal_comm">HAL Science Ouverte — Conferências</option>
                <option value="hal_report">HAL Science Ouverte — Relatórios Técnicos</option>
                <option value="epmc_preprints">Europe PMC — Preprints (bioRxiv / medRxiv)</option>
                <option value="epmc_reviews">Europe PMC — Artigos de Revisão</option>
                <option value="epmc_clinical">Europe PMC — Ensaios Clínicos</option>
                <option value="opencitations_refs">OpenCitations v2 — Referências por DOI</option>
                <option value="opencitations_meta">OpenCitations Meta v1 — Metadados por DOI</option>
                <option value="orcid_public">ORCID Public API — Pesquisadores</option>
                <option value="datacite_dissertations">DataCite Commons — Teses & Dissertações</option>
                <option value="datacite_conference">DataCite Commons — Artigos de Conferência</option>
                <option value="zenodo_software">Zenodo — Software Científico</option>
                <option value="zenodo_presentations">Zenodo — Apresentações Científicas</option>
                <option value="zenodo_posters">Zenodo — Pôsteres Científicos</option>
                <option value="zenodo_datasets">Zenodo — Datasets Abertos</option>
                <option value="hal_hdr">HAL Science Ouverte — Teses HDR</option>
                <option value="hal_book">HAL Science Ouverte — Livros Acadêmicos</option>
                <option value="hal_chapter">HAL Science Ouverte — Capítulos de Livros</option>
                <option value="hal_preprint">HAL Science Ouverte — Preprints</option>
                <option value="epmc_meta">Europe PMC — Meta-Análises</option>
                <option value="epmc_systematic">Europe PMC — Revisões Sistemáticas</option>
                <option value="epmc_cases">Europe PMC — Relatos de Caso Clínico</option>
                <option value="epmc_haspdf">Europe PMC — Acesso Aberto com PDF</option>
                <option value="epmc_openaccess">Europe PMC — Artigos Open Access</option>
                <option value="cordis_projects">CORDIS / UE — Projetos Científicos</option>
                <option value="cordis_results">CORDIS / UE — Resultados & Entregáveis</option>
                <option value="loc_subjects">Library of Congress — Assuntos (LCSH)</option>
                <option value="loc_names">Library of Congress — Autoridades (LCNAF)</option>
                <option value="viaf_authorities">VIAF — Arquivo Virtual de Autoridades</option>
                <option value="openaire_datasets">OpenAIRE Graph v2 — Datasets Científicos</option>
                <option value="openaire_software">OpenAIRE Graph v2 — Software Científico</option>
                <option value="openaire_other">OpenAIRE Graph v2 — Outros Produtos</option>
                <option value="hal_software">HAL Science Ouverte — Software Científico</option>
                <option value="hal_poster">HAL Science Ouverte — Pôsteres Científicos</option>
                <option value="hal_lecture">HAL Science Ouverte — Aulas & Cursos</option>
                <option value="hal_mem">HAL Science Ouverte — Dissertações & Memórias</option>
                <option value="hal_patent">HAL Science Ouverte — Patentes</option>
                <option value="zenodo_images">Zenodo — Figuras & Imagens Científicas</option>
                <option value="zenodo_videos">Zenodo — Vídeos & Palestras</option>
                <option value="zenodo_lessons">Zenodo — Materiais Didáticos & Lições</option>
                <option value="zenodo_workflow">Zenodo — Fluxos de Trabalho Científicos</option>
                <option value="epmc_rct">Europe PMC — Ensaios Randomizados (RCT)</option>
                <option value="epmc_guideline">Europe PMC — Diretrizes Clínicas</option>
                <option value="epmc_comparative">Europe PMC — Estudos Comparativos</option>
                <option value="epmc_multicenter">Europe PMC — Estudos Multicêntricos</option>
                <option value="epmc_observational">Europe PMC — Estudos Observacionais</option>
                <option value="epmc_validation">Europe PMC — Estudos de Validação</option>
                <option value="openaire_oa_pubs">OpenAIRE Graph v2 — Publicações Open Access</option>
                <option value="zenodo_article">Zenodo — Artigos Científicos</option>
                <option value="zenodo_preprint">Zenodo — Preprints Científicos</option>
                <option value="zenodo_report">Zenodo — Relatórios Técnicos</option>
                <option value="zenodo_confpaper">Zenodo — Artigos de Conferência</option>
                <option value="zenodo_workingpaper">Zenodo — Working Papers</option>
                <option value="hal_art">HAL Science Ouverte — Artigos de Periódicos</option>
                <option value="hal_proceedings">HAL Science Ouverte — Anais de Conferência</option>
                <option value="hal_issue">HAL Science Ouverte — Números Especiais</option>
                <option value="hal_blog">HAL Science Ouverte — Blogs Científicos</option>
                <option value="hal_img">HAL Science Ouverte — Imagens Científicas</option>
                <option value="hal_map">HAL Science Ouverte — Mapas Cartográficos</option>
                <option value="hal_video">HAL Science Ouverte — Vídeos Científicos</option>
                <option value="hal_son">HAL Science Ouverte — Registros em Áudio</option>
                <option value="epmc_editorial">Europe PMC — Editoriais Científicos</option>
                <option value="epmc_letter">Europe PMC — Cartas Científicas</option>
                <option value="epmc_evaluation">Europe PMC — Estudos de Avaliação</option>
                <option value="epmc_pragmatic">Europe PMC — Ensaios Clínicos Pragmáticos</option>
                <option value="epmc_phase1">Europe PMC — Ensaios Clínicos Fase I</option>
                <option value="epmc_phase2">Europe PMC — Ensaios Clínicos Fase II</option>
                <option value="epmc_phase3">Europe PMC — Ensaios Clínicos Fase III</option>
                <option value="epmc_historical">Europe PMC — Artigos Históricos</option>
                <option value="epmc_techreport">Europe PMC — Relatórios Técnicos</option>
                <option value="epmc_consensus">Europe PMC — Conferências de Consenso</option>
                <option value="idref_sudoc">IdRef / ABES — Autoridades Acadêmicas (França)</option>
                <option value="data_gouv_fr">data.gouv.fr — Datasets Científicos & Públicos</option>
                <option value="uk_data_gov">data.gov.uk — Dados Abertos (Reino Unido)</option>
                <option value="ca_open_gov">Open Government Canada — Dados Científicos</option>
                <option value="zenodo_datamanagementplan">Zenodo — Planos de Gestão de Dados (DMP)</option>
                <option value="zenodo_proposal">Zenodo — Propostas de Pesquisa</option>
                <option value="zenodo_softwaredoc">Zenodo — Documentação de Software</option>
                <option value="zenodo_taxonomictreatment">Zenodo — Tratamentos Taxonômicos</option>
                <option value="zenodo_book_section">Zenodo — Capítulos de Livro</option>
                <option value="zenodo_deliverable">Zenodo — Entregáveis de Projeto</option>
                <option value="zenodo_annotation">Zenodo — Coleções de Anotações</option>
                <option value="zenodo_diagram">Zenodo — Diagramas Científicos</option>
                <option value="zenodo_photo">Zenodo — Fotografias Científicas</option>
                <option value="zenodo_plot">Zenodo — Gráficos & Plots</option>
                <option value="zenodo_other">Zenodo — Outros Recursos Científicos</option>
                <option value="hal_notice">HAL Science Ouverte — Registros Bibliográficos</option>
                <option value="hal_other">HAL Science Ouverte — Outras Publicações</option>
                <option value="hal_trad">HAL Science Ouverte — Traduções Acadêmicas</option>
                <option value="epmc_comment">Europe PMC — Comentários Científicos</option>
                <option value="epmc_erratum">Europe PMC — Erratas Publicadas</option>
                <option value="epmc_phase4">Europe PMC — Ensaios Clínicos Fase IV</option>
                <option value="epmc_controlled_trial">Europe PMC — Ensaios Clínicos Controlados</option>
                <option value="epmc_biography">Europe PMC — Biografias Científicas</option>
                <option value="epmc_retracted">Europe PMC — Publicações Retratadas</option>
                <option value="epmc_meta_oa">Europe PMC — Meta-Análises Open Access</option>
                <option value="epmc_twin_study">Europe PMC — Estudos com Gêmeos</option>
                <option value="epmc_equivalence_trial">Europe PMC — Ensaios de Equivalência</option>
                <option value="epmc_clinical_study">Europe PMC — Estudos Clínicos</option>
                <option value="epmc_dataset">Europe PMC — Conjuntos de Dados</option>
                <option value="epmc_systematic_oa">Europe PMC — Revisões Sistemáticas OA</option>
                <option value="epmc_case_oa">Europe PMC — Relatos de Caso Open Access</option>
                <option value="hf_datasets">Hugging Face — Datasets Científicos &amp; IA</option>
                <option value="hf_models">Hugging Face — Modelos Científicos &amp; Biomédicos</option>
                <option value="hf_spaces">Hugging Face — Spaces &amp; Demos Científicas</option>
                <option value="openml_datasets">OpenML — Datasets de Machine Learning</option>
                <option value="openml_tasks">OpenML — Tarefas &amp; Benchmarks ML</option>
                <option value="openml_flows">OpenML — Algoritmos &amp; Pipelines (Flows)</option>
                <option value="github_sci_repos">GitHub — Repositórios de Computação Científica</option>
                <option value="crates_sci">crates.io — Bibliotecas Científicas Rust</option>
                <option value="openaire_oa_datasets">OpenAIRE Graph v2 — Datasets Open Access</option>
                <option value="openaire_oa_software">OpenAIRE Graph v2 — Software Open Access</option>
                <option value="plos_biology">PLOS Biology</option>
                <option value="plos_medicine">PLOS Medicine</option>
                <option value="plos_genetics">PLOS Genetics</option>
                <option value="plos_pathogens">PLOS Pathogens</option>
                <option value="plos_compbiol">PLOS Computational Biology</option>
                <option value="plos_ntd">PLOS Neglected Tropical Diseases</option>
                <option value="plos_one_oa">PLOS ONE (Acesso Aberto)</option>
                <option value="plos_research_articles">PLOS — Artigos de Pesquisa</option>
                <option value="plos_reviews">PLOS — Artigos de Revisão</option>
                <option value="epmc_clinical_conf">Europe PMC — Conferências Clínicas</option>
                <option value="epmc_guideline_oa">Europe PMC — Diretrizes Clínicas OA</option>
                <option value="epmc_rct_oa">Europe PMC — Ensaios Randomizados OA</option>
                <option value="epmc_review_oa">Europe PMC — Revisões Open Access</option>
                <option value="epmc_clinical_oa">Europe PMC — Ensaios Clínicos OA</option>
                <option value="epmc_nonus_funded">Europe PMC — Financiamento Internacional</option>
                <option value="epmc_nih_funded">Europe PMC — Financiamento NIH Extramural</option>
                <option value="epmc_news">Europe PMC — Notícias Científicas</option>
                <option value="epmc_lecture">Europe PMC — Aulas &amp; Palestras</option>
                <option value="epmc_intro_journal">Europe PMC — Artigos Introdutórios</option>
                <option value="fgv_sp_dspace">FGV Repositório Digital (SP)</option>
                <option value="usp_oasisbr">USP — Universidade de São Paulo</option>
                <option value="unicamp_oasisbr">Unicamp — Univ. Estadual de Campinas</option>
                <option value="unesp_oasisbr">UNESP — Produção &amp; Teses (SP)</option>
                <option value="pucsp_oasisbr">PUC-SP — Pontifícia Univ. Católica de SP</option>
                <option value="ufscar_oasisbr">UFSCar — Produção Científica (SP)</option>
                <option value="ipen_sp_oasisbr">IPEN/USP — Energia e Tecnologia Nuclear</option>
                <option value="ifsp_oasisbr">IFSP — Instituto Federal de São Paulo</option>
                <option value="unoeste_sp_oasisbr">UNOESTE — Univ. do Oeste Paulista</option>
                <option value="unitau_sp_oasisbr">UNITAU — Universidade de Taubaté</option>
                <option value="famerp_sp_oasisbr">FAMERP — Fac. de Medicina de SJRP</option>
                <option value="uniso_sp_oasisbr">UNISO — Universidade de Sorocaba</option>
                <option value="unifesp_epmc">UNIFESP — Univ. Federal de São Paulo</option>
                <option value="ufabc_epmc">UFABC — Univ. Federal do ABC</option>
                <option value="butantan_epmc">Instituto Butantan (SP)</option>
                <option value="einstein_sp_epmc">Hospital Israelita Albert Einstein (SP)</option>
                <option value="ita_sp_crossref">ITA — Inst. Tecnológico de Aeronáutica</option>
                <option value="inpe_sp_crossref">INPE — Pesquisas Espaciais (SP)</option>
                <option value="insper_sp_crossref">Insper — Ensino e Pesquisa (SP)</option>
                <option value="unip_sp_crossref">UNIP — Universidade Paulista</option>
                <option value="unifafibe_nwsp_oasisbr">UNIFAFIBE — Bebedouro (Noroeste SP)</option>
                <option value="faceres_nwsp_oasisbr">FACERES — Medicina SJRP (Noroeste SP)</option>
                <option value="fatec_nwsp_oasisbr">FATEC / CPS — Tecnologia SP (Noroeste)</option>
                <option value="hospital_amor_barretos_epmc">Hospital de Amor / Barretos (Noroeste SP)</option>
                <option value="unesp_ibilce_epmc">UNESP IBILCE — São José do Rio Preto</option>
                <option value="unesp_ilha_solteira_epmc">UNESP FEIS — Ilha Solteira (Noroeste SP)</option>
                <option value="facisb_barretos_epmc">FACISB — Ciências da Saúde de Barretos</option>
                <option value="unifipa_catanduva_epmc">UNIFIPA / FAMECA — Catanduva</option>
                <option value="unilago_sjrp_epmc">UNILAGO — Grandes Lagos (SJRP)</option>
                <option value="unesp_aracatuba_crossref">UNESP Araçatuba (FOA / FMVA)</option>
                <option value="unirp_sjrp_crossref">UNIRP — Rio Preto (Noroeste SP)</option>
                <option value="unifeb_barretos_crossref">UNIFEB — Barretos (Noroeste SP)</option>
                <option value="unisalesiano_aracatuba_crossref">UniSALESIANO — Araçatuba e Região</option>
                <option value="unitoledo_aracatuba_crossref">UniToledo — Araçatuba (Noroeste SP)</option>
                <option value="univ_brasil_fernandopolis_crossref">Universidade Brasil — Fernandópolis</option>
                <option value="unijales_nwsp_crossref">Polo Acadêmico de Jales (Noroeste SP)</option>
                <option value="catanduva_nwsp_crossref">Polo Acadêmico de Catanduva</option>
                <option value="birigui_nwsp_crossref">Polo Acadêmico de Birigui</option>
                <option value="uniara_nwsp_oasisbr">UNIARA — Universidade de Araraquara</option>
                <option value="unesp_jaboticabal_epmc">UNESP FCAV — Jaboticabal</option>
                <option value="funfarme_hb_sjrp_epmc">Hospital de Base / FUNFARME (SJRP)</option>
                <option value="santa_casa_sjrp_epmc">Santa Casa de São José do Rio Preto</option>
                <option value="santa_casa_barretos_epmc">Santa Casa de Barretos (Noroeste SP)</option>
                <option value="adolfo_lutz_sjrp_epmc">Instituto Adolfo Lutz — SJRP</option>
                <option value="apta_nwsp_epmc">APTA — Polo Regional Noroeste Paulista</option>
                <option value="unorp_sjrp_epmc">UNORP — Norte Paulista (SJRP)</option>
                <option value="unifunec_sfs_crossref">UNIFUNEC — Santa Fé do Sul</option>
                <option value="funepe_penapolis_crossref">FUNEPE — Penápolis</option>
                <option value="andradina_fea_crossref">Polo Acadêmico de Andradina (FEA / UNESP)</option>
                <option value="taquaritinga_fatec_crossref">FATEC / ITQ — Taquaritinga</option>
                <option value="ifsp_barretos_crossref">IFSP — Câmpus Barretos</option>
                <option value="ifsp_votuporanga_crossref">IFSP — Câmpus Votuporanga</option>
                <option value="fatec_aracatuba_crossref">FATEC Araçatuba</option>
                <option value="fatec_jales_crossref">FATEC Jales</option>
                <option value="fatec_rio_preto_epmc">FATEC São José do Rio Preto</option>
                <option value="santa_casa_votuporanga_epmc">Santa Casa de Votuporanga</option>
                <option value="santa_casa_catanduva_epmc">Santa Casa de Catanduva</option>
                <option value="beneficencia_port_sjrp_epmc">Beneficência Portuguesa de SJRP</option>
                <option value="unesp_araraquara_epmc">UNESP Araraquara (FOAr/FCF/IQ/FCLAr)</option>
                <option value="imes_catanduva_crossref">IMES Catanduva</option>
                <option value="fatec_catanduva_crossref">FATEC Catanduva</option>
                <option value="fatec_bebedouro_crossref">FATEC Bebedouro</option>
                <option value="fatec_jaboticabal_crossref">FATEC Jaboticabal</option>
                <option value="fatec_matao_crossref">FATEC Matão</option>
                <option value="ifsp_catanduva_crossref">IFSP — Câmpus Catanduva</option>
                <option value="ifsp_birigui_crossref">IFSP — Câmpus Birigui</option>
                <option value="apta_colina_crossref">APTA Colina — Polo Regional</option>
                <option value="apta_pindorama_crossref">APTA Pindorama — Polo Regional</option>
                <option value="fafram_ituverava_crossref">FAFRAM — Ituverava</option>
                <option value="bebedouro_polo_crossref">Polo Acadêmico de Bebedouro</option>
                <option value="unesp_bauru_epmc">UNESP Bauru (FEB / FC / FAAC)</option>
                <option value="unesp_prudente_epmc">UNESP Presidente Prudente (FCT)</option>
                <option value="unaerp_rp_epmc">UNAERP — Ribeirão Preto</option>
                <option value="unesp_assis_epmc">UNESP Assis (FCL)</option>
                <option value="lauro_souza_lima_epmc">Instituto Lauro de Souza Lima (Bauru)</option>
                <option value="famema_marilia_epmc">FAMEMA — Medicina de Marília</option>
                <option value="unesp_dracena_epmc">UNESP Dracena (FCAT)</option>
                <option value="unesp_marilia_epmc">UNESP Marília (FFC)</option>
                <option value="unesp_franca_epmc">UNESP Franca (FCHS)</option>
                <option value="unicep_sao_carlos_epmc">UNICEP — São Carlos</option>
                <option value="unifai_adamantina_epmc">UNIFAI — Adamantina</option>
                <option value="fema_assis_epmc">FEMA — Assis</option>
                <option value="fatec_lins_crossref">FATEC Lins</option>
                <option value="fatec_bauru_crossref">FATEC Bauru</option>
                <option value="fatec_marilia_crossref">FATEC Marília</option>
                <option value="fatec_sertaozinho_crossref">FATEC Sertãozinho</option>
                <option value="ifsp_araraquara_crossref">IFSP — Câmpus Araraquara</option>
                <option value="ifsp_matao_crossref">IFSP — Câmpus Matão</option>
                <option value="fib_bauru_crossref">FIB — Faculdades Integradas de Bauru</option>
                <option value="moura_lacerda_rp_crossref">Moura Lacerda — Ribeirão Preto</option>
                <option value="unesp_botucatu_epmc">UNESP Botucatu (FMB/FMVZ/FCA/IBB)</option>
                <option value="usp_fob_bauru_epmc">USP FOB — Odontologia de Bauru</option>
                <option value="unesp_rio_claro_epmc">UNESP Rio Claro (IB/IGCE)</option>
                <option value="usp_ffclrp_rp_epmc">USP FFCLRP — Ribeirão Preto</option>
                <option value="usp_fcfrp_rp_epmc">USP FCFRP — Farmácia de Ribeirão Preto</option>
                <option value="usp_fmrp_rp_epmc">USP FMRP — Medicina de Ribeirão Preto</option>
                <option value="usp_hrac_bauru_epmc">USP HRAC — Centrinho de Bauru</option>
                <option value="unisagrado_bauru_epmc">UNISAGRADO — Bauru</option>
                <option value="unifio_ourinhos_epmc">UNIFIO — Ourinhos</option>
                <option value="usp_ifsc_sao_carlos_epmc">USP IFSC — Física de São Carlos</option>
                <option value="usp_forp_rp_epmc">USP FORP — Odontologia de Ribeirão Preto</option>
                <option value="usp_iqsc_sao_carlos_epmc">USP IQSC — Química de São Carlos</option>
                <option value="unesp_rosana_epmc">UNESP Rosana</option>
                <option value="unifacef_franca_epmc">Uni-FACEF — Franca</option>
                <option value="fatec_garca_crossref">FATEC Garça</option>
                <option value="fatec_adamantina_crossref">FATEC Adamantina</option>
                <option value="fatec_jahu_crossref">FATEC Jahu</option>
                <option value="ifsp_sertaozinho_crossref">IFSP — Câmpus Sertãozinho</option>
                <option value="faccat_tupa_crossref">FACCAT — Tupã</option>
                <option value="univem_marilia_crossref">UNIVEM — Marília</option>
                <option value="unifev_votuporanga_epmc">UNIFEV — Votuporanga</option>
                <option value="santa_casa_jales_epmc">Santa Casa de Jales</option>
                <option value="unimar_marilia_epmc">UNIMAR — Marília</option>
                <option value="unifran_franca_epmc">UNIFRAN — Franca</option>
                <option value="barao_maua_rp_epmc">Barão de Mauá — Ribeirão Preto</option>
                <option value="hospital_amaral_carvalho_epmc">Hospital Amaral Carvalho — Jaú</option>
                <option value="santa_casa_araraquara_epmc">Santa Casa de Araraquara</option>
                <option value="santa_casa_bauru_epmc">Santa Casa de Bauru</option>
                <option value="he_bauru_epmc">Hospital Estadual de Bauru</option>
                <option value="santa_casa_marilia_epmc">Santa Casa de Marília</option>
                <option value="santa_casa_rp_epmc">Santa Casa de Ribeirão Preto</option>
                <option value="hcrp_usp_epmc">HC-FMRP-USP — Ribeirão Preto</option>
                <option value="unesp_ourinhos_epmc">UNESP — Ourinhos</option>
                <option value="unip_araraquara_epmc">UNIP — Araraquara</option>
                <option value="fatec_barretos_crossref">FATEC Barretos</option>
                <option value="fatec_araraquara_crossref">FATEC Araraquara</option>
                <option value="ifsp_ilha_solteira_crossref">IFSP — Câmpus Ilha Solteira</option>
                <option value="ifsp_epitacio_crossref">IFSP — Câmpus Presidente Epitácio</option>
                <option value="ifsp_botucatu_crossref">IFSP — Câmpus Botucatu</option>
                <option value="unesp_tupa_crossref">UNESP — Câmpus de Tupã</option>
                <option value="usp_eerp_rp_epmc">USP EERP — Ribeirão Preto</option>
                <option value="usp_fearp_rp_epmc">USP FEA-RP — Ribeirão Preto</option>
                <option value="hemocentro_rp_epmc">Hemocentro de Ribeirão Preto</option>
                <option value="usp_eesc_sao_carlos_epmc">USP EESC — São Carlos</option>
                <option value="embrapa_pec_sudeste_epmc">Embrapa Pecuária Sudeste</option>
                <option value="santa_casa_franca_epmc">Santa Casa de Franca</option>
                <option value="anhanguera_rp_epmc">Anhanguera — Ribeirão Preto</option>
                <option value="estacio_rp_epmc">Estácio — Ribeirão Preto</option>
                <option value="hc_botucatu_epmc">HC-FMB-UNESP — Botucatu</option>
                <option value="hc_marilia_epmc">HC-FAMEMA — Marília</option>
                <option value="hb_bauru_epmc">Hospital de Base de Bauru</option>
                <option value="famesp_botucatu_epmc">FAMESP — Botucatu</option>
                <option value="unesp_sorocaba_epmc">UNESP — Sorocaba</option>
                <option value="unesp_sjc_epmc">UNESP — São José dos Campos</option>
                <option value="unesp_registro_epmc">UNESP — Registro</option>
                <option value="unesp_itapeva_epmc">UNESP — Itapeva</option>
                <option value="unesp_guaratingueta_epmc">UNESP — Guaratinguetá</option>
                <option value="unifeob_sjbg_epmc">UNIFEOB — São João da Boa Vista</option>
                <option value="ifsp_piracicaba_crossref">IFSP — Câmpus Piracicaba</option>
                <option value="ifsp_registro_crossref">IFSP — Câmpus Registro</option>
                <option value="ha_barretos_irc_epmc">CPOM Barretos — Oncologia Molecular</option>
                <option value="unesp_feis_epmc">UNESP FEIS — Ilha Solteira</option>
                <option value="unesp_fcav_epmc">UNESP FCAV — Jaboticabal</option>
                <option value="unesp_fcl_araraquara_epmc">UNESP FCLAr — Araraquara</option>
                <option value="unesp_bauru_fc_epmc">UNESP FC — Ciências de Bauru</option>
                <option value="unesp_fmvz_botucatu_epmc">UNESP FMVZ — Botucatu</option>
                <option value="unesp_ibb_botucatu_epmc">UNESP IBB — Botucatu</option>
                <option value="unesp_fca_botucatu_epmc">UNESP FCA — Botucatu</option>
                <option value="unesp_fct_epmc">UNESP FCT — Presidente Prudente</option>
                <option value="fatec_botucatu_epmc">FATEC Botucatu</option>
                <option value="usp_esalq_piracicaba_epmc">USP ESALQ — Piracicaba</option>
                <option value="usp_cena_piracicaba_epmc">USP CENA — Piracicaba</option>
                <option value="fop_unicamp_epmc">UNICAMP FOP — Piracicaba</option>
                <option value="puccamp_epmc">PUC-Campinas</option>
                <option value="unimep_piracicaba_epmc">UNIMEP — Piracicaba</option>
                <option value="slmandic_campinas_epmc">São Leopoldo Mandic — Campinas</option>
                <option value="ital_campinas_epmc">ITAL — Campinas</option>
                <option value="embrapa_meio_amb_epmc">Embrapa Meio Ambiente</option>
                <option value="usf_oasisbr">USF — Universidade São Francisco</option>
                <option value="unisantos_oasisbr">UNISANTOS — Santos</option>
                <option value="unesp_fcfar_epmc">UNESP FCFAr — Farmácia Araraquara</option>
                <option value="unesp_foar_epmc">UNESP FOAr — Odontologia Araraquara</option>
                <option value="unesp_iq_araraquara_epmc">UNESP IQ — Química Araraquara</option>
                <option value="unesp_araraquara_bio_epmc">UNESP Araraquara — Bioquímica</option>
                <option value="unesp_fmb_botucatu_epmc">UNESP FMB — Medicina Botucatu</option>
                <option value="unesp_feb_bauru_epmc">UNESP FEB — Engenharia Bauru</option>
                <option value="unesp_fcl_assis_epmc">UNESP FCL — Assis</option>
                <option value="unesp_ib_rc_epmc">UNESP IB — Rio Claro</option>
                <option value="unesp_igce_rc_epmc">UNESP IGCE — Rio Claro</option>
                <option value="famerp_epmc">FAMERP — SJRP (Europe PMC)</option>
                <option value="faceres_epmc">FACERES — SJRP (Europe PMC)</option>
                <option value="unirp_epmc">UNIRP — SJRP (Europe PMC)</option>
                <option value="unifeb_epmc">UNIFEB — Barretos (Europe PMC)</option>
                <option value="uniara_epmc">UNIARA — Araraquara (Europe PMC)</option>
                <option value="unifafibe_beb_epmc">UNIFAFIBE — Bebedouro (Europe PMC)</option>
                <option value="centro_onco_rp_epmc">InORP / Oncologia Ribeirão Preto</option>
                <option value="cnpem_campinas_epmc">CNPEM — Campinas</option>
                <option value="iac_campinas_epmc">IAC — Campinas</option>
                <option value="fmj_jundiai_epmc">FMJ — Jundiaí</option>
                <option value="ifsp_campinas_epmc">IFSP — Câmpus Campinas</option>
                <option value="hr_prudente_epmc">HRPP — Presidente Prudente</option>
                <option value="unip_bauru_epmc">UNIP — Câmpus Bauru</option>
                <option value="unip_campinas_epmc">UNIP — Câmpus Campinas</option>
                <option value="unip_sorocaba_epmc">UNIP — Câmpus Sorocaba</option>
                <option value="imes_catanduva_epmc">IMES — Catanduva</option>
                <option value="beneficencia_rp_epmc">Beneficência Portuguesa — Ribeirão Preto</option>
                <option value="unesp_foa_aracatuba_epmc">UNESP FOA — Odontologia Araçatuba</option>
                <option value="unesp_fmva_aracatuba_epmc">UNESP FMVA — Veterinária Araçatuba</option>
                <option value="unesp_fc_bauru_ef_epmc">UNESP FC — Educação Física Bauru</option>
                <option value="unesp_marilia_ffc_epmc">UNESP FFC — Marília</option>
                <option value="unesp_ict_sjc_epmc">UNESP ICT — Odontologia SJC</option>
                <option value="unesp_icts_sorocaba_epmc">UNESP ICTS — Sorocaba</option>
                <option value="unimed_piracicaba_epmc">Hospital Unimed Piracicaba</option>
                <option value="fatec_jaboticabal_epmc">FATEC Jaboticabal</option>
                <option value="ufscar_sorocaba_epmc">UFSCar — Câmpus Sorocaba</option>
                <option value="ufscar_araras_epmc">UFSCar — Câmpus Araras</option>
                <option value="hemocentro_unicamp_epmc">Hemocentro UNICAMP</option>
                <option value="hc_unicamp_epmc">HC UNICAMP</option>
                <option value="huc_puc_campinas_epmc">Hospital PUC-Campinas</option>
                <option value="unasp_sp_epmc">UNASP — São Paulo</option>
                <option value="feis_oasisbr">UNESP Ilha Solteira — OASISBR</option>
                <option value="feis_crossref">UNESP Ilha Solteira — FEIS (Crossref)</option>
                <option value="feis_fitossanidade_epmc">UNESP Ilha Solteira — Fitossanidade</option>
                <option value="feis_fitotecnia_epmc">UNESP Ilha Solteira — Fitotecnia</option>
                <option value="feis_zootecnia_epmc">UNESP Ilha Solteira — Zootecnia</option>
                <option value="feis_biologia_epmc">UNESP Ilha Solteira — Biologia</option>
                <option value="feis_eng_civil_epmc">UNESP Ilha Solteira — Eng. Civil</option>
                <option value="feis_eng_eletrica_epmc">UNESP Ilha Solteira — Eng. Elétrica</option>
                <option value="feis_eng_mecanica_epmc">UNESP Ilha Solteira — Eng. Mecânica</option>
                <option value="feis_fisica_quimica_epmc">UNESP Ilha Solteira — Física e Química</option>
                <option value="feis_matematica_epmc">UNESP Ilha Solteira — Matemática</option>
                <option value="feis_solos_epmc">UNESP Ilha Solteira — Solos</option>
                <option value="feis_quimica_epmc">UNESP Ilha Solteira — Química</option>
                <option value="feis_agro_epmc">UNESP Ilha Solteira — Agronomia</option>
                <option value="feis_energia_epmc">UNESP Ilha Solteira — Energia e Bioenergia</option>
                <option value="feis_ambiente_epmc">UNESP Ilha Solteira — Ciências Ambientais</option>
                <option value="feis_alimentos_epmc">UNESP Ilha Solteira — Alimentos</option>
                <option value="feis_ecologia_epmc">UNESP Ilha Solteira — Ecologia</option>
                <option value="feis_biotecnologia_epmc">UNESP Ilha Solteira — Biotecnologia</option>
                <option value="feis_eng_agricola_epmc">UNESP Ilha Solteira — Eng. Agrícola</option>
                <option value="unifunec_rfc_oai">UNIFUNEC — Científica Multidisciplinar</option>
                <option value="unifunec_rfce_oai">UNIFUNEC — Ciências da Saúde e Biológicas</option>
                <option value="unifunec_forum_oai">UNIFUNEC — Fórum de Iniciação Científica</option>
                <option value="unifunec_sempex_oai">UNIFUNEC — Anais SEMPEX (Direito)</option>
                <option value="unifunec_educ_oai">FUNEC — Revista Científica Educação</option>
                <option value="unifunec_rfco_oai">FUNEC — Revista Científica Odontologia</option>
                <option value="unifunec_rfcn_oai">FUNEC — Revista Científica Nutrição</option>
                <option value="unifunec_asae_oai">UNIFUNEC — Anais de Enfermagem</option>
                <option value="unifunec_ajof_oai">UNIFUNEC — Anais de Odontologia</option>
                <option value="unifunec_asp_oai">UNIFUNEC — Anais de Psicologia</option>
                <option value="unifunec_openalex">UNIFUNEC — Produção Geral (OpenAlex)</option>
                <option value="unifunec_saude_openalex">UNIFUNEC — Ciências da Saúde (OpenAlex)</option>
                <option value="unifunec_sociais_openalex">UNIFUNEC — Sociais e Humanas (OpenAlex)</option>
                <option value="unifunec_vida_openalex">UNIFUNEC — Ciências da Vida (OpenAlex)</option>
                <option value="unifunec_fisicas_openalex">UNIFUNEC — Exatas e Engenharias (OpenAlex)</option>
                <option value="unifunec_oasisbr">UNIFUNEC / FUNEC — OASISBR</option>
                <option value="unifunec_epmc">UNIFUNEC / FUNEC — Europe PMC</option>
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

      {/* TAB: REPO ERROR LOGS (ADMIN ONLY) */}
      {isAdmin && activeTab === 'error-logs' && (
        <RepoErrorLogsPanel onTotalChange={setErrorLogsCount} />
      )}

      {/* TAB: ALL REPORTED RESULTS UNIFIED (ADMINS & BUREAUCRATS) */}
      {(isAdmin || isBureaucrat) && activeTab === 'reported-results' && (
        <ReportedResultsPanel
          onReportsTotalChange={setUserReportsCount}
          onOpenUntrustedTab={() => setActiveTab('untrusted')}
          onOpenErrorReportsTab={() => setActiveTab('error-reports')}
        />
      )}

      {/* TAB: USER ERROR REPORTS (ADMINS & BUREAUCRATS ONLY) */}
      {(isAdmin || isBureaucrat) && activeTab === 'error-reports' && (
        <UserErrorReportsPanel onTotalChange={setUserReportsCount} />
      )}

      {/* TAB: SATISFACTION SURVEYS (MODERATION, BUREAUCRATS & ADMINS) */}
      {activeTab === 'surveys' && (
        <SatisfactionSurveysPanel onTotalChange={setSurveysCount} />
      )}

      {/* TAB: UNTRUSTED ARTICLES (ADMINS EDIT, BUREAUCRATS VIEW) */}
      {(isAdmin || isBureaucrat) && activeTab === 'untrusted' && <UntrustedArticlesPanel />}

      {/* TAB 4: WAD.08 UPDATE CYCLE CHANGELOG (WAD.08.6S.01) */}
      {isAdmin && activeTab === 'changelog' && (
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
