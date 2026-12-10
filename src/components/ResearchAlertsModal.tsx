import { useState } from 'react';
import { BellPlus, CheckCircle2, RefreshCw, Search, Trash2, X } from 'lucide-react';
import type { Article, ResearchAlert } from '../types/academico';
import { checkAlertMatches } from '../services/scholarApiService';
import { createResearchAlert, saveResearchAlerts } from '../utils/scholarStorage';

interface ResearchAlertsModalProps {
  open: boolean;
  alerts: ResearchAlert[];
  localArticles: Article[];
  currentQuery: string;
  onUpdateAlerts: (alerts: ResearchAlert[]) => void;
  onRunAlertQuery: (alert: ResearchAlert) => void;
  onClose: () => void;
}

export function ResearchAlertsModal({
  open,
  alerts,
  localArticles,
  currentQuery,
  onUpdateAlerts,
  onRunAlertQuery,
  onClose,
}: ResearchAlertsModalProps) {
  const [newQuery, setNewQuery] = useState(currentQuery);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuery.trim()) return;
    const next = createResearchAlert(newQuery.trim(), 'all', 'unified');
    onUpdateAlerts(next);
    setNewQuery('');
  };

  const handleCheckAlert = async (alert: ResearchAlert) => {
    setCheckingId(alert.id);
    try {
      const count = await checkAlertMatches(alert, localArticles);
      const next = alerts.map((item) =>
        item.id === alert.id
          ? { ...item, lastCheckedAt: new Date().toISOString(), latestMatchCount: count }
          : item,
      );
      saveResearchAlerts(next);
      onUpdateAlerts(next);
    } finally {
      setCheckingId(null);
    }
  };

  const handleDelete = (id: string) => {
    const next = alerts.filter((a) => a.id !== id);
    saveResearchAlerts(next);
    onUpdateAlerts(next);
  };

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="alerts-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] sm:max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3
            id="alerts-modal-title"
            className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
          >
            <BellPlus className="w-4 h-4 shrink-0" />
            <span>Alertas de Pesquisa Acadêmica</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monitore novos artigos publicados no acervo WazzimaGiygg e no índice global científico para suas consultas de interesse.
          </p>

          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newQuery}
              onChange={(e) => setNewQuery(e.target.value)}
              placeholder='Ex: "inteligência artificial" ou author:Silva'
              className="flex-1 px-3.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
            <button
              type="submit"
              className="px-4 min-h-[44px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Criar Alerta
            </button>
          </form>

          {alerts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              Você ainda não possui alertas configurados.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {alerts.map((alert) => (
                <div key={alert.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRunAlertQuery(alert);
                        onClose();
                      }}
                      className="text-left text-sm font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline truncate block max-w-full cursor-pointer"
                    >
                      {alert.query}
                    </button>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>Criado em {new Date(alert.createdAt).toLocaleDateString()}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        {alert.latestMatchCount.toLocaleString()} novo(s) resultado(s)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCheckAlert(alert)}
                      disabled={checkingId === alert.id}
                      title="Verificar novas publicações"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${checkingId === alert.id ? 'animate-spin' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRunAlertQuery(alert);
                        onClose();
                      }}
                      title="Executar pesquisa"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(alert.id)}
                      title="Excluir alerta"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
