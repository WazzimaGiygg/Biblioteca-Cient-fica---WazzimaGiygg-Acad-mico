import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  Trash2,
  Search,
  Download,
  Server,
  Globe,
  Clock,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  clearAllAdminRepoErrorLogs,
  deleteAdminRepoErrorLog,
  fetchAdminRepoErrorLogs,
  type RepoErrorLogEntry,
  type RepoErrorSummary,
} from '../services/repoErrorLogService';
import { useToast } from './ToastContainer';

function formatLogTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getStatusBadgeClass(statusCode?: number): string {
  if (!statusCode) {
    return 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';
  }
  if (statusCode >= 500) {
    return 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300';
  }
  if (statusCode === 429) {
    return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
  }
  if (statusCode >= 400) {
    return 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300';
  }
  return 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';
}

interface RepoErrorLogsPanelProps {
  onTotalChange?: (total: number) => void;
}

export function RepoErrorLogsPanel({ onTotalChange }: RepoErrorLogsPanelProps) {
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [logs, setLogs] = useState<RepoErrorLogEntry[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [summary, setSummary] = useState<RepoErrorSummary>({
    total: 0,
    serverCount: 0,
    clientCount: 0,
    last24hCount: 0,
    uniqueRepos: 0,
    topRepos: [],
  });

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [repoFilter, setRepoFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'' | 'server' | 'client'>('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadLogs = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminRepoErrorLogs({
        repoId: repoFilter || undefined,
        source: sourceFilter || undefined,
        statusCode: statusFilter || undefined,
        q: searchInput.trim() || undefined,
        limit: 200,
      });
      setLogs(data.logs);
      setTotalFiltered(data.totalCount);
      setSummary(data.summary);
      onTotalChange?.(data.summary.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar logs de erro.');
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin, repoFilter, sourceFilter, statusFilter, searchInput, onTotalChange]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  if (!user || !isAdmin) return null;

  const handleDeleteOne = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteAdminRepoErrorLog(id);
      showToast('Registro de erro removido.', 'success');
      await loadLogs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao remover registro.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      const removed = await clearAllAdminRepoErrorLogs();
      setConfirmClearOpen(false);
      showToast(`${removed} registro(s) de erro limpo(s).`, 'success');
      await loadLogs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao limpar logs de erro.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalStored: summary.total,
      filteredCount: totalFiltered,
      filters: {
        repoId: repoFilter || null,
        source: sourceFilter || null,
        statusCode: statusFilter || null,
        q: searchInput.trim() || null,
      },
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repo-error-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters = Boolean(repoFilter || sourceFilter || statusFilter || searchInput.trim());

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <span>Logs de Erros dos Repositórios</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Acesso restrito a administradores. Armazena até 500 falhas mais recentes de consultas (servidor e navegador).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-[#1a5f7a] text-[#1a5f7a] dark:text-[#61a5c2] text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar JSON</span>
          </button>
          {!confirmClearOpen ? (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              disabled={summary.total === 0 || clearingAll}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar Logs</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-2.5 py-1">
              <span className="text-[11px] font-semibold text-red-800 dark:text-red-300">
                Confirmar limpeza?
              </span>
              <button
                type="button"
                onClick={() => void handleClearAll()}
                disabled={clearingAll}
                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                {clearingAll ? 'Limpando...' : 'Sim'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Total Armazenado</span>
          <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.total} / 500
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Últimas 24h</span>
          <span
            className={`text-lg font-bold tabular-nums ${
              summary.last24hCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {summary.last24hCount}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Repositórios com Falha</span>
          <span className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
            {summary.uniqueRepos}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Origem (Servidor / Navegador)</span>
          <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.serverCount} / {summary.clientCount}
          </span>
        </div>
      </div>

      {/* Top failing repositories */}
      {summary.topRepos.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Repositórios com mais ocorrências (clique para filtrar)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {summary.topRepos.map((item) => {
              const selected = repoFilter.toLowerCase() === item.repoId.toLowerCase();
              return (
                <button
                  key={item.repoId}
                  type="button"
                  onClick={() => setRepoFilter(selected ? '' : item.repoId)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{item.repoId}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold tabular-nums text-[10px] ${
                      selected
                        ? 'bg-white/20 text-white'
                        : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por repositório, erro ou termo pesquisado..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div className="sm:col-span-3">
          <input
            type="text"
            value={repoFilter}
            onChange={(e) => setRepoFilter(e.target.value)}
            placeholder="ID do repositório (ex: arxiv)"
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
          />
        </div>
        <div className="sm:col-span-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as '' | 'server' | 'client')}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
          >
            <option value="">Todas origens</option>
            <option value="server">Servidor (/api/repos)</option>
            <option value="client">Navegador (direto)</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
          >
            <option value="">Todos status</option>
            <option value="502">HTTP 502</option>
            <option value="504">HTTP 504</option>
            <option value="500">HTTP 500</option>
            <option value="429">HTTP 429</option>
            <option value="403">HTTP 403</option>
            <option value="404">HTTP 404</option>
            <option value="400">HTTP 400</option>
          </select>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Exibindo <strong className="text-slate-800 dark:text-slate-200">{logs.length}</strong> de{' '}
            <strong className="text-slate-800 dark:text-slate-200">{totalFiltered}</strong> ocorrência(s) filtrada(s).
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setRepoFilter('');
              setSourceFilter('');
              setStatusFilter('');
            }}
            className="inline-flex items-center gap-1 text-[#1a5f7a] dark:text-[#61a5c2] font-semibold hover:underline cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Limpar filtros</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!errorMsg && !loading && logs.length === 0 && (
        <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Nenhum erro registrado{hasActiveFilters ? ' para os filtros selecionados' : ''}.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sempre que uma consulta a repositório falhar, o detalhe técnico aparecerá aqui automaticamente.
          </p>
        </div>
      )}

      {logs.length > 0 && (
        <div className="-mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Data / Hora</th>
                <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Repositório</th>
                <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Origem</th>
                <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Status</th>
                <th className="py-2.5 pr-3 font-bold">Erro &amp; Detalhes da Consulta</th>
                <th className="py-2.5 font-bold text-right whitespace-nowrap">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((entry) => (
                <tr key={entry.id} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                    <div className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{formatLogTimestamp(entry.timestamp)}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setRepoFilter(entry.repoId)}
                      className="font-mono font-bold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer block"
                    >
                      {entry.repoId}
                    </button>
                    {entry.repoLabel && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block max-w-[190px] truncate">
                        {entry.repoLabel}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[10px] ${
                        entry.source === 'server'
                          ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                          : 'bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300'
                      }`}
                    >
                      {entry.source === 'server' ? (
                        <Server className="w-3 h-3" />
                      ) : (
                        <Globe className="w-3 h-3" />
                      )}
                      <span>{entry.source === 'server' ? 'Servidor' : 'Navegador'}</span>
                    </span>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-mono font-bold text-[10px] ${getStatusBadgeClass(
                        entry.statusCode,
                      )}`}
                    >
                      {entry.statusCode ? `HTTP ${entry.statusCode}` : 'REDE'}
                    </span>
                  </td>
                  <td className="py-3 pr-3 min-w-[260px]">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {entry.errorMessage}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.queryText && (
                        <span>
                          Consulta:{' '}
                          <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {entry.queryText}
                          </code>
                        </span>
                      )}
                      {entry.page !== undefined && <span>Pág. {entry.page}</span>}
                      {entry.scope && <span>Escopo: {entry.scope}</span>}
                      {entry.durationMs !== undefined && (
                        <span className="tabular-nums">{entry.durationMs} ms</span>
                      )}
                      {entry.method && (
                        <span className="font-mono text-[10px] opacity-80">{entry.method}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleDeleteOne(entry.id)}
                      disabled={deletingId === entry.id}
                      title="Excluir registro de erro"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
