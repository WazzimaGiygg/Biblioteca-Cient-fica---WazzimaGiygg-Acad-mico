import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Lock,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { submitUserErrorReport } from '../services/userErrorReportService';
import {
  ERROR_REPORT_CATEGORY_LABELS,
  type ErrorReportCategory,
  type ErrorReportPrefill,
} from '../types/errorReport';

interface ErrorReportModalProps {
  open: boolean;
  prefill?: ErrorReportPrefill;
  onClose: () => void;
}

const CATEGORIES: ErrorReportCategory[] = [
  'search',
  'reader',
  'editor',
  'import',
  'interface',
  'crash',
  'other',
];

export function ErrorReportModal({ open, prefill, onClose }: ErrorReportModalProps) {
  const { user } = useAuth();

  const [category, setCategory] = useState<ErrorReportCategory>('other');
  const [description, setDescription] = useState('');
  const [identify, setIdentify] = useState(false);
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory(prefill?.category || (prefill?.errorMessage ? 'search' : 'other'));
    setDescription(prefill?.description || '');
    setIdentify(false);
    setReporterName(user?.displayName || '');
    setReporterEmail(user?.email || '');
    setSubmitting(false);
    setErrorMsg(null);
    setSubmittedId(null);
    setSubmittedOk(false);
  }, [open, prefill, user?.displayName, user?.email]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const hasAutoError = Boolean(prefill?.errorMessage);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedDesc = description.trim();
    if (!trimmedDesc && !prefill?.errorMessage) {
      setErrorMsg('Descreva brevemente o erro encontrado antes de enviar.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitUserErrorReport({
        category,
        description: trimmedDesc || `Erro reportado: ${prefill?.errorMessage || ''}`,
        errorMessage: prefill?.errorMessage,
        errorContext: prefill?.errorContext,
        pageUrl: prefill?.pageUrl || window.location.href,
        searchQuery: prefill?.searchQuery,
        searchSource: prefill?.searchSource,
        identify,
        reporterName: identify ? reporterName : undefined,
        reporterEmail: identify ? reporterEmail : undefined,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível enviar o reporte neste momento.');
        return;
      }
      setSubmittedId(res.id || null);
      setSubmittedOk(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="error-report-modal-title"
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Bug className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="error-report-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Reportar possível erro
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                <Lock className="w-3 h-3 shrink-0" />
                <span>Enviado exclusivamente para administradores e burocratas.</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar janela de reporte"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {submittedOk ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reporte enviado com sucesso!
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm mx-auto">
                Obrigado por avisar. Os detalhes foram encaminhados para análise dos administradores e burocratas.
              </p>
              {submittedId && (
                <p className="text-[11px] font-mono text-slate-400">
                  Protocolo: {submittedId}
                </p>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 min-h-[40px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {hasAutoError && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Erro detectado{prefill?.errorContext ? ` em ${prefill.errorContext}` : ''}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-amber-800 dark:text-amber-200 break-words">
                    {prefill?.errorMessage}
                  </p>
                  {(prefill?.searchSource || prefill?.searchQuery) && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300/90">
                      {prefill?.searchSource ? `Fonte: ${prefill.searchSource}` : ''}
                      {prefill?.searchSource && prefill?.searchQuery ? ' · ' : ''}
                      {prefill?.searchQuery ? `Busca: "${prefill.searchQuery}"` : ''}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="error-report-category"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Onde o problema ocorreu?
                </label>
                <select
                  id="error-report-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ErrorReportCategory)}
                  className="w-full px-3 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {ERROR_REPORT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="error-report-description"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Descreva o que aconteceu {hasAutoError ? '(opcional)' : '*'}
                </label>
                <textarea
                  id="error-report-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={1500}
                  rows={4}
                  placeholder="Explique o que você tentou fazer e qual erro ou comportamento inesperado apareceu..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a] resize-y"
                />
                <p className="text-[11px] text-slate-400 text-right tabular-nums">
                  {description.length}/1500
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={identify}
                    onChange={(e) => setIdentify(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#1a5f7a] focus:ring-[#1a5f7a]"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                      Identificar-me (opcional)
                    </strong>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Por padrão o envio é anônimo. Caso queira receber retorno, informe seu nome ou e-mail abaixo (visíveis apenas para administradores e burocratas).
                    </span>
                  </span>
                </label>

                {identify && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <input
                      type="text"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      maxLength={100}
                      placeholder="Seu nome (opcional)"
                      className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                    />
                    <input
                      type="email"
                      value={reporterEmail}
                      onChange={(e) => setReporterEmail(e.target.value)}
                      maxLength={120}
                      placeholder="Seu e-mail (opcional)"
                      className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                    />
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-4 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Enviando...' : 'Enviar reporte'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
