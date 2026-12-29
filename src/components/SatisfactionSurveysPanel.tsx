import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Star,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildSatisfactionCsv,
  clearAllSatisfactionSurveys,
  computeSatisfactionSummary,
  deleteSatisfactionSurvey,
  fetchModerationSatisfactionSurveys,
} from '../services/satisfactionSurveyService';
import type {
  FoundResultsOption,
  SatisfactionSurveyEntry,
  SatisfactionSurveySummary,
} from '../types/satisfaction';
import { useToast } from './ToastContainer';

function formatSurveyDate(iso: string): string {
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

function getFoundLabel(val?: FoundResultsOption): string | null {
  if (val === 'yes') return 'Encontrou';
  if (val === 'partial') return 'Parcialmente';
  if (val === 'no') return 'Não encontrou';
  return null;
}

function getFoundClass(val?: FoundResultsOption): string {
  if (val === 'yes') return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300';
  if (val === 'partial') return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
  if (val === 'no') return 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300';
  return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
}

function getSpeedLabel(val?: 'fast' | 'normal' | 'slow'): string | null {
  if (val === 'fast') return 'Rápida';
  if (val === 'normal') return 'Normal';
  if (val === 'slow') return 'Lenta';
  return null;
}

interface SatisfactionSurveysPanelProps {
  onTotalChange?: (total: number) => void;
}

export function SatisfactionSurveysPanel({ onTotalChange }: SatisfactionSurveysPanelProps) {
  const { user, isAdmin, isBureaucrat, canViewModerationPanel } = useAuth();
  const { showToast } = useToast();

  const [surveys, setSurveys] = useState<SatisfactionSurveyEntry[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [summary, setSummary] = useState<SatisfactionSurveySummary>(() => computeSatisfactionSummary([]));
  const [storageSource, setStorageSource] = useState<'server' | 'firestore'>('server');
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [ratingFilter, setRatingFilter] = useState<'' | '1' | '2' | '3' | '4' | '5'>('');
  const [foundFilter, setFoundFilter] = useState<'' | FoundResultsOption>('');
  const [idFilter, setIdFilter] = useState<'' | 'identified' | 'anonymous'>('');

  const canBulkClear = isAdmin || isBureaucrat;

  const loadSurveys = useCallback(async () => {
    if (!user || !canViewModerationPanel) return;
    setLoading(true);
    setErrorMsg(null);
    setPermissionNotice(null);
    try {
      const data = await fetchModerationSatisfactionSurveys({
        rating: ratingFilter || undefined,
        foundResults: foundFilter || undefined,
        identification: idFilter || undefined,
        q: searchInput.trim() || undefined,
        limit: 250,
      });
      setSurveys(data.surveys);
      setTotalFiltered(data.totalCount);
      setSummary(data.summary);
      setStorageSource(data.storageSource);
      setPermissionNotice(data.permissionNotice || null);
      onTotalChange?.(data.summary.total);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao carregar pesquisas de satisfação.',
      );
    } finally {
      setLoading(false);
    }
  }, [user, canViewModerationPanel, ratingFilter, foundFilter, idFilter, searchInput, onTotalChange]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSurveys();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadSurveys]);

  if (!user || !canViewModerationPanel) return null;

  const handleDeleteOne = async (entry: SatisfactionSurveyEntry) => {
    setDeletingId(entry.id);
    try {
      await deleteSatisfactionSurvey(entry.id, entry.storageSource || storageSource);
      showToast('Avaliação removida.', 'success');
      await loadSurveys();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao remover avaliação.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      const removed = await clearAllSatisfactionSurveys();
      setConfirmClearOpen(false);
      showToast(`${removed} avaliação(ões) removida(s).`, 'success');
      await loadSurveys();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao limpar avaliações.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildSatisfactionCsv(surveys);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesquisas-satisfacao-${new Date().toISOString().slice(0, 10)}.csv`;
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
      surveys,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesquisas-satisfacao-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const foundAnsweredTotal = summary.foundYesCount + summary.foundPartialCount + summary.foundNoCount;
  const foundYesPct = foundAnsweredTotal > 0 ? Math.round((summary.foundYesCount / foundAnsweredTotal) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquareHeart className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
              <span>Pesquisas de Satisfação Pós-Busca</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Área restrita: respostas gravadas e visíveis exclusivamente para a moderação e burocratas.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSurveys()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={surveys.length === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={surveys.length === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
            {canBulkClear && summary.total > 0 && (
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

        {/* Confirm Clear All Banner */}
        {confirmClearOpen && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-red-900 dark:text-red-200 font-medium">
              Deseja excluir permanentemente todas as {summary.total} avaliação(ões)? Esta ação não pode ser desfeita.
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
            <span className="text-slate-500 dark:text-slate-400 block">Total de respostas</span>
            <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
              {summary.total}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.anonymousCount} anônimas · {summary.identifiedCount} identificadas
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Nota média</span>
            <span className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums mt-0.5 flex items-center gap-1.5">
              <span>{summary.total > 0 ? summary.averageRating.toFixed(2).replace('.', ',') : '—'}</span>
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Últimas 24h: {summary.last24hCount} resposta(s)
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Satisfação (4–5★)</span>
            <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5 block">
              {summary.total > 0 ? `${summary.satisfactionRate}%` : '—'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.ratingDistribution['4'] + summary.ratingDistribution['5']} avaliação(ões) positivas
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="text-slate-500 dark:text-slate-400 block">Encontraram o que buscavam</span>
            <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
              {foundAnsweredTotal > 0 ? `${foundYesPct}%` : '—'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.foundYesCount} sim · {summary.foundPartialCount} parcial · {summary.foundNoCount} não
            </span>
          </div>
        </div>

        {/* Rating distribution + Top sources */}
        {summary.total > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                Distribuição de notas
              </h3>
              {(['5', '4', '3', '2', '1'] as const).map((starKey) => {
                const count = summary.ratingDistribution[starKey];
                const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
                return (
                  <div key={starKey} className="flex items-center gap-2.5 text-xs">
                    <span className="w-9 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 tabular-nums">
                      <span>{starKey}</span>
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          Number(starKey) >= 4
                            ? 'bg-emerald-500'
                            : Number(starKey) === 3
                              ? 'bg-amber-400'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-16 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                Fontes mais avaliadas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {summary.topSources.map((src) => (
                  <div
                    key={src.source}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-mono text-slate-700 dark:text-slate-200 truncate">
                      {src.source}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {src.count} · {src.avgRating.toFixed(1)}★
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar termo, comentário, nome..."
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
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value as '' | '1' | '2' | '3' | '4' | '5')}
            className="px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          >
            <option value="">Todas as notas</option>
            <option value="5">5 estrelas</option>
            <option value="4">4 estrelas</option>
            <option value="3">3 estrelas</option>
            <option value="2">2 estrelas</option>
            <option value="1">1 estrela</option>
          </select>

          <select
            value={foundFilter}
            onChange={(e) => setFoundFilter(e.target.value as '' | FoundResultsOption)}
            className="px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          >
            <option value="">Resultado encontrado: Todos</option>
            <option value="yes">Sim, encontrou</option>
            <option value="partial">Parcialmente</option>
            <option value="no">Não encontrou</option>
          </select>

          <select
            value={idFilter}
            onChange={(e) => setIdFilter(e.target.value as '' | 'identified' | 'anonymous')}
            className="px-3 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          >
            <option value="">Identificação: Todas</option>
            <option value="identified">Apenas identificadas</option>
            <option value="anonymous">Apenas anônimas</option>
          </select>
        </div>

        {/* Notices / Errors */}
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

        {/* Results list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Exibindo {surveys.length} de {totalFiltered} avaliação(ões) filtrada(s)
            </span>
          </div>

          {!loading && surveys.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Nenhuma avaliação de satisfação encontrada.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                As respostas enviadas pelos usuários após realizarem pesquisas aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {surveys.map((entry) => {
                const foundLabel = getFoundLabel(entry.foundResults);
                const speedLabel = getSpeedLabel(entry.speedRating);
                return (
                  <article
                    key={entry.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-0.5" aria-label={`Nota ${entry.rating} de 5`}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-4 h-4 ${
                                entry.rating >= star
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                          {entry.rating}/5
                        </span>
                        {foundLabel && (
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getFoundClass(entry.foundResults)}`}>
                            {foundLabel}
                          </span>
                        )}
                        {speedLabel && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300">
                            Velocidade: {speedLabel}
                          </span>
                        )}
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
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{formatSurveyDate(entry.timestamp)}</span>
                        </span>
                        <button
                          type="button"
                          disabled={deletingId === entry.id}
                          onClick={() => void handleDeleteOne(entry)}
                          aria-label="Excluir avaliação"
                          title="Excluir avaliação"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {entry.comment ? (
                      <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                        {entry.comment}
                      </p>
                    ) : (
                      <p className="text-xs italic text-slate-400">Sem comentário adicional.</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                      {entry.identified && (entry.respondentName || entry.respondentEmail) && (
                        <span>
                          Respondente:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {entry.respondentName || 'Não informado'}
                          </strong>
                          {entry.respondentEmail ? ` · ${entry.respondentEmail}` : ''}
                        </span>
                      )}
                      {entry.searchQuery && (
                        <span>
                          Busca:{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            &ldquo;{entry.searchQuery}&rdquo;
                          </span>
                        </span>
                      )}
                      <span>
                        Fonte: <span className="font-mono">{entry.searchSource}</span>
                      </span>
                      {entry.resultsCount !== undefined && (
                        <span className="tabular-nums">{entry.resultsCount} resultado(s)</span>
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
