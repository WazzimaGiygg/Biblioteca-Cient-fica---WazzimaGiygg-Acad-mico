import { useEffect, useState } from 'react';
import { ShieldAlert, X, Trash2, CheckCircle2 } from 'lucide-react';
import type { Article } from '../types/academico';
import type { UntrustedArticleRecord } from '../types/extensions';
import {
  UNTRUSTED_PRESET_REASONS,
  createUntrustedRecordFromArticle,
} from '../utils/untrustedArticles';

interface UntrustedWarningBannerProps {
  record: UntrustedArticleRecord;
  isAdmin?: boolean;
  compact?: boolean;
  onManage?: () => void;
}

export function UntrustedWarningBanner({
  record,
  isAdmin = false,
  compact = false,
  onManage,
}: UntrustedWarningBannerProps) {
  const formattedDate = (() => {
    const parsed = Date.parse(record.flaggedAt);
    if (!Number.isFinite(parsed)) return '';
    return new Date(parsed).toLocaleDateString('pt-BR');
  })();

  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 ${
        compact ? 'px-3 py-2 text-xs mb-2.5' : 'px-4 py-3 text-sm mb-4'
      }`}
    >
      <ShieldAlert
        className={`text-rose-600 dark:text-rose-400 shrink-0 ${
          compact ? 'w-4 h-4 mt-0.5' : 'w-5 h-5 mt-0.5'
        }`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="font-bold text-rose-800 dark:text-rose-300">
            Sinalizado como não confiável pela administração
          </strong>
          {formattedDate && (
            <span className="text-[11px] text-rose-700/80 dark:text-rose-300/80 tabular-nums">
              {formattedDate}
            </span>
          )}
        </div>
        {record.reason && (
          <p className={`mt-0.5 text-rose-800/90 dark:text-rose-200/90 break-words ${compact ? 'leading-snug' : 'leading-relaxed'}`}>
            Motivo: {record.reason}
          </p>
        )}
        <p className="mt-0.5 text-[11px] text-rose-700/80 dark:text-rose-300/80">
          Este resultado permanece visível na pesquisa para consulta.
        </p>
        {isAdmin && onManage && (
          <button
            type="button"
            onClick={onManage}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
          >
            Editar ou remover sinalização
          </button>
        )}
      </div>
    </div>
  );
}

interface UntrustedArticleModalProps {
  open: boolean;
  article: Article | null;
  existingRecord: UntrustedArticleRecord | null;
  adminEmail?: string | null;
  onClose: () => void;
  onSave: (record: UntrustedArticleRecord) => Promise<void>;
  onRemove?: (recordId: string) => Promise<void>;
}

export function UntrustedArticleModal({
  open,
  article,
  existingRecord,
  adminEmail,
  onClose,
  onSave,
  onRemove,
}: UntrustedArticleModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(existingRecord?.reason || '');
      setSubmitting(false);
    }
  }, [open, existingRecord, article?.id]);

  if (!open || (!article && !existingRecord)) return null;

  const displayTitle = article?.title || existingRecord?.title || 'Artigo sem título';
  const displaySource = article?.sourceRepo || existingRecord?.sourceRepo;
  const displayDoi = article?.doi || existingRecord?.doi;
  const displayUrl = article?.originalUrl || existingRecord?.originalUrl;

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason =
      reason.trim() || 'Marcado como não confiável pela administração.';
    setSubmitting(true);
    try {
      const record: UntrustedArticleRecord = article
        ? {
            ...createUntrustedRecordFromArticle(article, cleanReason, adminEmail),
            ...(existingRecord ? { id: existingRecord.id } : {}),
          }
        : {
            ...(existingRecord as UntrustedArticleRecord),
            reason: cleanReason.slice(0, 500),
            flaggedAt: new Date().toISOString(),
            flaggedByEmail: adminEmail?.trim() || existingRecord?.flaggedByEmail,
          };
      await onSave(record);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!existingRecord || !onRemove) return;
    setSubmitting(true);
    try {
      await onRemove(existingRecord.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="untrusted-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5 min-w-0 pr-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/70 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div className="min-w-0">
              <h3
                id="untrusted-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {existingRecord
                  ? 'Gerenciar sinalização de confiabilidade'
                  : 'Sinalizar artigo como não confiável'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ação exclusiva da administração · permanece visível nas buscas com alerta
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleConfirmSave(e)} className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
              {displayTitle}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              {displaySource && <span>Fonte: {displaySource}</span>}
              {displayDoi && (
                <>
                  {displaySource && <span aria-hidden="true">·</span>}
                  <span className="font-mono break-all">DOI: {displayDoi}</span>
                </>
              )}
              {!displayDoi && displayUrl && (
                <>
                  {displaySource && <span aria-hidden="true">·</span>}
                  <span className="truncate max-w-xs">{displayUrl}</span>
                </>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="untrusted-reason-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Motivo da sinalização
            </label>
            <textarea
              id="untrusted-reason-input"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Descreva por que este resultado foi marcado como não confiável (ex.: revista predatória, artigo retratado, dados inconsistentes)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />
            <div className="text-[11px] text-slate-400 mt-1 text-right tabular-nums">
              {reason.length}/500
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Motivos rápidos:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {UNTRUSTED_PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              {existingRecord && onRemove && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmRemove()}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover sinalização</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {existingRecord ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <ShieldAlert className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? 'Salvando...'
                    : existingRecord
                    ? 'Atualizar sinalização'
                    : 'Confirmar sinalização'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
