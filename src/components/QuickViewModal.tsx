import { X, ExternalLink } from 'lucide-react';
import type { Article } from '../types/academico';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, getLanguageLabel, getTypeLabel, sanitizeHtml } from '../utils/formatters';

interface QuickViewModalProps {
  article: Article | null;
  onClose: () => void;
  onReadFull: (article: Article) => void;
}

export function QuickViewModal({ article, onClose, onReadFull }: QuickViewModalProps) {
  const { locale, t } = useI18n();

  if (!article) return null;

  const safeContent = sanitizeHtml(article.content || article.formattedContent || '');

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quickview-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3 id="quickview-modal-title" className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] pr-4">
            {article.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-sm text-emerald-800 dark:text-emerald-400 font-medium">
            <span className="font-bold text-slate-700 dark:text-slate-300">{t.articles.authors}:</span>{' '}
            {article.authors.length > 0 ? article.authors.join('; ') : t.articles.unknownAuthor}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.type}:</strong>{' '}
              {getTypeLabel(article.type, locale)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.language}:</strong>{' '}
              {getLanguageLabel(article.language)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.publishedAt}:</strong>{' '}
              {formatDate(article.lastModified, locale)}
            </span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {t.articles.abstract}
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {article.description || 'Sem resumo disponível.'}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
              {t.articles.content}
            </h4>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl max-h-72 overflow-y-auto">
              {safeContent ? (
                <div
                  className="article-prose text-sm"
                  dangerouslySetInnerHTML={{ __html: safeContent }}
                />
              ) : (
                <p className="text-sm italic text-slate-500 dark:text-slate-400">
                  Conteúdo não disponível para visualização rápida.
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {t.actions.close}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReadFull(article);
              }}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{t.actions.readMore}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
