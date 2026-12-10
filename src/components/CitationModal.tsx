import { useState } from 'react';
import { X, Quote, Copy, Check, Download } from 'lucide-react';
import type { Article } from '../types/academico';
import { useI18n } from '../i18n/I18nContext';
import {
  buildCitations,
  downloadCitationFile,
  type ArticleCitations,
} from '../utils/formatters';
import { useToast } from './ToastContainer';

interface CitationModalProps {
  article: Article | null;
  onClose: () => void;
}

type CitationKey = keyof ArticleCitations;

export function CitationModal({ article, onClose }: CitationModalProps) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [selectedFormat, setSelectedFormat] = useState<'all' | CitationKey>('all');
  const [copiedKey, setCopiedKey] = useState<CitationKey | null>(null);

  if (!article) return null;

  const citations = buildCitations(article, window.location.origin);
  const fileBase = (article.uid || article.id || 'artigo')
    .replace(/[^a-zA-Z0-9-_]/g, '-')
    .substring(0, 48);

  const formats: { key: CitationKey; label: string; shortLabel: string; value: string }[] = [
    { key: 'abnt', label: t.modals.citation.abnt, shortLabel: 'ABNT', value: citations.abnt },
    { key: 'apa', label: t.modals.citation.apa, shortLabel: 'APA 7', value: citations.apa },
    {
      key: 'vancouver',
      label: t.modals.citation.vancouver,
      shortLabel: 'Vancouver',
      value: citations.vancouver,
    },
    { key: 'mla', label: t.modals.citation.mla, shortLabel: 'MLA 9', value: citations.mla },
    {
      key: 'chicago',
      label: t.modals.citation.chicago,
      shortLabel: 'Chicago 17',
      value: citations.chicago,
    },
    { key: 'ieee', label: t.modals.citation.ieee, shortLabel: 'IEEE', value: citations.ieee },
    {
      key: 'harvard',
      label: t.modals.citation.harvard,
      shortLabel: 'Harvard',
      value: citations.harvard,
    },
    { key: 'bibtex', label: t.modals.citation.bibtex, shortLabel: 'BibTeX', value: citations.bibtex },
    { key: 'latex', label: t.modals.citation.latex, shortLabel: 'LaTeX', value: citations.latex },
    { key: 'ris', label: t.modals.citation.ris, shortLabel: 'RIS', value: citations.ris },
  ];

  const visibleFormats =
    selectedFormat === 'all' ? formats : formats.filter((f) => f.key === selectedFormat);

  const handleCopy = async (text: string, key: CitationKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(t.modals.citation.copySuccess, 'success');
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      showToast('Erro ao copiar citação.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] sm:max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3
            id="citation-modal-title"
            className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
          >
            <Quote className="w-5 h-5 shrink-0" />
            <span>{t.modals.citation.title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {/* Format Filter Tabs + Export Downloads */}
          <div className="flex flex-col gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setSelectedFormat('all')}
                className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedFormat === 'all'
                    ? 'bg-[#1a5f7a] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Todos ({formats.length})
              </button>
              {formats.map((fmt) => (
                <button
                  key={fmt.key}
                  type="button"
                  onClick={() => setSelectedFormat(fmt.key)}
                  className={`px-2.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedFormat === fmt.key
                      ? 'bg-[#1a5f7a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {fmt.shortLabel}
                </button>
              ))}
            </div>

            <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(citations.bibtex, `${fileBase}.bib`, 'application/x-bibtex')
                }
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                <span>{t.modals.citation.downloadBibtex}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(citations.latex, `${fileBase}.tex`, 'application/x-tex')
                }
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                <span>{t.modals.citation.downloadLatex}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(
                    citations.ris,
                    `${fileBase}.ris`,
                    'application/x-research-info-systems',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                <span>{t.modals.citation.downloadRis}</span>
              </button>
            </div>
          </div>

          {/* Citation Format Cards */}
          <div className="space-y-3">
            {visibleFormats.map((fmt) => {
              const isCopied = copiedKey === fmt.key;
              return (
                <div
                  key={fmt.key}
                  className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <strong className="text-xs uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                      {fmt.label}
                    </strong>
                    <button
                      type="button"
                      onClick={() => void handleCopy(fmt.value, fmt.key)}
                      className="min-h-[36px] px-2 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{t.actions.copy}</span>
                    </button>
                  </div>
                  <p className="font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed select-all">
                    {fmt.value}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 min-h-[42px] rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.actions.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
