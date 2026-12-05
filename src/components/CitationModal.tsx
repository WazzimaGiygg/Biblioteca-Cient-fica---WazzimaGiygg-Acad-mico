import { X, Quote, Copy } from 'lucide-react';
import type { Article } from '../types/academico';
import { useI18n } from '../i18n/I18nContext';
import { buildCitations } from '../utils/formatters';
import { useToast } from './ToastContainer';

interface CitationModalProps {
  article: Article | null;
  onClose: () => void;
}

export function CitationModal({ article, onClose }: CitationModalProps) {
  const { t } = useI18n();
  const { showToast } = useToast();

  if (!article) return null;

  const citations = buildCitations(article, window.location.origin);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t.modals.citation.copySuccess, 'success');
    } catch {
      showToast('Erro ao copiar citação.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3 id="citation-modal-title" className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Quote className="w-5 h-5" />
            <span>{t.modals.citation.title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <strong className="text-xs uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                {t.modals.citation.abnt}
              </strong>
              <button
                type="button"
                onClick={() => void handleCopy(citations.abnt)}
                className="text-xs font-medium text-[#1a5f7a] dark:text-[#61a5c2] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t.actions.copy}
              </button>
            </div>
            <p className="font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {citations.abnt}
            </p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <strong className="text-xs uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                {t.modals.citation.apa}
              </strong>
              <button
                type="button"
                onClick={() => void handleCopy(citations.apa)}
                className="text-xs font-medium text-[#1a5f7a] dark:text-[#61a5c2] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t.actions.copy}
              </button>
            </div>
            <p className="font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {citations.apa}
            </p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <strong className="text-xs uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                {t.modals.citation.vancouver}
              </strong>
              <button
                type="button"
                onClick={() => void handleCopy(citations.vancouver)}
                className="text-xs font-medium text-[#1a5f7a] dark:text-[#61a5c2] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t.actions.copy}
              </button>
            </div>
            <p className="font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {citations.vancouver}
            </p>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => void handleCopy(citations.abnt)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>{t.actions.copy}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
