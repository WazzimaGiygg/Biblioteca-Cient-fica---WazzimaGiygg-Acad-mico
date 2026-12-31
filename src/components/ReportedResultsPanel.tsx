import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import {
  fetchAdminErrorReports,
  updateErrorReportStatus,
} from '../services/userErrorReportService';
import {
  ERROR_REPORT_CATEGORY_LABELS,
  ERROR_REPORT_STATUS_LABELS,
  type ErrorReportStatus,
  type UserErrorReportEntry,
} from '../types/errorReport';
import type { UntrustedArticleRecord } from '../types/extensions';
import { formatExternalUrl } from '../utils/linkUtils';
import { useToast } from './ToastContainer';

type ReportedKindFilter = 'all' | 'untrusted' | 'search-article' | 'other-report';

interface UnifiedReportedItem {
  key: string;
  kind: 'untrusted' | 'error-report';
  isSearchOrArticleReport: boolean;
  timestamp: string;
  sortTs: number;
  title: string;
  reasonOrDescription: string;
  sourceLabel?: string;
  searchQuery?: string;
  url?: string;
  doi?: string;
  year?: string;
  authors?: string[];
  status?: ErrorReportStatus;
  categoryLabel: string;
  originLabel: string;
  identified?: boolean;
  reporterLabel?: string;
  errorMessage?: string;
  untrustedRecord?: UntrustedArticleRecord;
  errorReport?: UserErrorReportEntry;
}

function formatDatePtBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function getStatusBadgeClass(status: ErrorReportStatus): string {
  if (status === 'open') return 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300';
  if (status === 'investigating') {
    return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
  }
  if (status === 'resolved') {
    return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300';
  }
  return 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
}

interface ReportedResultsPanelProps {
  onReportsTotalChange?: (total: number) => void;
  onOpenUntrustedTab?: () => void;
  onOpenErrorReportsTab?: () => void;
}

export function ReportedResultsPanel({
  onReportsTotalChange,
  onOpenUntrustedTab,
  onOpenErrorReportsTab,
}: ReportedResultsPanelProps) {
  const { user, isAdmin, isBureaucrat } = useAuth();
  const { untrustedArticles } = useExtensions();
  const { showToast } = useToast();
  const canAccess = Boolean(user && (isAdmin || isBureaucrat));

  const [reports, setReports] = useState<UserErrorReportEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [storageSource, setStorageSource] = useState<'server' | 'firestore' | 'merged'>('server');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [kindFilter, setKindFilter] = useState<ReportedKindFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'' | ErrorReportStatus>('' );
  const [searchText, setSearchText] = useState('');

  const loadReports = useCallback(async () => {
    if (!canAccess) return;
    setLoading(true);
    setErrorMsg(null);
    setPermissionNotice(null);
    try {
      const data = await fetchAdminErrorReports({ limit: 5000 });
      setReports(data.reports);
      setStorageSource(data.storageSource);
      setPermissionNotice(data.permissionNotice || null);
      onReportsTotalChange?.(data.summary.total);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao carregar todos os resultados reportados.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, onReportsTotalChange]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const unifiedItems = useMemo<UnifiedReportedItem[]>(() => {
    const out: UnifiedReportedItem[] = [];

    for (const rec of untrustedArticles) {
      const parsed = Date.parse(rec.flaggedAt);
      out.push({
        key: `untrusted:${rec.id}`,
        kind: 'untrusted',
        isSearchOrArticleReport: true,
        timestamp: rec.flaggedAt,
        sortTs: Number.isFinite(parsed) ? parsed : 0,
        title: rec.title,
        reasonOrDescription: rec.reason,
        sourceLabel: rec.sourceRepo,
        url: rec.originalUrl,
        doi: rec.doi,
        year: rec.year,
        authors: rec.authors,
        categoryLabel: 'Artigo Não Confiável',
        originLabel: 'Sinalização Editorial',
        identified: Boolean(rec.flaggedByEmail),
        reporterLabel: rec.flaggedByEmail || undefined,
        untrustedRecord: rec,
      });
    }

    for (const entry of reports) {
      const parsed = Date.parse(entry.timestamp);
      const isSearchOrArticle =
        entry.category === 'search' ||
        entry.category === 'reader' ||
        entry.category === 'import' ||
        Boolean(entry.searchQuery) ||
        Boolean(entry.searchSource);
      const title =
        entry.searchQuery
          ? `Busca: "${entry.searchQuery}"`
          : entry.errorContext
            ? entry.errorContext
            : `${ERROR_REPORT_CATEGORY_LABELS[entry.category]}`;

      const reporterParts = entry.identified
        ? [entry.reporterName, entry.reporterEmail].filter(Boolean).join(' · ')
        : '';

      out.push({
        key: `report:${entry.storageSource || 'server'}:${entry.id}`,
        kind: 'error-report',
        isSearchOrArticleReport: isSearchOrArticle,
        timestamp: entry.timestamp,
        sortTs: Number.isFinite(parsed) ? parsed : 0,
        title,
        reasonOrDescription: entry.description,
        sourceLabel: entry.searchSource,
        searchQuery: entry.searchQuery,
        url: entry.pageUrl,
        status: entry.status,
        categoryLabel: ERROR_REPORT_CATEGORY_LABELS[entry.category],
        originLabel: entry.storageSource === 'firestore' ? 'Firestore (Nuvem)' : 'Servidor',
        identified: entry.identified,
        reporterLabel: reporterParts || undefined,
        errorMessage: entry.errorMessage,
        errorReport: entry,
      });
    }

    out.sort((a, b) => b.sortTs - a.sortTs);
    return out;
  }, [untrustedArticles, reports]);

  const counts = useMemo(() => {
    let untrusted = 0;
    let searchOrArticle = 0;
    let otherReports = 0;
    let openOrAnalyzing = 0;

    for (const item of unifiedItems) {
      if (item.kind === 'untrusted') {
        untrusted += 1;
      } else if (item.isSearchOrArticleReport) {
        searchOrArticle += 1;
      } else {
        otherReports += 1;
      }
      if (item.status === 'open' || item.status === 'investigating') {
        openOrAnalyzing += 1;
      }
    }

    return {
      total: unifiedItems.length,
      untrusted,
      searchOrArticle,
      otherReports,
      openOrAnalyzing,
    };
  }, [unifiedItems]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return unifiedItems.filter((item) => {
      if (kindFilter === 'untrusted' && item.kind !== 'untrusted') return false;
      if (
        kindFilter === 'search-article' &&
        (item.kind !== 'error-report' || !item.isSearchOrArticleReport)
      ) {
        return false;
      }
      if (
        kindFilter === 'other-report' &&
        (item.kind !== 'error-report' || item.isSearchOrArticleReport)
      ) {
        return false;
      }
      if (statusFilter) {
        if (item.kind === 'untrusted') return false;
        if (item.status !== statusFilter) return false;
      }
      if (q) {
        const hay = [
          item.title,
          item.reasonOrDescription,
          item.sourceLabel || '',
          item.searchQuery || '',
          item.url || '',
          item.doi || '',
          (item.authors || []).join(' '),
          item.categoryLabel,
          item.originLabel,
          item.errorMessage || '',
          item.reporterLabel || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedItems, kindFilter, statusFilter, searchText]);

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

  const handleExportCsv = () => {
    const headers = [
      'Tipo',
      'Categoria',
      'Status',
      'Data/Hora',
      'Título / Contexto',
      'Motivo / Descrição',
      'Fonte',
      'Busca',
      'DOI',
      'URL',
      'Origem',
      'Identificado',
      'Responsável / Autor do Reporte',
    ];
    const rows = filteredItems.map((item) => [
      item.kind === 'untrusted' ? 'Sinalização Não Confiável' : 'Reporte de Erro',
      item.categoryLabel,
      item.status ? ERROR_REPORT_STATUS_LABELS[item.status] : 'Ativo (visível com alerta)',
      item.timestamp,
      item.title,
      item.reasonOrDescription,
      item.sourceLabel || '',
      item.searchQuery || '',
      item.doi || '',
      item.url || '',
      item.originLabel,
      item.identified ? 'Sim' : 'Não',
      item.reporterLabel || '',
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `todos-resultados-reportados-${new Date().toISOString().slice(0, 10)}.csv`;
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
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>Todos os Resultados Reportados</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Visão unificada de artigos sinalizados como não confiáveis e de todos os reportes
                enviados pelo portal (servidor + nuvem Firestore), restrita a administradores e
                burocratas.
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
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Visibility Guarantee Notice */}
        <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
          <Eye className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <div className="space-y-0.5">
            <strong className="font-bold">
              Resultados reportados continuam aparecendo normalmente nas pesquisas
            </strong>
            <p className="text-emerald-800/90 dark:text-emerald-200/90 leading-relaxed">
              Nenhum artigo ou resultado reportado é ocultado ou removido das buscas. Artigos
              sinalizados como não confiáveis exibem apenas um alerta visual informativo aos
              leitores.
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Total unificado</span>
            <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
              {counts.total}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Fonte:{' '}
              {storageSource === 'merged'
                ? 'Servidor + Firestore'
                : storageSource === 'firestore'
                  ? 'Firestore (Nuvem)'
                  : 'Servidor'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30">
            <span className="text-rose-700 dark:text-rose-300 block">Não confiáveis</span>
            <span className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5 block">
              {counts.untrusted}
            </span>
            {onOpenUntrustedTab ? (
              <button
                type="button"
                onClick={onOpenUntrustedTab}
                className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
              >
                Gerenciar sinalizações
              </button>
            ) : (
              <span className="text-[11px] text-rose-600/80 dark:text-rose-400/80">
                Visíveis com alerta
              </span>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30">
            <span className="text-sky-700 dark:text-sky-300 block">Busca / Artigos</span>
            <span className="text-xl font-bold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5 block">
              {counts.searchOrArticle}
            </span>
            {onOpenErrorReportsTab ? (
              <button
                type="button"
                onClick={onOpenErrorReportsTab}
                className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                Abrir aba de reportes
              </button>
            ) : (
              <span className="text-[11px] text-sky-600/80 dark:text-sky-400/80">
                Reportes de usuários
              </span>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
            <span className="text-amber-700 dark:text-amber-300 block">Pendentes</span>
            <span className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5 block">
              {counts.openOrAnalyzing}
            </span>
            <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
              Outros reportes: {counts.otherReports}
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Todos (${counts.total})` },
                { id: 'untrusted', label: `Não Confiáveis (${counts.untrusted})` },
                {
                  id: 'search-article',
                  label: `Busca e Artigos (${counts.searchOrArticle})`,
                },
                { id: 'other-report', label: `Outros Reportes (${counts.otherReports})` },
              ] as { id: ReportedKindFilter; label: string }[]
            ).map((btn) => {
              const active = kindFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setKindFilter(btn.id)}
                  className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1a5f7a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Buscar por título, motivo, descrição, DOI, fonte, termo pesquisado..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1a5f7a]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | ErrorReportStatus)}
              aria-label="Filtrar por status do reporte"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1a5f7a]"
            >
              <option value="">Todos os status</option>
              <option value="open">Aberto</option>
              <option value="investigating">Em análise</option>
              <option value="resolved">Resolvido</option>
              <option value="dismissed">Descartado</option>
            </select>
          </div>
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
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Exibindo {filteredItems.length} de {unifiedItems.length} resultado(s) reportado(s)
          </div>

          {!loading && filteredItems.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {unifiedItems.length === 0
                  ? 'Nenhum resultado ou erro reportado até o momento.'
                  : 'Nenhum registro corresponde aos filtros atuais.'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Todos os artigos sinalizados e reportes enviados pelos leitores aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredItems.map((item) => {
                const isUntrusted = item.kind === 'untrusted';
                const isBusy = item.errorReport ? busyId === item.errorReport.id : false;

                return (
                  <article
                    key={item.key}
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      isUntrusted
                        ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isUntrusted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300">
                            <ShieldAlert className="w-3 h-3" />
                            <span>{item.categoryLabel}</span>
                          </span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300">
                              <Bug className="w-3 h-3" />
                              <span>{item.categoryLabel}</span>
                            </span>
                            {item.status && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getStatusBadgeClass(item.status)}`}
                              >
                                {ERROR_REPORT_STATUS_LABELS[item.status]}
                              </span>
                            )}
                          </>
                        )}

                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {item.originLabel}
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                          <Eye className="w-3 h-3" />
                          <span>Visível na busca</span>
                        </span>

                        {!isUntrusted &&
                          (item.identified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300">
                              <UserCheck className="w-3 h-3" />
                              <span>Identificado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              <UserX className="w-3 h-3" />
                              <span>Anônimo</span>
                            </span>
                          ))}
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>{formatDatePtBr(item.timestamp)}</span>
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                        {item.title}
                      </p>
                      {item.authors && item.authors.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.authors.join('; ')}
                        </p>
                      )}
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                        {isUntrusted ? <strong>Motivo: </strong> : null}
                        {item.reasonOrDescription}
                      </p>
                    </div>

                    {item.errorMessage && (
                      <div className="p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 text-xs font-mono text-amber-900 dark:text-amber-200 break-words">
                        {item.errorMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                      {item.sourceLabel && (
                        <span>
                          Fonte: <span className="font-mono">{item.sourceLabel}</span>
                        </span>
                      )}
                      {item.year && (
                        <span className="tabular-nums">Ano: {item.year}</span>
                      )}
                      {item.doi && (
                        <span className="font-mono break-all">DOI: {item.doi}</span>
                      )}
                      {item.searchQuery && (
                        <span>
                          Termo: <span className="font-mono">&ldquo;{item.searchQuery}&rdquo;</span>
                        </span>
                      )}
                      {item.reporterLabel && (
                        <span>
                          {isUntrusted ? 'Sinalizado por:' : 'Enviado por:'}{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {item.reporterLabel}
                          </strong>
                        </span>
                      )}
                      {item.url && /^https?:\/\//i.test(item.url) && (
                        <a
                          href={formatExternalUrl(item.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Abrir link</span>
                        </a>
                      )}
                      {item.url && item.url.startsWith('/') && (
                        <span className="font-mono truncate max-w-[260px]" title={item.url}>
                          Página: {item.url}
                        </span>
                      )}
                    </div>

                    {item.errorReport && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.errorReport.status !== 'investigating' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusChange(item.errorReport!, 'investigating')
                            }
                            className="px-2.5 min-h-[30px] rounded-lg border border-amber-300 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-50 cursor-pointer"
                          >
                            Em análise
                          </button>
                        )}
                        {item.errorReport.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(item.errorReport!, 'resolved')}
                            className="px-2.5 min-h-[30px] rounded-lg border border-emerald-300 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 cursor-pointer"
                          >
                            Marcar resolvido
                          </button>
                        )}
                        {item.errorReport.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(item.errorReport!, 'dismissed')}
                            className="px-2.5 min-h-[30px] rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Descartar
                          </button>
                        )}
                        {item.errorReport.status !== 'open' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(item.errorReport!, 'open')}
                            className="px-2.5 min-h-[30px] rounded-lg border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                          >
                            Reabrir
                          </button>
                        )}
                      </div>
                    )}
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
