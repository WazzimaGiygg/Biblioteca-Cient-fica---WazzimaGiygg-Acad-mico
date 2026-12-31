import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildErrorReportsCsv,
  clearAllUserErrorReports,
  computeErrorReportSummary,
  deleteUserErrorReport,
  fetchAdminErrorReports,
  updateErrorReportStatus,
} from '../services/userErrorReportService';
import {
  ERROR_REPORT_CATEGORY_LABELS,
  ERROR_REPORT_STATUS_LABELS,
  type ErrorReportCategory,
  type ErrorReportStatus,
  type UserErrorReportEntry,
  type UserErrorReportSummary,
} from '../types/errorReport';
import { useToast } from './ToastContainer';

function formatReportDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusBadgeClass(status: ErrorReportStatus): string {
  if (status === 'open') return 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300';
  if (status === 'investigating') return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
  if (status === 'resolved') return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300';
  return 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
}

interface UserErrorReportsPanelProps {
  onTotalChange?: (total: number) => void;
}

export function UserErrorReportsPanel({ onTotalChange }: UserErrorReportsPanelProps) {
  const { user, isAdmin, isBureaucrat } = useAuth();
  const { showToast } = useToast();
  const canAccess = Boolean(user && (isAdmin || isBureaucrat));

  const [reports, setReports] = useState<UserErrorReportEntry[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [summary, setSummary] = useState<UserErrorReportSummary>(() =>
    computeErrorReportSummary([]),
  );
  const [storageSource, setStorageSource] = useState<'server' | 'firestore' | 'merged'>('server');
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | ErrorReportStatus>('');
  const [categoryFilter, setCategoryFilter] = useState<'' | ErrorReportCategory>('');

  const loadReports = useCallback(async () => {
    if (!canAccess) return;
    setLoading(true);
    setErrorMsg(null);
    setPermissionNotice(null);
    try {
      const data = await fetchAdminErrorReports({
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
        q: searchInput.trim() || undefined,
        limit: 5000,
      });
      setReports(data.reports);
      setTotalFiltered(data.totalCount);
      setSummary(data.summary);
      setStorageSource(data.storageSource);
      setPermissionNotice(data.permissionNotice || null);
      onTotalChange?.(data.summary.total);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao carregar reportes de erro.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, statusFilter, categoryFilter, searchInput, onTotalChange]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReports();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadReports]);

  if (!canAccess) return null;

  const handleStatusChange = async (entry: UserErrorReportEntry, nextStatus: ErrorReportStatus) => {
    setBusyId(entry.id);
    try {
      await updateErrorReportStatus(entry.id, nextStatus, entry.storageSource || 'server');
      showToast(`Status atualizado para "${ERROR_REPORT_STATUS_LABELS[nextStatus]}".`, 'success');
      await loadReports();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao atualizar status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOne = async (entry: UserErrorReportEntry) => {
    setBusyId(entry.id);
    try {
      await deleteUserErrorReport(entry.id, entry.storageSource || 'server');
      showToast('Reporte removido.', 'success');
      await loadReports();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao remover reporte.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      const removed = await clearAllUserErrorReports();
      setConfirmClearOpen(false);
      showToast(`${removed} reporte(s) removido(s).`, 'success');
      await loadReports();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao limpar reportes.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildErrorReportsCsv(reports);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reportes-de-erros-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalStored: summary.total,
      filteredCount: totalFiltered,
      summary,
      reports,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reportes-de-erros-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bug className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>Reportes de Erros dos Usuários</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Área restrita: reportes visíveis exclusivamente para administradores e burocratas.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={reports.length === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={reports.length === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
            {summary.total > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar tudo</span>
              </button>
            )}
          </div>
        </div>

        {confirmClearOpen && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-red-900 dark:text-red-200 font-medium">
              Deseja excluir permanentemente todos os {summary.total} reporte(s)? Esta ação não pode ser desfeita.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-3 min-h-[34px] rounded-lg border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => void handleClearAll()}
                className="px-3 min-h-[34px] rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {clearingAll ? 'Limpando...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Total de reportes</span>
            <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
              {summary.total}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Últimas 24h: {summary.last24hCount} ·{' '}
              {storageSource === 'merged'
                ? 'Servidor + Firestore'
                : storageSource === 'firestore'
                  ? 'Firestore'
                  : 'Servidor'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30">
            <span className="text-rose-700 dark:text-rose-300 block">Abertos</span>
            <span className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5 block">
              {summary.openCount}
            </span>
            <span className="text-[11px] text-rose-600/80 dark:text-rose-400/80">
              Aguardando triagem
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
            <span className="text-amber-700 dark:text-amber-300 block">Em análise</span>
            <span className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5 block">
              {summary.investigatingCount}
            </span>
            <span className="text-[11px] text-amber-600/80 dark:text-amber-400/80">
              Sendo verificados
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
            <span className="text-emerald-700 dark:text-emerald-300 block">Resolvidos</span>
            <span className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5 block">
              {summary.resolvedCount}
            </span>
            <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80">
              {summary.dismissedCount} descartado(s)
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar descrição, erro, protocolo..."
              className="w-full pl-8 pr-8 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | ErrorReportStatus)}
            className="px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          >
            <option value="">Todos os status</option>
            <option value="open">Aberto</option>
            <option value="investigating">Em análise</option>
            <option value="resolved">Resolvido</option>
            <option value="dismissed">Descartado</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as '' | ErrorReportCategory)}
            className="px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          >
            <option value="">Todas as categorias</option>
            {(Object.keys(ERROR_REPORT_CATEGORY_LABELS) as ErrorReportCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {ERROR_REPORT_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        {permissionNotice && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{permissionNotice}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Exibindo {reports.length} de {totalFiltered} reporte(s) filtrado(s)
          </div>

          {!loading && reports.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Nenhum reporte de erro encontrado.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Quando os usuários reportarem problemas pelo portal, os registros aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {reports.map((entry) => {
                const isBusy = busyId === entry.id;
                return (
                  <article
                    key={entry.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getStatusBadgeClass(entry.status)}`}
                        >
                          {ERROR_REPORT_STATUS_LABELS[entry.status]}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300">
                          {ERROR_REPORT_CATEGORY_LABELS[entry.category]}
                        </span>
                        {entry.identified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300">
                            <UserCheck className="w-3 h-3" />
                            <span>Identificado</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            <UserX className="w-3 h-3" />
                            <span>Anônimo</span>
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {entry.storageSource === 'firestore' ? 'Firestore' : 'Servidor'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{formatReportDate(entry.timestamp)}</span>
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteOne(entry)}
                          aria-label="Excluir reporte"
                          title="Excluir reporte"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {entry.description}
                    </p>

                    {entry.errorMessage && (
                      <div className="p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 text-xs font-mono text-amber-900 dark:text-amber-200 break-words">
                        {entry.errorContext ? `[${entry.errorContext}] ` : ''}
                        {entry.errorMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                      <span className="font-mono">{entry.id}</span>
                      {entry.identified && (entry.reporterName || entry.reporterEmail) && (
                        <span>
                          Enviado por:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {entry.reporterName || 'Não informado'}
                          </strong>
                          {entry.reporterEmail ? ` · ${entry.reporterEmail}` : ''}
                        </span>
                      )}
                      {entry.searchSource && (
                        <span>
                          Fonte: <span className="font-mono">{entry.searchSource}</span>
                        </span>
                      )}
                      {entry.searchQuery && (
                        <span>
                          Busca: <span className="font-mono">&ldquo;{entry.searchQuery}&rdquo;</span>
                        </span>
                      )}
                      {entry.pageUrl && (
                        <span className="truncate max-w-[260px]" title={entry.pageUrl}>
                          Página: <span className="font-mono">{entry.pageUrl}</span>
                        </span>
                      )}
                      {entry.resolvedBy && (
                        <span>
                          Tratado por: <strong>{entry.resolvedBy}</strong>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {entry.status !== 'investigating' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(entry, 'investigating')}
                          className="px-2.5 min-h-[30px] rounded-lg border border-amber-300 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-50 cursor-pointer"
                        >
                          Em análise
                        </button>
                      )}
                      {entry.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(entry, 'resolved')}
                          className="px-2.5 min-h-[30px] rounded-lg border border-emerald-300 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 cursor-pointer"
                        >
                          Marcar resolvido
                        </button>
                      )}
                      {entry.status !== 'dismissed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(entry, 'dismissed')}
                          className="px-2.5 min-h-[30px] rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          Descartar
                        </button>
                      )}
                      {entry.status !== 'open' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(entry, 'open')}
                          className="px-2.5 min-h-[30px] rounded-lg border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                        >
                          Reabrir
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
